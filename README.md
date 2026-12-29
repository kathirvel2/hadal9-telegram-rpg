# HADAL-9: The Sunken Signal

> **A choice-driven deep-ocean sci-fi RPG for Telegram**, complete with **12 card-like illustrations**, **automatic encounter combat**, **7 collectable relics**, **4 abyssal monsters**, ally consequences, persistent Archive Codex, and **6 unlockable endings**.

Zero external npm dependencies — boots in **<1 second** on **Bot-Hosting.net (Node.js 24)** with **0 MB `node_modules`**, and stays compatible with **Cloudflare Workers + D1** for later scaling.

---

## Option A — Deploy on Bot-Hosting.net (Fastest, Free Testing)

### Upload as ZIP (Root-Ready)
1. Use the prepared **`hadal9-bothosting.zip`** (or run `npm run package` to regenerate it).
2. In **Bot-Hosting.net**, create a **Node.js** deployment (Runtime: **Node.js 24**).
3. Open **Files → Upload** and upload `hadal9-bothosting.zip`, then click **Extract**.
   - All files (`index.js`, `package.json`, `dist/`, `assets/`) sit directly at the **zip root** — no extra subfolder moving needed!
   - Do **not** upload `node_modules` (this project needs zero npm packages!).
4. Open **Startup** (Settings) and confirm:
   - **Runtime:** `Node.js` — **Version:** `24`
   - **Entry file:** `index.js`
   - **Start command:** `Default`
5. Open **Environment → Add variable**:
   - **Key:** `TELEGRAM_BOT_TOKEN` (check **Secret**)
   - **Value:** your bot token from `@BotFather`
   *(Optional: `PACING_DELAY_MS` defaults to `800`, `DATA_FILE` defaults to `./data/hadal9_state.json`.)*
6. Click **Start**!
   - Saves, unlocks, and cached Telegram `file_id`s persist automatically in `./data/hadal9_state.json`.
   - On first send, each card image uploads straight from the bundled `./assets/cards/` folder and caches its `file_id` forever.
   - *(On Bot-Hosting's Free plan, click **Renew** every 4 days to keep the bot running.)*

### Or Import Directly from GitHub
In Bot-Hosting.net, choose **Import from GitHub** and select:
`https://github.com/kathirvel2/hadal9-telegram-rpg`  
Then add `TELEGRAM_BOT_TOKEN` in **Environment** and click **Start**.

---

## Option B — Local Playtest & Tests
```bash
npm test          # Run story, combat, persistence, Worker & index.js tests
npm run play      # Play the entire game in your terminal (no token needed!)
npm run build     # Rebuild dist/ plain JS files from src/
npm run package   # Build fresh ../hadal9-bothosting.zip for upload
```

Run live from your computer:
```bash
TELEGRAM_BOT_TOKEN="YOUR_TOKEN" npm start
```

---

## Option C — Future Upgrade: Cloudflare Workers + D1 (Zero Card, No 4-Day Renewal)
The TypeScript Worker entrypoint (`src/index.ts`), `wrangler.toml`, and `migrations/0001_init.sql` remain intact when you are ready to move off polling:
```bash
npx wrangler login
npx wrangler d1 create hadal9-db        # paste database_id into wrangler.toml
npx wrangler d1 migrations apply hadal9-db --remote
npx wrangler secret put TELEGRAM_BOT_TOKEN
npx wrangler secret put TELEGRAM_WEBHOOK_SECRET
npx wrangler secret put ADMIN_SECRET
npx wrangler deploy
```
Then open once:
`https://<your-worker>.<your-subdomain>.workers.dev/setup-webhook?secret=<ADMIN_SECRET>`

---

## Project Structure
- `index.js` — Root Node.js entrypoint for Bot-Hosting.net
- `dist/` — Prebuilt zero-dependency plain ESM JavaScript (Node 20/22/24/26)
- `assets/cards/` — 12 generated card illustrations (scenes, monsters, relic, endings)
- `docs/STORY_BIBLE.md` — Plot arc, stats, relics, bestiary & endings reference
- `src/` — TypeScript source (`data/`, `engine/`, `telegram/`, `bot.ts`, Worker `index.ts`)
- `migrations/0001_init.sql` — Optional Cloudflare D1 schema
- `scripts/` — `build_dist.mjs`, `play_cli.ts`, `poll_local.ts`
- `tests/` — Automated graph, asset, caption, combat, store & Worker tests
