// Kasba news pipeline. One run does two things:
//   1. applies the editor's Approve / Reject / Remove taps from Telegram (publishes approved stories)
//   2. checks the official feeds for new notices and drafts the useful ones. Every story is
//      published straight away (since 30 Nov 2026 the editor wants no approval step); the editor
//      gets a Remove button in Telegram. Old Approve buttons still work for drafts made before.
// State (seen links, Telegram offset) and pending drafts are files in pipeline/, committed by the workflow.
// With PIPELINE_MODE=india (the runner on a machine in India) it only drafts from the sources marked
// "india" (sites that refuse GitHub's servers), keeps its own state file, and leaves Telegram taps
// to the main run.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dateFromLink, devanagariShare, get, noticeText, parsePage, parseRss, parseTrends } from './lib/feeds.mjs';
import { complete, parseJson } from './lib/llm.mjs';
import { reportPrompt, systemPrompt, userPrompt } from './lib/prompt.mjs';
import { check, districtSlugs, publish, similarStories, unpublish } from './lib/story.mjs';
import { refreshGuides } from './lib/guides.mjs';
import * as tg from './lib/telegram.mjs';

const here = (p) => new URL(p, import.meta.url);
const readJson = (p) => JSON.parse(readFileSync(here(p), 'utf8'));
const writeJson = (p, v) => writeFileSync(here(p), JSON.stringify(v, null, 2) + '\n');

const config = readJson('config.json');
const india = process.env.PIPELINE_MODE === 'india';
// While config.pauseReportStories is true, news rewritten from other outlets (kind "trend" and
// "report") is not read at all; official sources carry on.
const isPaused = (s) => config.pauseReportStories === true && (s.kind === 'trend' || s.kind === 'report');
const sources = readJson('sources.json').filter((s) => Boolean(s.india) === india && !isPaused(s));
const stateFile = india ? 'state-india.json' : 'state.json';
const state = existsSync(here(stateFile)) ? readJson(stateFile) : { seen: {}, telegramOffset: 0 };
const dryRun = process.env.DRY_RUN === 'true';
// Notices readers rush to (the same words the result watcher looks for).
const URGENT = /result|admit|hall ?ticket|answer ?key|merit|cut ?off|परिणाम|रिजल्ट|प्रवेश ?पत्र|उत्तर ?कुंजी|मेरिट/i;
const summary = { telegramUpdates: 0, published: [], autoPublished: [], urgentPublished: [], removed: [], rejected: [], drafted: [], skipped: [], errors: [] };
// Stories put live in this run, with their drafts, for the guide pages (pipeline/lib/guides.mjs).
const wentLive = [];

const draftPath = (id) => here(`drafts/${id}.json`);
const draftIds = () => readdirSync(here('drafts/')).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5));
const site = 'https://kasba.co.in';

// Links the editor sends to the bot are drafted in this run, if they are official.
const official = /(^|\.)(gov\.in|nic\.in|rbi\.org\.in|nta\.ac\.in|upmsp\.edu\.in|allahabadhighcourt\.in|sansad\.in|ecourts\.gov\.in)$/i;
const manual = [];

// 1. Editor's decisions.
// Taps arrive two ways: saved in pipeline/inbox/ by the site's webhook (functions/api/telegram.js),
// or, until the webhook is on, polled from Telegram. Polling lost every tap from 22 to 24 Oct to
// something else reading the bot, which is why the webhook exists.
const inboxDir = here('inbox/');
async function readUpdates() {
  const inbox = existsSync(inboxDir) ? readdirSync(inboxDir).filter((f) => f.endsWith('.json')) : [];
  const saved = inbox.map((f) => JSON.parse(readFileSync(new URL(f, inboxDir), 'utf8')));
  let polled = [];
  try {
    polled = await tg.updates(state.telegramOffset);
  } catch (e) {
    // 409 means the webhook is on, so there is nothing to poll.
    if (!/conflict/i.test(e.message)) throw e;
  }
  for (const u of polled) state.telegramOffset = Math.max(state.telegramOffset, u.update_id + 1);
  summary.telegramUpdates = saved.length + polled.length;
  const seen = new Set();
  const list = [...saved, ...polled].sort((a, b) => a.update_id - b.update_id).filter((u) => !seen.has(u.update_id) && seen.add(u.update_id));
  return { list, done: () => inbox.forEach((f) => rmSync(new URL(f, inboxDir))) };
}

