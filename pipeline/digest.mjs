// Evening digest for Kasba's WhatsApp channel. WhatsApp channels have no API for posting, so this
// sends the editor (TELEGRAM_CHAT_ID) one ready-made Hindi message with the day's most useful
// stories; the editor copies it into the WhatsApp channel. Nothing goes to readers from here.
// Jobs, exams and schemes come first: they are what readers come back for.
// Usage: node pipeline/digest.mjs            (DRY_RUN=true prints the message instead)
import { readdirSync, readFileSync } from 'node:fs';
import { send } from './lib/telegram.mjs';

const site = 'https://kasba.co.in';
const dir = new URL('../src/content/stories/hi/', import.meta.url);
const hours = Number(process.env.DIGEST_HOURS || 24);
const max = 6;
const order = ['jobs-exams', 'schemes', 'farming', 'money', 'weather', 'health'];
const field = (text, name) => (text.match(new RegExp(`^${name}: (.*)$`, 'm'))?.[1] ?? '').replace(/^"(.*)"$/, '$1').replace(/\\"/g, '"');

const since = Date.now() - hours * 3600e3;
const stories = readdirSync(dir).filter((f) => f.endsWith('.md')).map((f) => {
  const text = readFileSync(new URL(f, dir), 'utf8');
  return { id: field(text, 'storyId'), title: field(text, 'title'), category: field(text, 'category'), published: new Date(field(text, 'published')).getTime(), sample: /^sample: true$/m.test(text) };
}).filter((s) => s.id && s.title && !s.sample && s.published >= since);

const rank = (s) => { const i = order.indexOf(s.category); return i < 0 ? order.length : i; };
const picked = stories.sort((a, b) => rank(a) - rank(b) || b.published - a.published).slice(0, max);

if (!picked.length) {
  console.log(`No stories in the last ${hours} hours: no digest.`);
  process.exit(0);
}

const day = new Intl.DateTimeFormat('hi-IN', { day: 'numeric', month: 'long', timeZone: 'Asia/Kolkata' }).format(new Date());
const body = [
  `📰 *कस्बा: आज की ज़रूरी ख़बरें* (${day})`,
  '',
  ...picked.flatMap((s, i) => [`${i + 1}. ${s.title}`, `${site}/story/${s.id}?utm_source=whatsapp`, '']),
  `🔔 नौकरी और रिज़ल्ट के अलर्ट: ${site}/deadlines`,
].join('\n');

if (process.env.DRY_RUN === 'true') {
  console.log(body);
} else {
  const escHtml = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  await send('👇 WhatsApp चैनल के लिए आज का डाइजेस्ट (कॉपी करके चैनल में भेजें):');
  await send(escHtml(body));
  console.log(`Digest with ${picked.length} stories sent to the editor.`);
}
