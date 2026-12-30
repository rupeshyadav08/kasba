// @ts-check
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

// District pages go in the sitemap only once some story is tagged with that
// district; empty ones are noindex (see DistrictPage.astro).
const storyDistricts = new Set();
for (const lang of ['hi', 'en']) {
  const dir = `./src/content/stories/${lang}`;
  for (const f of readdirSync(dir).filter((n) => n.endsWith('.md'))) {
    const fm = readFileSync(`${dir}/${f}`, 'utf8').split('---')[1] ?? '';
    const block = fm.match(/^districts:(.*(?:\n\s+-.*)*)/m)?.[1] ?? '';
    for (const m of block.matchAll(/[a-z]+(?:-[a-z]+)*/g)) storyDistricts.add(m[0]);
  }
}
const keep = (page) => {
  if (page.includes('/offline')) return false;
  const d = page.match(/\/district\/([a-z-]+)/);
  return !d || storyDistricts.has(d[1]);
};

// Small copies of the story pictures for cards and lists (see src/lib/img.ts).
const thumbs = {
  name: 'kasba-thumbs',
  hooks: {
    'astro:build:done': async ({ dir, logger }) => {
      const sharp = (await import('sharp')).default;
      const from = fileURLToPath(new URL('img/s/', dir));
      const to = fileURLToPath(new URL('img/t/', dir));
      mkdirSync(to, { recursive: true });
      const files = readdirSync(from).filter((n) => n.endsWith('.webp'));
      // On the deploy server KASBA_THUMB_CACHE keeps thumbnails from earlier builds, keyed by the
      // picture's contents, so a build resizes only new or changed pictures.
      const cache = process.env.KASBA_THUMB_CACHE;
      if (cache) mkdirSync(cache, { recursive: true });
      let made = 0;
      await Promise.all(files.map(async (n, i) => {
        if (!cache) return sharp(from + n).resize(480, 270).webp({ quality: 60 }).toFile(to + n);
        const kept = `${cache}/${createHash('sha1').update(readFileSync(from + n)).digest('hex')}.webp`;
        if (!existsSync(kept)) {
          // Some pictures are identical, so each write gets its own temporary name.
          const tmp = `${kept}.${process.pid}-${i}`;
          await sharp(from + n).resize(480, 270).webp({ quality: 60 }).toFile(tmp);
          renameSync(tmp, kept);
          made++;
        }
        copyFileSync(kept, to + n);
      }));
      logger.info(cache ? `${files.length} thumbnails (${made} new)` : `${files.length} thumbnails`);
    },
  },
};

// Story pages carry the date they were last changed, so search engines re-read updated ones.
// Stories hidden from Google (src/lib/search.ts) stay in the sitemap with the date they were
// hidden, so Google comes back sooner and sees it.
const HIDDEN_ON = new Date('2026-12-30T16:30:00Z');
const storyDates = new Map();
for (const lang of ['hi', 'en']) {
  const dir = `./src/content/stories/${lang}`;
  for (const f of readdirSync(dir).filter((n) => n.endsWith('.md'))) {
    const fm = readFileSync(`${dir}/${f}`, 'utf8').split('---')[1] ?? '';
    const when = fm.match(/^updated:\s*(\S+)/m)?.[1] ?? fm.match(/^published:\s*(\S+)/m)?.[1];
    let d = when && new Date(when.replace(/^["']|["']$/g, ''));
    if (d && d < HIDDEN_ON && /^storyType: report$/m.test(fm) && !/^keepInGoogle: true$/m.test(fm)) d = HIDDEN_ON;
    if (d && !Number.isNaN(d.getTime())) storyDates.set(`${lang === 'hi' ? '' : '/en'}/story/${f.slice(0, -3)}`, d.toISOString());
  }
}
const lastmod = (item) => {
  const d = storyDates.get(new URL(item.url).pathname);
  return d ? { ...item, lastmod: d } : item;
};

export default defineConfig({
  site: 'https://kasba.co.in',
  trailingSlash: 'never',
  // Inline CSS so the first paint does not wait for a stylesheet request.
  build: { format: 'file', inlineStylesheets: 'always' },
  // i18n pairs each Hindi page with its /en twin in the sitemap (hreflang), which
  // is how search engines show each reader the right language.
  integrations: [thumbs, sitemap({ filter: keep, serialize: lastmod, i18n: { defaultLocale: 'hi', locales: { hi: 'hi-IN', en: 'en-IN' } } })],
});