// Turns the webhook on once the site says it can take updates; until then polling carries on.
async function ensureWebhook() {
  try {
    const info = await tg.webhookInfo();
    if (info.url) return;
    const ready = await fetch(`${site}/api/telegram`).then((r) => r.json()).catch(() => ({}));
    if (!ready.ready) return;
    await tg.setWebhook(`${site}/api/telegram`);
    summary.webhook = 'turned on';
  } catch (e) {
    summary.errors.push(`webhook: ${e.message}`);
  }
}

async function applyDecisions() {
  const { list, done } = await readUpdates();
  for (const u of list) {
    const msg = u.message;
    // Any message from the editor in a group makes that group the home for Shorts, so the videos
    // don't get lost among the story drafts (scripts/make-short.mjs reads state.shortsChat).
    if (msg && /group/.test(msg.chat?.type) && String(msg.from?.id) === tg.editorChat()) {
      if (state.shortsChat !== msg.chat.id) {
        state.shortsChat = msg.chat.id;
        await tg.sendTo(msg.chat.id, '✅ अब नए शॉर्ट्स इसी ग्रुप में आएँगे।');
      }
      continue;
    }
    if (msg && String(msg.chat?.id) === tg.editorChat()) {
      for (const url of String(msg.text ?? '').match(/https?:\/\/\S+/g) ?? []) {
        let host = '';
        try { host = new URL(url).hostname; } catch {}
        if (official.test(host)) manual.push({ title: url, link: url, description: '', date: null, name: host, sourceId: 'editor', lang: 'hi' });
        else await tg.send(`यह लिंक सरकारी स्रोत का नहीं लगता, इसलिए छोड़ दिया: ${tg.esc(url)}`);
      }
      continue;
    }
    const cb = u.callback_query;
    if (!cb) continue;
    if (String(cb.from?.id) !== tg.editorChat()) { await tg.answer(cb.id, 'Not allowed'); continue; }
    const [action, id] = String(cb.data).split(':');
    if (action === 'u') {
      await tg.clearButtons(cb.message.chat.id, cb.message.message_id);
      const gone = unpublish(id);
      if (gone) summary.removed.push(id);
      await tg.answer(cb.id, gone ? '🗑 हटाया जा रहा है' : 'यह ख़बर पहले ही हटाई जा चुकी है');
      if (gone) await tg.send(`🗑 साइट से हटाया गया: ${tg.esc(id)}\n(साइट 2-3 मिनट में अपडेट होगी)`);
      continue;
    }
    if (!existsSync(draftPath(id))) { await tg.answer(cb.id, 'यह ड्राफ़्ट अब मौजूद नहीं है'); continue; }
    const draft = JSON.parse(readFileSync(draftPath(id), 'utf8'));
    await tg.clearButtons(cb.message.chat.id, cb.message.message_id);
    if (action === 'a') {
      const storyId = await publish(draft, config.author);
      summary.published.push(storyId);
      wentLive.push({ storyId, draft });
      await tg.answer(cb.id, '✅ मंज़ूर, अगले अपडेट में साइट पर');
      await tg.send(`✅ प्रकाशित: <b>${tg.esc(draft.story.hi.title)}</b>\n${site}/story/${storyId}\n(अगले अपडेट में साइट पर)`);
    } else {
      summary.rejected.push(id);
      await tg.answer(cb.id, '❌ हटाया गया');
      await tg.send(`❌ हटाया गया: ${tg.esc(draft.story.hi.title)}`);
    }
    rmSync(draftPath(id));
  }
  done();
}

