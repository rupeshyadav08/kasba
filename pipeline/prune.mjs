// Weekly clean-up: removes stories that got no search traffic, to keep the site under
// Cloudflare Pages' 20,000-file limit and keep Google's attention on pages people read.
//
//   node pipeline/prune.mjs list.txt [--dry]
//
// list.txt has one story slug per line (both languages go). The list comes from Search
// Console: stories older than 21 days with 0 clicks and under 10 impressions in 28 days,
// both languages counted together. This script only does safe removal:
//   - skips a story that a redirect points at, or that a guide page names as nowStory
//   - deletes the en and hi Markdown files and pictures no other story uses
//   - removed addresses then show the site's 404 page (noindex), so Google drops them.
//     No redirects: Cloudflare allows only 2,000, and they would run out within weeks.
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const [listFile, ...flags] = process.argv.slice(2);
const dry = flags.includes('--dry');
if (!listFile) { console.error('usage: node pipeline/prune.mjs list.txt [--dry]'); process.exit(1); }

const slugs = fs.readFileSync(listFile, 'utf8').split('\n').map((s) => s.trim()).filter(Boolean);
const storyDir = (l) => path.join(root, 'src/content/stories', l);
const redirects = fs.readFileSync(path.join(root, 'public/_redirects'), 'utf8');
const guideText = ['en', 'hi'].flatMap((l) => {
  const d = path.join(root, 'src/content/exams', l);
  return fs.existsSync(d) ? fs.readdirSync(d).map((f) => fs.readFileSync(path.join(d, f), 'utf8')) : [];
}).join('\n');

const imgsOf = (text) => [...text.matchAll(/\/img\/[^\s"')]+/g)].map((m) => m[0]);
// Pictures used by stories that stay.
const keepSlugs = new Set();
const allFiles = ['en', 'hi'].flatMap((l) => fs.readdirSync(storyDir(l)).map((f) => [l, f]));

const removed = [], skipped = [];
for (const slug of slugs) {
  const target = new RegExp(`\\s/(en/)?story/${slug}\\s`);
  if (target.test(redirects)) { skipped.push(`${slug} (redirect target)`); keepSlugs.add(slug); continue; }
  if (guideText.includes(slug)) { skipped.push(`${slug} (named by a guide)`); keepSlugs.add(slug); continue; }
  const files = ['en', 'hi'].map((l) => path.join(storyDir(l), `${slug}.md`)).filter((f) => fs.existsSync(f));
  if (!files.length) { skipped.push(`${slug} (no file)`); continue; }
  removed.push({ slug, files });
}

const goneSet = new Set(removed.map((r) => r.slug));
const usedImgs = new Set();
for (const [l, f] of allFiles) {
  if (goneSet.has(f.replace(/\.md$/, ''))) continue;
  for (const i of imgsOf(fs.readFileSync(path.join(storyDir(l), f), 'utf8'))) usedImgs.add(i);
}
let imgCount = 0;
for (const r of removed) {
  const imgs = new Set(r.files.flatMap((f) => imgsOf(fs.readFileSync(f, 'utf8'))));
  for (const i of imgs) {
    const p = path.join(root, 'public', i);
    if (usedImgs.has(i) || !fs.existsSync(p)) continue;
    imgCount++;
    if (!dry) fs.rmSync(p);
  }
  if (!dry) for (const f of r.files) fs.rmSync(f);
}

console.log(`${dry ? '[dry] would remove' : 'Removed'} ${removed.length} stories (${removed.reduce((n, r) => n + r.files.length, 0)} pages, ${imgCount} pictures)`);
if (skipped.length) console.log(`Kept ${skipped.length}:\n  ${skipped.join('\n  ')}`);
