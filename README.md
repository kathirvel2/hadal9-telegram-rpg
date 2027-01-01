# PaperPulse — Telegram Crypto Paper Trading Mini App

A fast, zero-dependency **Telegram Mini App** + **Bot** for practicing crypto spot trading with virtual cash (`$10,000` starting balance). Built to run out of the box on **Bot-Hosting.net** (Node.js 20+ / 24).

- **Mini App URL:** `https://fgsrkeu86r.apps.bot-hosting.cloud`
- **Default Port:** `25375` (`PORT` env var)
- **Runtime:** Pure Node.js ESM — zero external npm packages required

---

## Features (v1)

- **16 Crypto Pairs:** BTC, ETH, SOL, BNB, XRP, ADA, DOGE, AVAX, SUI, TON, LINK, UNI, AAVE, PEPE, SHIB, LTC
- **Resilient Price Feeds:** Automatically tries **Binance → Bybit → CoinGecko**, with a live simulated fallback if outbound APIs are blocked
- **Interactive Charts:** TradingView `lightweight-charts` candlestick + volume chart (`1m`, `5m`, `15m`, `1h`, `4h`, `1d`) with a native Canvas fallback
- **Paper Trading Engine:**
  - Market & Limit Buy/Sell orders
  - Optional Take Profit (TP) & Stop Loss (SL) auto-execution
  - Quick sizing chips (`25%`, `50%`, `75%`, `MAX`) and realistic `0.05%` taker fee
  - Server-side price enforcement (client never dictates fill price)
  - Verified Telegram `initData` HMAC-SHA256 authentication (with sandboxed browser preview mode)
- **Portfolio & Leaderboard:** Live equity, cash/crypto allocation bar, realized/unrealized PnL, win rate, open orders, trade history, 1-tap close, account reset, and global trader rankings
- **Telegram Bot Commands:** `/start`, `/markets`, `/portfolio`, `/ranks`, `/reset` + automatic **Trade** menu button & inline WebApp launcher + TP/SL/limit fill DM alerts

---

## Deploy on Bot-Hosting.net

1. Pull latest from `https://github.com/kathirvel2/hadal9-telegram-rpg`
2. **Startup settings:**
   - Runtime: **Node.js 24**
   - Entry file: **`index.js`**
   - Start command: Default (`npm start`)
3. **Environment variables:**
   - `TELEGRAM_BOT_TOKEN` (Secret) — same bot token from `@BotFather`
   - `PORT` — `25375` (already the default; matches your canonical URL proxy)
   - `MINIAPP_URL` — `https://fgsrkeu86r.apps.bot-hosting.cloud` (already the default)
4. Click **Start** — the server serves both the Mini App on `:25375` and starts Telegram polling automatically.
5. Health check: `https://fgsrkeu86r.apps.bot-hosting.cloud/health`

---

## Local Development

```bash
cp .env.example .env   # optional — works in browser preview mode even without a token
npm start              # starts server on http://localhost:25375
npm test               # runs trading, auth, and HTTP API tests
```

## Project Layout

```text
index.js             # Entry point (HTTP server + polling bot + order matcher loop)
server/
  config.js          # .env loader, config defaults, 16 crypto pairs
  auth.js            # Telegram initData HMAC-SHA256 verifier + preview resolver
  store.js           # Atomic JSON persistence (./data/paperpulse_state.json)
  market.js          # Binance / Bybit / CoinGecko / simulated ticker & klines feed
  trading.js         # Order execution, limit & TP/SL matcher, PnL, leaderboard
  bot.js             # Telegram long-polling bot & WebApp menu button setup
  http.js            # Static file server + /api/* endpoints + /health
public/
  index.html         # Mobile-first Telegram Mini App shell
  styles.css         # Dark financial terminal design system
  app.js             # Charts, trade ticket, portfolio, leaderboard, haptics
tests/
  trading.test.js    # Unit & API integration tests
```