// Publishes a draft now and tells the editor, with a button to take it off the site.
async function goLive(draft, urgent = false) {
  const storyId = await publish(draft, config.author, { auto: true });
  summary.published.push(storyId);
  wentLive.push({ storyId, draft });
  summary.autoPublished.push(storyId);
  if (urgent) summary.urgentPublished.push(storyId);
  await tg.send(`🤖 <b>अपने-आप प्रकाशित</b> (अगले अपडेट में साइट पर)\n${site}/story/${storyId}\n\n${draftMessage(draft.id, draft)}`, [
    { text: '🗑 साइट से हटाएँ', callback_data: `u:${storyId}` },
  ]);
  return storyId;
}

// Drafts still waiting from when stories needed approval go live too, unless their last date passed.
async function publishWaiting() {
  const today = new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);
  for (const id of draftIds()) {
    const draft = JSON.parse(readFileSync(draftPath(id), 'utf8'));
    rmSync(draftPath(id));
    if (draft.story.deadline?.date && draft.story.deadline.date < today) { summary.skipped.push(`draft ${id}: deadline passed`); continue; }
    await goLive(draft).catch((e) => summary.errors.push(`draft ${id}: ${e.message}`));
  }
}

// Old drafts nobody acted on are dropped so the queue stays short.
function expireDrafts() {
  const cutoff = Date.now() - config.draftExpiryDays * 86400e3;
  for (const id of draftIds()) {
    const d = JSON.parse(readFileSync(draftPath(id), 'utf8'));
    if (Date.parse(d.createdAt) < cutoff) rmSync(draftPath(id));
  }
}

// 2. New notices.
const knownSources = new Set(); // sources whose feed has a link seen before
async function newItems() {
  const items = [];
  for (const src of sources) {
    try {
      const body = await get(src.url);
      const feed = src.type === 'page' ? parsePage(body, src.url, src.linkPattern) : src.type === 'trends' ? parseTrends(body) : parseRss(body);
      if (feed.some((it) => state.seen[it.link])) knownSources.add(src.id);
      for (const it of feed.slice(0, src.max ?? Infinity)) if (!state.seen[it.link]) items.push({ ...it, name: src.name, sourceId: src.id, lang: src.lang, kind: src.kind, via: src.via, feedText: src.feedText });
    } catch (e) {
      summary.errors.push(`${src.id}: ${e.message}`);
    }
  }
  return items;
}

function draftMessage(id, d) {
  const s = d.story.hi;
  const lines = [
    `${d.story.storyType === 'record' ? '⚖️ <b>रिकॉर्ड से</b>' : '📝 <b>नया ड्राफ़्ट</b>'} · ${tg.esc(d.story.category)}${d.story.state ? ' · UP' : ''}`,
    '',
    ...(d.ocr ? ['⚠️ स्कैन किए गए PDF से पढ़ा गया: तारीख़ें और आँकड़े मूल सूचना से ज़रूर मिलाएँ।', ''] : []),
    `<b>${tg.esc(s.title)}</b>`,
    tg.esc(s.summary),
    '',
    `<b>आपके लिए:</b> ${tg.esc(s.meaning)}`,
    '',
    ...s.keyFacts.map((f) => `• ${tg.esc(f)}`),
    ...(d.story.deadline ? ['', `⏰ आख़िरी तारीख़: ${tg.esc(d.story.deadline.date)}`] : []),
    '', `📏 पूरी ख़बर: ${s.body.trim().split(/\s+/).length} शब्द, ${s.faq.length} सवाल-जवाब`,
    '',
    `EN: ${tg.esc(d.story.en.title)}`,
    `स्रोत: ${tg.esc(d.source.name)}, <a href="${tg.esc(d.source.link)}">मूल सूचना</a>`,
  ];
  return lines.join('\n').slice(0, 4000);
}

