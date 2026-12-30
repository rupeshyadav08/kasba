# Kasba

Hindi-first news for small-town India: official updates explained simply, with "what this means for you".

- Site: Astro static site on Cloudflare Pages, live at https://kasba.co.in
- Content: Markdown files in `src/content/` (one file per story)
- Live pages (Dec 2026): `src/content/live/{hi,en}/<id>.md` define running topics (stock market, box office, gold). `/live/<id>` and `/en/live/<id>` list the stories whose title or summary has a `match` word, from the last `hours` before the build, as a timeline with LiveBlogPosting data; the home page links the ones with updates.
- Paused since 28 Dec 2026: with `pauseReportStories: true` in `pipeline/config.json`, all `kind: trend` and `kind: report` sources are skipped, so the site carries only stories from official sources. Set it to `false` to bring them back.
- Rewritten stories (`storyType: report`) are hidden from Google with a `googlebot` noindex tag; readers and other search engines still find them. `keepInGoogle: true` in a story's front matter keeps it visible, for one since rebuilt from official sources. The rule is in `src/lib/search.ts`.
- Daily limit: `maxStoriesPerDay` (15) covers both pipelines together. General notices stop at `maxGeneralStoriesPerDay` (8), which leaves room for exam, job and scheme stories. Links the editor sends are always written.
- Trending news (Dec 2026): the India runner reads Google Trends India (`trends-in`, the news reports Google links for each trending search) the Hindustan Times and Pinkvilla entertainment feeds, Hindustan Times football and business, and Mint markets and money (share market, gold). These `kind: trend` / `kind: report` items use `reportPrompt` in `pipeline/lib/prompt.mjs`: every fact credited to its outlet, no copied text, no own film rating; stories get `storyType: report` and an `outlets` list. Sites whose robots.txt says no, or that refuse servers (Koimoi, Indian Express, NDTV, The Hindu feed, News18, Times of India, Filmibeat, Zee News, Live Hindustan, ABP Live, Bollywood Life, Business Standard, Moneycontrol, Economic Times), are not used. A report's date is its feed item's date.
- Pipeline: scheduled GitHub Actions job (`pipeline/`) that fetches official sources, drafts with an AI model (DeepSeek for now, set in `pipeline/config.json`), and publishes every story straight away (since 30 Nov 2026 there is no approval step); the editor gets a Remove button on Telegram

Secrets (API keys, bot tokens) live only in GitHub Actions secrets, never in this repo.

## Run locally

Needs Node 22.23.4 or newer (`.node-version` pins 24 for Cloudflare Pages).

```sh
npm install
npm run dev      # http://localhost:4321
npm run build    # static site in dist/
```

## Story files

Each story is one Markdown file per language: `src/content/stories/hi/<id>.md` and `src/content/stories/en/<id>.md`, sharing the same `storyId`. The front matter fields (title, summary, meaning, keyFacts, faq, source, category, author, published) are checked at build time in `src/content.config.ts`, so a story missing its source or "what this means for you" box fails the build instead of going live.

Files marked `sample: true` exist only to show the layout and will be deleted before launch.

## News pipeline

`.github/workflows/pipeline.yml` runs `node pipeline/run.mjs` three times a day (about 7:45, 13:15 and 19:15 India time), straight away when the editor taps Approve or Reject on Telegram (and on demand from the Actions tab, with a "draft only" option).

Each run:
1. Reads the editor's 🗑 Remove taps from Telegram (and ✅ Approve / ❌ Reject taps on drafts made before 30 Nov 2026; any such draft still waiting is published on the next run). Approved drafts become story files in `src/content/stories/` and are committed, which makes Cloudflare rebuild the site.
2. Reads the feeds in `pipeline/sources.json`, skips links already in `pipeline/state.json`, opens each new notice, and asks the model (rules in `pipeline/lib/prompt.mjs`) for a Hindi and English draft. Drafts that fail the story checks are dropped; useful ones are saved in `pipeline/drafts/` and sent to Telegram.

The job runs on GitHub's servers. PIB, CBSE and the Supreme Court site refuse any request whose User-Agent names a bot, so the pipeline sends Node's default User-Agent with a `From: admin@kasba.co.in` header. Scanned PDFs are read with OCR (tesseract, Hindi + English). RBI's PDF host shows any program a CAPTCHA, so RBI notices are read from the page itself. Sources marked `"india": true` (none today) would be read by `.github/workflows/pipeline-india.yml` on a self-hosted runner in India labelled `kasba-india` (Rupesh's Mac), with its own `pipeline/state-india.json`. `probe_urls` prints what the pipeline sees on given pages (`pipeline/probe.mjs`).

State and weather sources read by the India runner (`"india": true`): BPSC, IBPS, DSSSB, the UP Police recruitment board, CSBC (Bihar Police), MP Board and IMD press releases.

Sources: PIB (Hindi), RBI press releases and notifications, SEBI, CBSE, NTA, UP Board, the UP Information Department, Supreme Court press releases, BCCI press releases and ICC media releases (cricket), and CAG press releases on audit reports (always sent to the editor, never auto-published) (`pipeline/sources.json`; RSS feeds or listing pages with a link pattern; PDFs are read with `pdftotext`). A story with no fitting stock photo gets a headline card instead (`pipeline/lib/card.mjs`, Mukta fonts in `pipeline/fonts` under the SIL Open Font License); cards are used for share previews and Google Discover, not shown next to the headline on the site. Browser notifications: readers tap "अलर्ट चालू करें" on a story or the last-dates page; the result watcher Worker (`workers/watcher/push.js`) keeps the subscription, reads the site's `/push.json` every 30 minutes and sends at most 5 alerts a day for jobs, results, schemes, weather and last dates; `public/sw.js` shows the headline. `GET /push/status` on the Worker shows subscribers and what was sent. Evergreen guide pages (`src/content/exams`, served at `/exam/<id>`) collect every story whose text has one of the guide's `match` words; after each run, `pipeline/lib/guides.mjs` rewrites the guide's "where things stand now" box (`now`, `nowFacts`) from the new stories and moves its `updated` date. Odd or funny real incidents from official records (court and consumer forum orders) are written in a light tone under the record rules, with private persons unnamed, and always go to the editor; there is no feed of such cases, so they come from the sources above or from links the editor sends. Sites whose robots.txt asks bots to stay away (UPSC, UPPSC, UPSSSC, NDMA Sachet) are not read. The editor can also send any official (gov.in, nic.in and similar) link to the bot, and the next run drafts it.

Secrets it needs (GitHub Actions secrets): `DEEPSEEK_API_KEY` (or `ANTHROPIC_API_KEY` if `provider` is switched to `anthropic`), `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`. Only taps from `TELEGRAM_CHAT_ID` count.
