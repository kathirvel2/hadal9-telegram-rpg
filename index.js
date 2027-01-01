import { CONFIG } from './server/config.js';
import { PaperStore } from './server/store.js';
import { MarketService } from './server/market.js';
import { TradingService } from './server/trading.js';
import { createDefaultBot } from './server/bot.js';
import { createAppServer } from './server/http.js';

const store = new PaperStore(CONFIG.dataFile);
const market = new MarketService();
const trading = new TradingService(store, market);
const bot = createDefaultBot(trading, market);

trading.setNotifier((telegramId, html, trade) => bot.notifyUser(telegramId, html, trade));

const server = createAppServer({ market, trading, bot, botToken: CONFIG.botToken });

// Periodic market refresh + limit order / TP / SL matcher
const tickerInterval = setInterval(async () => {
  try {
    await market.refreshTickers(true);
    await trading.processTriggers();
  } catch (err) {
    console.warn('[LOOP] Refresh error:', err.message);
  }
}, 8000);

async function main() {
  console.log('[PAPERPULSE] Starting server...');
  await market.start();
  console.log(`[PAPERPULSE] Market feed ready (${market.getStatus().source}, ${market.getMarkets().length} pairs)`);

  server.listen(CONFIG.port, '0.0.0.0', () => {
    console.log(`[PAPERPULSE] Web App & API listening on http://0.0.0.0:${CONFIG.port}`);
    console.log(`[PAPERPULSE] Mini App URL: ${CONFIG.miniAppUrl}`);
  });

  await bot.start();
}

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => {
    console.log(`[PAPERPULSE] Received ${signal}, shutting down cleanly...`);
    clearInterval(tickerInterval);
    bot.stop();
    store.flush();
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 3000).unref();
  });
}

main().catch((err) => {
  console.error('[PAPERPULSE] Fatal startup error:', err);
  process.exit(1);
});