// The same news often arrives more than once: PIB issues a release in two languages, a ministry
// sends a new release for every day of a fair, a board re-uploads a notice. Several stories on one
// event compete with each other in search, so a draft that repeats a recent story is dropped.
// Headlines that merely look alike (another bank, exam or bond series) are told apart by the model.
const DUPLICATE_PROMPT = `You compare a NEW story with OLDER stories from the same news site.
The NEW story is a duplicate when it reports the same announcement, event, result or order as one OLDER story and gives readers no new date, amount, result, last date or action.
It is NOT a duplicate when it is about a different exam, post, bank, bond series, scheme, city, district or person, or when it is a follow-up with a new fact readers can use (the money was released, the result is out, the date changed, the event has opened).
A fresh weather forecast or warning for new dates is NOT a duplicate.
A new daily tally from the same fair or campaign (sales so far, visitors so far) IS a duplicate.
Answer with JSON only: {"duplicate": "<id of the OLDER story>"} or {"duplicate": null}.`;
async function duplicateOf(story, provider, model) {
  const older = similarStories(story.en.title);
  if (!older.length) return null;
  const user = `NEW\nTitle: ${story.en.title}\nSummary: ${story.en.summary}\n\nOLDER\n${older.map((o) => `id: ${o.id}\nTitle: ${o.title}\nSummary: ${o.summary}`).join('\n\n')}`;
  const { text } = await complete({ provider, model, system: DUPLICATE_PROMPT, user });
  const id = parseJson(text).duplicate;
  return older.some((o) => o.id === id) ? id : null;
}

