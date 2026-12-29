# HADAL-9: The Sunken Signal

> **A choice-driven deep-ocean sci-fi RPG for Telegram**, complete with card-like artwork, automatic encounter combat, collectable relics, ally flags, bestiary codex, and **6 unlockable endings**.

Built for **free, zero-card 24/7 hosting** on **Cloudflare Workers + D1 (SQLite)** with automatic Telegram `file_id` image caching.

---

## Features
- **Card-Like Deep-Ocean Artwork (12 included in `assets/cards/`):** Cohesive painterly abyssal scenes, monsters, relics, and endings.
- **Automatic Choice-Driven Combat:** Pick one strategic tactic (e.g. *Ignite Magnesium Flare*, *Fire Pneumatic Lance*, *Cut Engines & Drift Silent*, *Broadcast Choir Recorder*) and watch a 3-round battle resolve automatically using weaknesses, relics, and companion flags!
- **Branch-and-Bottleneck Story + Delayed Consequences:** Saving **Dr. Nadia Orlova**, recovering the **Choir Recorder**, or claiming the **Living Pearl** changes both the final boss fight and which endings unlock.
- **Typing Pacing UX:** Uses Telegram's `typing...` action + clean new scene cards (powered by `ctx.waitUntil()` so Telegram always receives an instant `200 OK`).
- **Persistent Archive Codex (`/codex`):** Tracks unlocked **Endings (`X/6`)**, **Monsters (`X/4`)**, and **Relics (`X/7`)** across runs.
- **Zero-Cost Image Delivery:** Automatically caches Telegram `file_id`s in D1 after the first upload so every player receives crisp cards instantly with zero bandwidth bill.

---

## Quick Local Playtest (No Token Needed)
```bash
npm test          # Verify story graph, card assets, caption limits & auto-combat
npm run typecheck # TypeScript check
npm run play      # Play the entire game in your terminal right now!
```

## Quick Live Test on Telegram (Local Polling)
1. Message `@BotFather` on Telegram → `/newbot` → copy your token.
2. Run:
   ```bash
   TELEGRAM_BOT_TOKEN="YOUR_TOKEN" npm run poll
   ```
3. Open your bot in Telegram and send `/start`!

---

## Deploy Free Forever on Cloudflare Workers + D1 (Zero Credit Card)

1. Install dependencies & log in to Cloudflare:
   ```bash
   npm install
   npx wrangler login
   ```

2. Create the free D1 database:
   ```bash
   npx wrangler d1 create hadal9-db
   ```
   Copy the `database_id` printed by Wrangler into `wrangler.toml`.

3. Apply the schema:
   ```bash
   npx wrangler d1 migrations apply hadal9-db --remote
   ```

4. Set your secrets:
   ```bash
   npx wrangler secret put TELEGRAM_BOT_TOKEN
   npx wrangler secret put TELEGRAM_WEBHOOK_SECRET
   npx wrangler secret put ADMIN_SECRET
   ```

5. Deploy:
   ```bash
   npx wrangler deploy
   ```

6. Register your webhook + command menu once by visiting:
   ```text
   https://<your-worker>.<your-subdomain>.workers.dev/setup-webhook?secret=<ADMIN_SECRET>
   ```

Done! Open your bot in Telegram and tap `/start`.

---

## Project Structure
- `assets/cards/` — 12 generated card illustrations (scenes, monsters, relic, endings)
- `docs/STORY_BIBLE.md` — Plot arc, stats, relics, bestiary & endings reference
- `src/data/` — Types, catalog (relics, monsters, endings), and branching story graph
- `src/engine/` — Automatic combat resolver, game state reducer, D1 + memory stores
- `src/telegram/` — Zero-dependency Bot API client (`file_id` cache + safe HTML) and paced update handler
- `src/index.ts` — Cloudflare Workers entrypoint (`/telegram/webhook`, `/setup-webhook`, `/health`)
- `migrations/0001_init.sql` — Cloudflare D1 SQLite schema
- `scripts/` — CLI playtest (`play_cli.ts`) and local Telegram polling (`poll_local.ts`)
- `tests/` — Automated graph, asset, caption, combat, and playthrough tests
