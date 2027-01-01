import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PaperStore } from '../server/store.js';
import { MarketService } from '../server/market.js';
import { TradingService, TradeError } from '../server/trading.js';
import { verifyTelegramInitData } from '../server/auth.js';
import { createAppServer } from '../server/http.js';
import {
  renderPortfolioGif,
  renderMarketsGif,
  renderTradeAlertGif,
  renderRanksGif,
} from '../server/gif_renderer.js';

function makeTempStore() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'paperpulse-test-'));
  return new PaperStore(path.join(dir, 'state.json'));
}

function signInitData(userObj, botToken) {
  const authDate = Math.floor(Date.now() / 1000);
  const params = new URLSearchParams({
    auth_date: String(authDate),
    user: JSON.stringify(userObj),
  });
  const pairs = [];
  for (const [k, v] of params.entries()) pairs.push(`${k}=${v}`);
  pairs.sort((a, b) => a.localeCompare(b));
  const secret = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
  const hash = crypto.createHmac('sha256', secret).update(pairs.join('\n')).digest('hex');
  params.set('hash', hash);
  return params.toString();
}

test('verifyTelegramInitData validates real HMAC signatures and rejects tampering', () => {
  const token = '123456:TEST_TOKEN_ABC';
  const signed = signInitData({ id: 42, first_name: 'Alice', username: 'alice' }, token);
  const user = verifyTelegramInitData(signed, token);
  assert.equal(user?.id, '42');
  assert.equal(user?.name, 'Alice');

  const tampered = signed.replace('Alice', 'Mallory');
  assert.equal(verifyTelegramInitData(tampered, token), null);
  assert.equal(verifyTelegramInitData(signed, 'wrong:token'), null);
});

test('market buy, average entry, sell, and realized PnL math', () => {
  const store = makeTempStore();
  const market = new MarketService();
  const trading = new TradingService(store, market);
  const alice = { id: '100', telegramId: 100, name: 'Alice' };

  const btc = market.getTicker('BTCUSDT');
  btc.price = 100000;

  const buy1 = trading.placeOrder(alice, { symbol: 'BTCUSDT', side: 'BUY', type: 'MARKET', usdAmount: 2000 });
  assert.equal(buy1.filled, true);
  assert.equal(buy1.portfolio.positions.length, 1);
  assert.equal(buy1.portfolio.positions[0].qty, 0.02);
  assert.ok(buy1.portfolio.cash < 8000); // fee charged

  // Price rises +20% and sell half
  btc.price = 120000;
  const sell1 = trading.placeOrder(alice, { symbol: 'BTCUSDT', side: 'SELL', type: 'MARKET', qty: 0.01 });
  assert.equal(sell1.filled, true);
  assert.ok(sell1.trade.pnl > 198 && sell1.trade.pnl < 200);
  assert.equal(sell1.portfolio.wins, 1);
  assert.equal(sell1.portfolio.positions[0].qty, 0.01);

  // Insufficient funds rejected
  assert.throws(
    () => trading.placeOrder(alice, { symbol: 'BTCUSDT', side: 'BUY', type: 'MARKET', usdAmount: 50000 }),
    TradeError,
  );
});

test('limit buy order reserves cash, cancels cleanly, and auto-fills on trigger', async () => {
  const store = makeTempStore();
  const market = new MarketService();
  const notes = [];
  const trading = new TradingService(store, market, async (id, text) => notes.push({ id, text }));
  const bob = { id: '200', telegramId: 200, name: 'Bob' };

  const eth = market.getTicker('ETHUSDT');
  eth.price = 3000;

  // Place limit buy below market
  const placed = trading.placeOrder(bob, {
    symbol: 'ETHUSDT',
    side: 'BUY',
    type: 'LIMIT',
    limitPrice: 2800,
    usdAmount: 1000,
  });
  assert.equal(placed.filled, false);
  assert.equal(placed.portfolio.orders.length, 1);
  assert.ok(placed.portfolio.cash < 9000);

  // Cancel restores reserved cash
  const cancelled = trading.cancelOrder(bob, placed.order.id);
  assert.equal(cancelled.portfolio.orders.length, 0);
  assert.equal(cancelled.portfolio.cash, 10000);

  // Re-place and trigger TP after fill
  trading.placeOrder(bob, {
    symbol: 'ETHUSDT',
    side: 'BUY',
    type: 'LIMIT',
    limitPrice: 2800,
    usdAmount: 1400,
    tp: 3500,
  });

  eth.price = 2750;
  await trading.processTriggers();
  let view = trading.getPortfolio(bob);
  assert.equal(view.orders.length, 0);
  assert.equal(view.positions.length, 1);

  eth.price = 3600;
  await trading.processTriggers();
  view = trading.getPortfolio(bob);
  assert.equal(view.positions.length, 0);
  assert.equal(view.wins, 1);
  assert.equal(notes.length, 2);
});