async function draftNew() {
  let items = await newItems();
  // A source's first run: everything in its feed is already old news. Remember it all and
  // check only its newest few notices, so a new source never floods the desk with its archive.
  // (Older states have no list of started sources: a source counts as started if any of its
  // current links was seen before.)
  const started = (state.sources ??= [...knownSources]);
  const fresh = new Set(sources.map((s) => s.id).filter((id) => !started.includes(id) && items.some((i) => i.sourceId === id)));
  if (fresh.size) {
    const newest = [...fresh].flatMap((id) => items.filter((i) => i.sourceId === id).slice(0, config.firstRunPerSource));
    for (const i of items) if (fresh.has(i.sourceId) && !newest.includes(i)) state.seen[i.link] = new Date().toISOString().slice(0, 10);
    items = items.filter((i) => !fresh.has(i.sourceId) || newest.includes(i));
    started.push(...fresh);
  }
  // Links the editor sent come first; they skip the "seen" check because the editor asked.
  // Exam, job and result items go first: readers click them far more than general trending news
  // (Search Console, 8 Dec: 0.9% against 0.3%), so they should not be the ones the caps cut.
  const EXAM = /\b(exam|result|answer key|admit card|cut-?off|recruitment|vacanc|notification|merit list|syllabus|counselling|scholarship|board|uppsc|upsssc|ssc|upsc|nta|neet|jee|cuet|ctet|ibps|sbi po|rrb|bpsc|police|bharti|naukri)\b|परीक्षा|रिजल्ट|परिणाम|भर्ती|एडमिट कार्ड|आंसर की/i;
  const SCHEME = /\b(scheme|yojana|pension|subsidy|instalment|ration|aadhaar|last date|deadline)\b|योजना|पेंशन|सब्सिडी|किस्त|राशन|आधार|आख़िरी तारीख|अंतिम तिथि/i;
  const isPriority = (i) => EXAM.test(i.title) || SCHEME.test(i.title);
  const examFirst = (list) => [...list.filter((i) => EXAM.test(i.title)), ...list.filter((i) => !EXAM.test(i.title) && isPriority(i)), ...list.filter((i) => !isPriority(i))];
  items = [...manual, ...examFirst(items)].slice(0, config.maxItemsCheckedPerRun);
  const provider = config.provider;
  const model = config.models[provider];
  const system = systemPrompt(districtSlugs());
  const reportSystem = reportPrompt(districtSlugs());
  let drafted = 0;
  // A daily cap on stories keeps the model bill inside the budget and keeps Kasba from looking like
  // a mass rewrite site. The day is India's day.
  const today = new Date(Date.now() + 330 * 60e3).toISOString().slice(0, 10);
  const enDir = here('../src/content/stories/en/');
  const publishedToday = readdirSync(enDir).filter((f) => readFileSync(new URL(f, enDir), 'utf8').includes(`\npublished: ${today}`)).length;
  const reportsToday = readdirSync(enDir).filter((f) => { const t = readFileSync(new URL(f, enDir), 'utf8'); return t.includes(`\npublished: ${today}`) && t.includes('\nstoryType: report'); }).length;
  state.daily = { date: today, count: publishedToday, reports: reportsToday };
  // A dry run tests sources, so it ignores the daily caps.
  const dayCap = dryRun ? Infinity : config.maxStoriesPerDay ?? Infinity;
  // Within the daily total, general notices stop earlier, so exam, job and scheme stories always have room.
  const generalCap = dryRun ? Infinity : config.maxGeneralStoriesPerDay ?? Infinity;
  // News-report and trending stories have their own, lower cap, so official notices and exam news
  // always have room within the daily total. Exam and job reports are not counted against it.
  const reportCap = dryRun ? Infinity : config.maxReportStoriesPerDay ?? Infinity;
  for (const it of items) {
    if (drafted >= config.maxDraftsPerRun) break;
    if (state.daily.count >= dayCap && it.sourceId !== 'editor') { summary.skipped.push(`daily cap of ${dayCap} stories reached`); break; }
    if (state.daily.count >= generalCap && it.sourceId !== 'editor' && !isPriority(it)) {
      // Dropped, not kept for tomorrow: a waiting pile of old notices would use up the next day's room.
      state.seen[it.link] = new Date().toISOString().slice(0, 10);
      summary.skipped.push(`${it.sourceId}: general stories stop at ${generalCap} a day (${it.title})`);
      continue;
    }
    const isReport = it.kind === 'trend' || it.kind === 'report';
    if (isReport && !EXAM.test(it.title) && state.daily.reports >= reportCap) { summary.skipped.push(`${it.sourceId}: daily cap of ${reportCap} news-report stories reached (${it.title})`); continue; }
    state.seen[it.link] = new Date().toISOString().slice(0, 10);
    try {
      let text = it.description;
      let ocr = false;
      // A trending search: read the news reports Google links for it (sites whose robots.txt says no
      // are skipped); the story credits each report it uses.
      if (it.kind === 'trend') {
        const read = [], misses = [], used = [];
        for (const r of it.reports) {
          try { const { text: t } = await noticeText(r.url, { article: true }); if (t.length > 800) { read.push(`Report ${read.length + 1}: ${r.source}, "${r.title}" (${r.url})\n${t.slice(0, 5000)}`); used.push(r); } else misses.push(`${r.source}: ${t.length} chars`); } catch (e) { misses.push(`${r.source}: ${e.message.slice(0, 80)}`); }
        }
        // Every report blocked: fall back to the headlines Google Trends itself lists for the search
        // (Google News search refuses bots in robots.txt). Needs 3 headlines from 2 outlets, and the
        // story says it is built from headlines only.
        if (!read.length) {
          const heads = it.reports.map((r) => ({ ...r, date: it.date ? new Date(it.date).toISOString().slice(0, 10) : '' }));
          if (heads.length >= 3 && new Set(heads.map((h) => h.source)).size >= 2) {
            read.push(`HEADLINES ONLY (the full reports could not be read):\n${heads.map((h, i) => `${i + 1}. ${h.source}${h.date ? ` (${h.date})` : ''}: "${h.title}"`).join('\n')}`);
            const seenOutlet = new Set();
            for (const h of heads) if (!seenOutlet.has(h.source) && seenOutlet.size < 5) { seenOutlet.add(h.source); used.push({ source: h.source, url: h.url, title: h.title }); }
          }
        }
        text = read.length >= 1 ? `People in India are searching Google for: "${it.title}" (${it.traffic} searches).\n\n${read.join('\n\n')}` : '';
        if (!read.length) summary.skipped.push(`${it.sourceId}: "${it.title}": reports not readable (${misses.join('; ')})`);
        // Only the reports actually read are credited, and the first of them is the story's source.
        it.outlets = used.map((r) => ({ name: r.source, url: r.url }));
        if (used[0]) it.reports = [used[0], ...it.reports.filter((r) => r !== used[0])];
      } else if (!it.feedText) try {
        // Boards that refuse GitHub's servers are read through the Kasba watcher (src.via).
        const notice = await noticeText(it.via ? `${it.via}${encodeURIComponent(it.link)}` : it.link, { hindi: it.lang === 'hi', article: it.kind === 'report' });
        // RBI answers foreign servers with a CAPTCHA page; the feed's own description is then the better text.
        if (!/captcha/i.test(notice.text) || notice.text.length > 5 * text.length) ({ text, ocr } = notice);
        text = text.slice(0, 12000);
      } catch (e) { summary.errors.push(`notice ${it.link}: ${e.message}`); }
      // Too little to write from, or a Hindi PDF in an old non-Unicode font that extracts as gibberish:
      // hold it back rather than let the model guess.
      if (!text || text.length < 200 || (it.lang === 'hi' && it.sourceId !== 'editor' && devanagariShare(text) < 0.3)) {
        summary.skipped.push(`${it.sourceId}: ${!text || text.length < 200 ? `only ${text?.length ?? 0} characters of text` : 'Hindi text not readable (old font)'} (${it.link})`);
        if (it.sourceId === 'editor' && !dryRun) await tg.send(`इस लिंक से सूचना का पाठ नहीं पढ़ पाया: ${tg.esc(it.link)}`);
        continue;
      }
      const { text: reply } = await complete({ provider, model, system: it.kind === 'trend' || it.kind === 'report' ? reportSystem : system, user: userPrompt({ ...it, text }) });
      const story = parseJson(reply);
      if (story.relevant && (it.kind === 'trend' || it.kind === 'report')) story.storyType = 'report';
      if (!story.relevant && it.sourceId !== 'editor') { summary.skipped.push(`${it.sourceId}: not relevant, ${story.reason ?? 'no reason given'} (${it.link})`); continue; }
      if (!story.relevant) { await tg.send(`AI के हिसाब से यह आम पाठकों के काम की सूचना नहीं है: ${tg.esc(story.reason ?? '')}`); continue; }
      // Listing pages also link to old, undated documents; only recent notices are news.
      // A date in the file name (Reminder_21102026.pdf) is more reliable than one read by OCR.
      if (ocr && dateFromLink(it.link)) story.sourceDate = dateFromLink(it.link);
      story.sourceDate ??= dateFromLink(it.link);
      // A trending search is news of today: its date is the trend's own.
      // A news report's date is its feed item's date.
      if ((it.kind === 'trend' || it.kind === 'report') && it.date) story.sourceDate ??= new Date(it.date).toISOString().slice(0, 10);
      const ageDays = story.sourceDate ? (Date.now() - Date.parse(story.sourceDate)) / 86400e3 : NaN;
      if (it.sourceId !== 'editor' && !(ageDays <= config.maxNoticeAgeDays)) {
        summary.skipped.push(`${it.sourceId}: ${story.sourceDate ? `notice is from ${story.sourceDate}` : 'notice has no date'} (${it.link})`);
        continue;
      }
      if (story.deadline?.date && story.deadline.date < new Date().toISOString().slice(0, 10)) {
        summary.skipped.push(`${it.sourceId}: deadline ${story.deadline.date} has passed (${it.link})`);
        continue;
      }
      const problems = check(story);
      if (problems.length) { summary.errors.push(`draft for ${it.link} failed checks: ${problems.join(', ')}`); continue; }
      // If the check itself fails, the story is kept: a repeat is better than a lost notice.
      const repeat = it.sourceId === 'editor' ? null : await duplicateOf(story, provider, model).catch(() => null);
      if (repeat) { summary.skipped.push(`${it.sourceId}: same news as ${repeat} (${it.link})`); continue; }
      const id = createHash('sha1').update(it.link).digest('hex').slice(0, 10);
      const draft = { id, createdAt: new Date().toISOString(), provider, model, ocr, source: { name: it.outlets?.[0]?.name ?? it.name, title: it.reports?.[0]?.title ?? it.title, link: it.outlets?.[0]?.url ?? it.link }, ...(it.outlets ? { outlets: it.outlets } : {}), story };
      if (dryRun) { console.log(JSON.stringify(draft, null, 2)); drafted++; continue; }
      // Every story goes live at once (the editor said no approval is needed); the editor gets a
      // Remove button in Telegram.
      await goLive(draft, URGENT.test(`${it.title} ${story.en?.title ?? ''}`));
      drafted++;
      state.daily.count++;
      if (it.kind === 'trend' || it.kind === 'report') state.daily.reports++;
    } catch (e) {
      summary.errors.push(`${it.link}: ${e.message}`);
      // A provider error (no balance, bad key) would repeat for every item; stop and tell the editor once.
      if (/DeepSeek|Anthropic|GLM|Sarvam/.test(e.message)) {
        delete state.seen[it.link];
        if (!dryRun) await tg.send(`⚠️ AI ड्राफ़्टिंग रुकी: ${tg.esc(e.message.slice(0, 200))}`);
        break;
      }
    }
  }
}

