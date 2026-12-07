import { getCollection, type CollectionEntry } from 'astro:content';
import type { Lang } from './i18n';

export const livePath = (lang: Lang, id: string) => `${lang === 'hi' ? '' : '/en'}/live/${id}`;

const matches = (page: CollectionEntry<'live'>, s: CollectionEntry<'stories'>) => {
  const text = `${s.data.title} ${s.data.summary}`.toLowerCase();
  return page.data.match.some((w) => text.includes(w.toLowerCase()));
};

// Stories for a live page from its window before this build, newest first.
export async function liveUpdates(page: CollectionEntry<'live'>, now = Date.now()) {
  const since = now - page.data.hours * 3600e3;
  return (await getCollection('stories', ({ data }) => data.lang === page.data.lang && data.published.getTime() >= since))
    .filter((s) => matches(page, s))
    .sort((a, b) => b.data.published.getTime() - a.data.published.getTime());
}

// Live pages with at least one update in their window, for the home page.
export async function activeLive(lang: Lang) {
  const pages = (await getCollection('live', ({ data }) => data.lang === lang)).sort((a, b) => a.data.order - b.data.order);
  const out = [];
  for (const page of pages) {
    const updates = await liveUpdates(page);
    if (updates.length) out.push({ page, count: updates.length, last: updates[0].data.published });
  }
  return out;
}