test('HTTP server serves health, markets, portfolio, orders, and rejects bad initData', async () => {
  const store = makeTempStore();
  const market = new MarketService();
  const trading = new TradingService(store, market);
  const botToken = '999:SECRET';
  const server = createAppServer({ market, trading, botToken });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  const base = `http://127.0.0.1:${addr.port}`;

  try {
    const health = await fetch(`${base}/health`).then((r) => r.json());
    assert.equal(health.ok, true);

    const html = await fetch(`${base}/`).then((r) => r.text());
    assert.match(html, /PaperPulse/);

    const bad = await fetch(`${base}/api/portfolio`, {
      headers: { 'x-telegram-init-data': 'user=%7B%22id%22%3A1%7D&hash=deadbeef' },
    });
    assert.equal(bad.status, 401);

    const signed = signInitData({ id: 777, first_name: 'Tester' }, botToken);
    const pf = await fetch(`${base}/api/portfolio`, {
      headers: { 'x-telegram-init-data': signed },
    }).then((r) => r.json());
    assert.equal(pf.ok, true);
    assert.equal(pf.portfolio.cash, 10000);
    assert.equal(pf.portfolio.user.name, 'Tester');

    const gifRes = await fetch(`${base}/api/card/portfolio.gif`, {
      headers: { 'x-telegram-init-data': signed },
    });
    assert.equal(gifRes.status, 200);
    assert.equal(gifRes.headers.get('content-type'), 'image/gif');
    const gifBuf = Buffer.from(await gifRes.arrayBuffer());
    assert.equal(gifBuf.subarray(0, 6).toString('ascii'), 'GIF89a');
    assert.equal(gifBuf[gifBuf.length - 1], 0x3b);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('pure-JS GIF renderer produces valid animated GIF89a buffers for all 4 card types', () => {
  const store = makeTempStore();
  const market = new MarketService();
  const trading = new TradingService(store, market);
  const alice = { id: '501', telegramId: 501, name: 'Alice Pro' };
  trading.placeOrder(alice, { symbol: 'BTCUSDT', side: 'BUY', type: 'MARKET', usdAmount: 2500 });
  const pf = trading.getPortfolio(alice);
  const board = trading.getLeaderboard(alice.id, 10);

  const gifs = [
    ['portfolio', renderPortfolioGif(pf, market.getStatus())],
    ['markets', renderMarketsGif(market.getMarkets(), market.getStatus())],
    ['tp_alert', renderTradeAlertGif({ side: 'SELL', base: 'BTC', reason: 'TAKE_PROFIT', qty: 0.02, price: 105000, notional: 2100, pnl: 210 })],
    ['sl_alert', renderTradeAlertGif({ side: 'SELL', base: 'NVDA', reason: 'STOP_LOSS', qty: 5, price: 120, notional: 600, pnl: -45 })],
    ['ranks', renderRanksGif(board)],
  ];

  for (const [name, buf] of gifs) {
    assert.ok(buf.length > 5000, `${name} gif unexpectedly small: ${buf.length}`);
    assert.equal(buf.subarray(0, 6).toString('ascii'), 'GIF89a', `${name} missing GIF89a header`);
    assert.equal(buf[buf.length - 1], 0x3b, `${name} missing GIF trailer`);
    assert.ok(buf.includes(Buffer.from('NETSCAPE2.0')), `${name} missing infinite loop extension`);
  }
});