// Cloudflare's free plan allows 500 builds a month, and 20+ stories a day each building the site
// would pass that. So stories are committed without a build and go live together: at most one
// build every config.deployEveryMinutes, but a removal goes out at once.
function deployDue() {
  const d = (state.deploy ??= { last: null, pending: [] });
  d.pending = [...new Set([...d.pending, ...summary.published])].filter((id) => !summary.removed.includes(id));
  const waited = d.last ? (Date.now() - Date.parse(d.last)) / 60e3 : Infinity;
  // A run started by the result watcher (workers/watcher) puts its stories live at once: results
  // and admit cards are read most in their first hour.
  const urgent = process.env.URGENT === 'true' && summary.published.length;
  // The India runner (trending news) builds at most every config.indiaDeployEveryMinutes, so both
  // runners together stay under Cloudflare's 500 builds a month.
  const every = india ? config.indiaDeployEveryMinutes : config.deployEveryMinutes;
  // The last run of the night (about 11:30 pm India time) puts everything waiting live, so
  // evening stories do not wait until morning.
  const now = new Date();
  const lastRun = now.getUTCHours() * 60 + now.getUTCMinutes() >= 17 * 60 + 20;
  if (!summary.removed.length && !urgent && !(d.pending.length && (waited >= every || lastRun))) return [];
  const ids = d.pending;
  d.pending = [];
  d.last = new Date().toISOString();
  return ids;
}

