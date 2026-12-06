// Reads RSS feeds and official pages with no extra packages.
// PIB, CBSE and the Supreme Court site answer 403 to any User-Agent that names a bot, so we
// send Node's default one and give our contact address in the standard From header instead.
const FROM = 'admin@kasba.co.in';

import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

async function fetchOk(url, timeoutMs) {
  const res = await fetch(url, { headers: { From: FROM, Accept: '*/*' }, signal: AbortSignal.timeout(timeoutMs) });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText} for ${url}`);
  return res;
}

// Kasba respects robots.txt: a site that asks bots to stay away is never read.
const robotsCache = new Map();
async function allowed(url) {
  const { origin, pathname } = new URL(url);
  if (!robotsCache.has(origin)) {
    let rules = [];
    try {
      const txt = await (await fetchOk(`${origin}/robots.txt`, 10000)).text();
      let applies = false;
      for (const line of txt.split(/\r?\n/)) {
        const [k, ...rest] = line.split(':');
        const key = k.trim().toLowerCase();
        const val = rest.join(':').trim();
        if (key === 'user-agent') applies = val === '*' || /kasba/i.test(val);
        else if (applies && key === 'disallow' && val) rules.push(val);
      }
    } catch { rules = []; } // no robots.txt means no restrictions
    robotsCache.set(origin, rules);
  }
  return !robotsCache.get(origin).some((r) => pathname.startsWith(r.replace(/\*.*$/, '')));
}

export async function get(url, timeoutMs = 20000) {
  if (!(await allowed(url))) throw new Error(`robots.txt disallows ${url}`);
  return (await fetchOk(url, timeoutMs)).text();
}

// Text of an official notice: HTML pages are cleaned, PDFs go through pdftotext.
// Several sites wrap the real notice: RBI pages only link the PDF, SEBI shows it in a
// viewer iframe, PIB puts it in one content block. Scanned PDFs are read with OCR, and so are
// PDFs from a Hindi source (hindi: true) whose text layer is an old non-Unicode font.
export async function noticeText(url, { hindi = false, article = false } = {}) {
  if (!(await allowed(url))) throw new Error(`robots.txt disallows ${url}`);
  const res = await fetchOk(url, 30000);
  const isPdf = /\.pdf($|\?)/i.test(url) || (res.headers.get('content-type') ?? '').includes('pdf');
  if (isPdf) return pdfText(Buffer.from(await res.arrayBuffer()), hindi);
  const html = await res.text();
  const inner = innerPdf(html, res.url || url);
  if (inner) return pdfText(Buffer.from(await (await fetchOk(inner, 30000)).arrayBuffer()), hindi);
  return { text: article ? articleText(html) : mainText(html), ocr: false };
}

// The story on a news site, without menus, related links and comments: its paragraphs.
export function articleText(html) {
  const body = html.replace(/<(script|style|nav|header|footer|aside|form|figure)\b[\s\S]*?<\/\1>/gi, ' ');
  const paras = (scope) => [...scope.matchAll(/<(p|h2|h3|li)\b[^>]*>([\s\S]*?)<\/\1>/gi)]
    .map((m) => htmlToText(m[2]).replace(/\s+/g, ' ').trim()).filter((t) => t.length > 40);
  // The story is the <article> (or the whole page) holding the most paragraph text; sites also
  // wrap author bios and related cards in <article>.
  const best = [body, ...[...body.matchAll(/<article\b[\s\S]*?<\/article>/gi)].map((m) => m[0])]
    .map(paras).sort((a, b) => b.join('').length - a.join('').length)[0];
  return best.length >= 3 ? [...new Set(best)].join('\n') : htmlToText(body);
}

// The notice itself, without the site's menus: PIB keeps it in one content block, RBI in the
// first table.tablebg (followed by its archive of months). RBI's PDF host shows any program a
// CAPTCHA, so RBI is read from the page, which carries the full text.
export function mainText(html) {
  const pib = html.match(/<div[^>]*class=["'][^"']*innner-page-main-about-us-content-right-part[\s\S]*/i);
  if (pib) return htmlToText(pib[0]);
  const rbi = html.match(/<table[^>]*class=["'][^"']*tablebg[\s\S]*?<\/table>/i);
  if (rbi) return htmlToText(rbi[0]).split(/\n\s*20\d\d\s*\n\s*All Months/)[0].trim();
  return htmlToText(html);
}

// The PDF a wrapper page exists to show, if it is one of the known wrappers.
export function innerPdf(html, base) {
  const viewer = html.match(/<iframe[^>]*src=["'][^"']*[?&]file=([^"'&]+\.pdf)/i);
  if (viewer) return new URL(decode(decodeURIComponent(viewer[1])), base).toString();
  return null;
}

// Share of letters that are Devanagari. Old Hindi fonts (Kruti Dev and the like) extract as Latin gibberish.
export const devanagariShare = (t) => (t.match(/[\u0900-\u097F]/g)?.length ?? 0) / Math.max(1, (t.match(/\p{L}/gu)?.length ?? 0));

function pdfText(buf, hindi = false) {
  // Some PDF links answer with an HTML page instead (an error or a redirect page).
  if (buf.subarray(0, 5).toString() !== '%PDF-') return { text: htmlToText(buf.toString('utf8')), ocr: false };
  const dir = mkdtempSync(join(tmpdir(), 'kasba-'));
  const file = join(dir, 'notice.pdf');
  writeFileSync(file, buf);
  const text = execFileSync('pdftotext', ['-l', '6', '-enc', 'UTF-8', file, '-'], { encoding: 'utf8', maxBuffer: 20e6 }).trim();
  const oldFont = hindi && devanagariShare(text) < 0.3;
  if (text.length >= 200 && !oldFont) return { text, ocr: false };
  // No text layer (a scanned notice) or an old-font one: OCR the first three pages in Hindi and English.
  try {
    execFileSync('pdftoppm', ['-r', '200', '-l', '3', '-png', file, join(dir, 'page')]);
    const ocrText = readdirSync(dir).filter((f) => f.endsWith('.png')).sort()
      .map((f) => execFileSync('tesseract', [join(dir, f), '-', '-l', 'hin+eng'], { encoding: 'utf8', maxBuffer: 20e6, stdio: ['ignore', 'pipe', 'ignore'] }))
      .join('\n').trim();
    // An old-font notice that OCR could not read as Hindi either (or an English one) keeps its own text.
    if (oldFont && text.length >= 200 && devanagariShare(ocrText) < 0.3) return { text, ocr: false };
    return { text: ocrText, ocr: true };
  } catch { return { text, ocr: false }; } // OCR tools missing: fall back to whatever text there was
}

const decode = (s) => s
  .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
  .replace(/&nbsp;/g, ' ')
  .replace(/&amp;/g, '&')
  .trim();

const tag = (block, name) => {
  const m = block.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, 'i'));
  return m ? decode(m[1]) : '';
};

// Returns [{ title, link, description, date }] in feed order.
export function parseRss(xml) {
  return [...xml.matchAll(/<item[\s>][\s\S]*?<\/item>/gi)].map(([block]) => {
    const raw = tag(block, 'pubDate') || tag(block, 'dc:date');
    const date = raw && !Number.isNaN(Date.parse(raw)) ? new Date(raw) : null;
    return { title: tag(block, 'title'), link: tag(block, 'link').trim(), description: htmlToText(tag(block, 'description')), date };
  }).filter((i) => i.title && i.link);
}

// Google Trends "trending now" feed (trends.google.com/trending/rss?geo=IN): each item is a search
// people are making right now, with the 3 news reports Google links for it. The item's link is the
// first report (so a trend is checked once per set of reports); `reports` carries all three.
export function parseTrends(xml) {
  return [...xml.matchAll(/<item[\s>][\s\S]*?<\/item>/gi)].map(([block]) => {
    const raw = tag(block, 'pubDate');
    const reports = [...block.matchAll(/<ht:news_item>([\s\S]*?)<\/ht:news_item>/gi)].map(([, b]) => ({
      title: tag(b, 'ht:news_item_title'), url: tag(b, 'ht:news_item_url'),
      source: tag(b, 'ht:news_item_source').replace(/^https?:\/\/(www\.)?([^/]+).*$/, '$2'),
    })).filter((r) => /^https?:\/\//.test(r.url));
    return {
      title: tag(block, 'title'), link: reports[0]?.url ?? '', description: '', reports,
      traffic: tag(block, 'ht:approx_traffic'),
      date: raw && !Number.isNaN(Date.parse(raw)) ? new Date(raw) : null,
    };
  }).filter((i) => i.title && i.link);
}

// Notice links on an official listing page. `pattern` picks the notice links by URL.
// Where the link text is just "Download" or "Read more", the text just before the
// link is used as the title.
export function parsePage(html, base, pattern) {
  const re = new RegExp(pattern, 'i');
  const items = [];
  const seen = new Set();
  for (const m of html.matchAll(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    let link;
    try { link = new URL(decode(m[1]), base).toString(); } catch { continue; }
    if (!re.test(link) || seen.has(link)) continue;
    let title = htmlToText(m[2]).replace(/\(\s*\d+(\.\d+)?\s*[KM]B\s*\)/i, '').trim();
    if (title.length < 15 || /^(read more|click here|download|view|more)\b/i.test(title)) {
      const before = htmlToText(html.slice(Math.max(0, m.index - 1500), m.index)).split('\n').map((l) => l.trim()).filter((l) => l.length > 15);
      title = before.at(-1) ?? '';
    }
    if (title.length < 15) continue;
    seen.add(link);
    items.push({ title: title.slice(0, 200), link, description: '', date: null });
  }
  return items;
}

// Plain readable text from an HTML page, without menus, scripts or styles.
export function htmlToText(html) {
  return decode(html
    .replace(/<(script|style|noscript|nav|header|footer|form)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<br\s*\/?>|<\/(p|div|li|tr|h\d)>/gi, '\n')
    .replace(/<[^>]+>/g, ' '))
    .replace(/[ \t ]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim();
}

// A notice date written into its link, such as Reminder_21102026.pdf, /2026-10-21/ or BPSC-20260720.
export function dateFromLink(link) {
  // Also BPSC's compact BPSC-20260720 (year first, no separators).
  const m = link.match(/(?<!\d)(\d{2})[-_.]?(\d{2})[-_.]?(20\d{2})(?!\d)/) ?? link.match(/(?<!\d)(20\d{2})[-_/]?(\d{2})[-_/]?(\d{2})(?!\d)/);
  if (!m) return null;
  const [y, mo, d] = m[3].length === 4 ? [m[3], m[2], m[1]] : [m[1], m[2], m[3]];
  const iso = `${y}-${mo}-${d}`;
  return Number(mo) <= 12 && Number(d) <= 31 && !Number.isNaN(Date.parse(iso)) ? iso : null;
}
