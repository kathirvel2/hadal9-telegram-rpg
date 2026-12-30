# Chronicle — Live Classic Story Bot (Telegram)

> **Timeless public-domain sci-fi novels, unfolded quietly in real time on Telegram.**
> Pure living prose. Natural-pace AI draft streaming (`sendMessageDraft`). Colored Reply Keyboard buttons (Bot API 9.4+). Zero artificial images breaking the spell.

---

## Live Story Shelf (Project Gutenberg Classics)
1. **Twenty Thousand Leagues Under the Seas** *(Jules Verne, 1870 · PG #164 · 44k+ downloads)* — **Chapter 1: "The Shifting Reef" (Live Now — 3 cliffhanger paths!)**
2. **Frankenstein** *(Mary Shelley, PG #84 · 118k+ downloads)* — *Queued next*
3. **The War of the Worlds** *(H. G. Wells, PG #36 · 50k+ downloads)* — *Queued next*
4. **The Time Machine** *(H. G. Wells, PG #35 · 45k+ downloads)* — *Queued next*
5. **The Invisible Man** *(H. G. Wells, PG #5230 · 30k+ downloads)* — *Queued next*
6. **Journey to the Centre of the Earth** *(Jules Verne, PG #18857 · 27k+ downloads)* — *Queued next*
7. **The Island of Doctor Moreau** *(H. G. Wells, PG #159 · 26k+ downloads)* — *Queued next*

---

## What Changed for Immersion
- **Natural Writing Speed (No More Flash-Spam!):**
  - Streams ~3 words per frame with **`490ms`** cadence, **`920ms`** pauses on `. ! ? … —`, and **`1,300ms`** breathing pauses between paragraphs via **`sendMessageDraft`** (HTML tags always stay balanced!).
  - Toggle speed anytime with **`/speed`** or the **`Pace`** button (`Natural`, `Slow`, `Fast`).
  - When **Forum Topic Mode** is off in `@BotFather`, falls back smoothly to paragraph-by-paragraph **`typing…`** pacing.
- **Pure Living Text (No Images):** Story flow uses pure rich Telegram HTML (`<code>` scene stamps, `<i>` whispers, `<blockquote>` letters & cliffhangers) — no artificial photo breaks. *(Previous HADAL-9 files/assets remain in the repo untouched.)*
- **Colored Reply Keyboard (Bot API 9.4+):** Instinctive moment-to-moment choices styled with `"primary"` (blue), `"success"` (green), and `"danger"` (red).

---

## Deploy on Bot-Hosting.net
1. Pull latest from **`https://github.com/kathirvel2/hadal9-telegram-rpg`** (or upload **`hadal9-bothosting.zip`** and extract at `/`).
2. Confirm **Startup**:
   - Runtime: **Node.js 24**
   - Entry file: **`index.js`**
   - Start command: **Default**
3. Confirm **Environment**:
   - `TELEGRAM_BOT_TOKEN` (Secret) = token from `@BotFather`
4. Click **Start** and send **`/start`**.
5. *(Recommended for true smooth word-by-word animation: enable **Forum Topic Mode** for your bot in `@BotFather` → Bot Settings → Group Privacy → Forum Topic Mode.)*

---

## Local Commands
```bash
npm test      # Verify all story links, HTML balancer, natural streamer & keyboard flow
npm run build # Rebuild plain JS into dist/ (committed for GitHub imports)
npm run package # Build fresh ../hadal9-bothosting.zip
```