// Seen links older than 60 days are forgotten; feeds never go back that far.
function pruneSeen() {
  const cutoff = new Date(Date.now() - 60 * 86400e3).toISOString().slice(0, 10);
  for (const [k, v] of Object.entries(state.seen)) if (v < cutoff) delete state.seen[k];
}

try {
  if (!dryRun && !india) await applyDecisions();
  if (!dryRun && !india) await ensureWebhook();
  if (!india) expireDrafts();
  if (!dryRun && !india) await publishWaiting();
  await draftNew();
  // Guide pages the new stories belong to get their "where things stand now" box rewritten.
  if (!dryRun && wentLive.length) {
    summary.guides = await refreshGuides(wentLive, { provider: config.provider, model: config.models[config.provider] }).catch((e) => { summary.errors.push(`guides: ${e.message}`); return []; });
  }
  pruneSeen();
} finally {
  // The India runner queues its stories for the main pipeline's next deploy, except results,
  // admit cards and answer keys, which go live at once (readers search for them in the first hour).
  const live = dryRun ? [] : india && summary.urgentPublished.length ? summary.urgentPublished : deployDue();
  const deploy = live.length > 0 || summary.removed.length > 0;
  if (!dryRun) writeJson(stateFile, state);
  console.log(JSON.stringify(summary, null, 2));
  if (process.env.GITHUB_OUTPUT) writeFileSync(process.env.GITHUB_OUTPUT, `published=${summary.published.length + summary.removed.length}\ndeploy=${deploy}\nlive=${live.length}\nids=${live.join(' ')}\n`, { flag: 'a' });
}
