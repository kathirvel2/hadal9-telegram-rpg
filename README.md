# PaperPulse — Telegram Crypto Paper Trading Mini App

A fast, zero-dependency **Telegram Mini App** + **Bot** for practicing crypto spot trading with virtual cash (`$10,000` starting balance). Built to run out of the box on **Bot-Hosting.net** (Node.js 20+ / 24).

- **Mini App URL:** `https://fgsrkeu86r.apps.bot-hosting.cloud`
- **Default Port:** `25375` (`PORT` env var)
- **Runtime:** Pure Node.js ESM — zero external npm packages required

---

## Features (v1.1)

- **39 Multi-Asset Instruments:**
  - **Crypto (16):** BTC, ETH, SOL, BNB, XRP, ADA, DOGE, AVAX, SUI, TON, LINK, UNI, AAVE, PEPE, SHIB, LTC
  - **US Stocks & ETFs (10):** NVDA, AAPL, TSLA, MSFT, AMZN, META, GOOGL, AMD, SPY, QQQ
  - **India / NSE (8):** RELIANCE, TCS, INFY, HDFCBANK, TATAMOTORS, ICICIBANK, ITC, NIFTY 50 (settled in USD with live native `₹` display)
  - **Metals & FX (5):** Gold, Silver, Crude Oil WTI, EUR/USD, USD/INR
- **Resilient Live Feeds:** **Binance → Bybit → CoinGecko** for Crypto, **Yahoo Finance** for US Stocks / India / Metals & FX, plus smooth simulated fallback
- **Fullscreen Telegram Mini App:** Auto-calls `requestFullscreen()` (Bot API 8.0+) + `disableVerticalSwipes()`, respects safe-area insets, plus a manual fullscreen toggle
- **Interactive Charts:** TradingView `lightweight-charts` candlestick + volume (`1m`–`1d`) with live **OHLC crosshair legend**, **Entry/TP/SL price lines**, and native Canvas fallback
- **Paper Trading Engine & Risk Tools:**
  - Market & Limit Buy/Sell orders with quick sizing (`25%`, `50%`, `75%`, `MAX`)
  - Stacked **Take Profit / Stop Loss** rows with preset pills (`+3%`–`+20%` / `-2%`–`-15%`), live `$` gain/risk preview, **Risk:Reward ratio** badge, and inline TP/SL editor on open positions
  - Optional **Trade Journal tags** (`Breakout`, `Dip Buy`, `Swing`, `Scalp`, `News`)
  - Favorites watchlist (`★`), sorting (`Gainers`, `Losers`, `Price`), and **Equity Performance Curve**
  - **Shareable HD PNG Cards** (`Share` button in Portfolio, plus `Send to Chat`)
  - **Easy Beginner Guide tab** (`Guide` nav tab & `/guide` deep link) with visual diagrams, candlestick anatomy, and interactive Risk:Reward calculator
  - Verified Telegram `initData` HMAC-SHA256 authentication (plus sandboxed browser preview mode)
- **Native Telegram Rich Messages (`sendRichMessage`, Bot API 10.x) + Crisp HD PNG Cards:**
  - `/start`, `/portfolio`, `/pnl`, `/markets`, `/ranks`, `/reset`, and auto **TP/SL/Limit alerts** send real `sendRichMessage` posts with `<h2>` headings, native bordered compact `<table>` tables, collapsible `<details>` sections, and inline 24-bit `800×450` PNG cards (using native `zlib.deflateSync` + `Inter`/`JetBrains Mono` atlas — ultra-low CPU, zero deps)
  - Graceful fallback to `sendPhoto` / `sendMessage` if ever needed
  - `/guide` opens the visual beginner guide
- **Portfolio & Leaderboard:** Live equity, cash/multi-asset allocation bar, realized/unrealized PnL, win rate, open orders, trade history, 1-tap close, account reset, and global trader rankings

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
