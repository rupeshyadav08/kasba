import type { CollectionEntry } from 'astro:content';

// Stories rewritten from other outlets stay readable on Kasba but are hidden from Google
// (Dec 2026). astro.config.mjs applies the same rule to the sitemap's dates.
export const hiddenFromGoogle = ({ data }: CollectionEntry<'stories'>) => data.storyType === 'report' && !data.keepInGoogle;
