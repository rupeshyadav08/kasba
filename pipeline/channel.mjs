// Posts stories that just went live to Kasba's public Telegram channel (telegramChannel in
// pipeline/config.json, such as @kasbanews). Run by the deploy workflow after an upload: node pipeline/channel.mjs <from> <to>
// lists English stories added between the two commits. At most `max` posts per deploy, newest
// first, so the channel never floods.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { sendTo } from './lib/telegram.mjs';

const [from, to] = process.argv.slice(2);
const config = JSON.parse(readFileSync(new URL('./config.json', import.meta.url), 'utf8'));
const channel = process.env.TELEGRAM_CHANNEL || config.telegramChannel;
const max = 6;
if (!channel || !from || !to) { console.log('No channel or no previous deploy: nothing posted.'); process.exit(0); }

const files = execFileSync('git', ['diff', '--name-only', '--diff-filter=A', from, to, '--', 'src/content/stories/en/'], { encoding: 'utf8' })
  .split('\n').filter((f) => f.endsWith('.md'));
const field = (text, name) => (text.match(new RegExp(`^${name}: (.*)$`, 'm'))?.[1] ?? '').replace(/^"(.*)"$/, '$1').replace(/\\"/g, '"');
const stories = files.map((f) => {
  const text = readFileSync(f, 'utf8');
  return { id: field(text, 'storyId'), title: field(text, 'title'), summary: field(text, 'summary'), published: field(text, 'published') };
}).filter((s) => s.id && s.title).sort((a, b) => b.published.localeCompare(a.published)).slice(0, max);

for (const s of stories) {
  await sendTo(channel, `${s.title}\n\n${s.summary}\n\nhttps://kasba.co.in/en/story/${s.id}`)
    .then(() => console.log(`Posted ${s.id}`), (e) => console.log(`Could not post ${s.id}: ${e.message}`));
}
console.log(`${files.length} new stories, ${stories.length} posted to ${channel}.`);
