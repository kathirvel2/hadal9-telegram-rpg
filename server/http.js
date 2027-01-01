import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONFIG } from './config.js';
import { resolveCaller } from './auth.js';
import { TradeError } from './trading.js';
import {
  renderPortfolioPng,
  renderMarketsPng,
  renderRanksPng,
  renderTradeAlertPng,
} from './card_renderer.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.resolve(__dirname, '../public');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.gif': 'image/gif',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'access-control-allow-origin': '*',
    'access-control-allow-headers': 'content-type, x-telegram-init-data, x-demo-client',
    'access-control-allow-methods': 'GET, POST, DELETE, OPTIONS',
  });
  res.end(body);
}

function sendPng(res, buf, filename) {
  res.writeHead(200, {
    'content-type': 'image/png',
    'content-length': buf.length,
    'content-disposition': `inline; filename="${filename}"`,
    'cache-control': 'no-store',
    'access-control-allow-origin': '*',
  });
  res.end(buf);
}

function readJsonBody(req, maxBytes = 64 * 1024) {
  return new Promise((resolve, reject) => {
    let total = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('Body too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (chunks.length === 0) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

function serveStatic(res, reqPath) {
  let rel = reqPath === '/' ? '/index.html' : reqPath;
  const safePath = path.normalize(rel).replace(/^(\.\.(\/|\\|$))+/, '');
  let filePath = path.join(PUBLIC_DIR, safePath);

  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    if (!path.extname(safePath)) {
      filePath = path.join(PUBLIC_DIR, 'index.html');
    } else {
      res.writeHead(404);
      res.end('Not Found');
      return;
    }
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  const cacheControl = ext === '.html' ? 'no-cache' : 'public, max-age=300';
  res.writeHead(200, {
    'content-type': contentType,
    'cache-control': cacheControl,
  });
  fs.createReadStream(filePath).pipe(res);
}

export function createAppServer({ market, trading, bot = null, botToken = CONFIG.botToken }) {
  const startedAt = Date.now();

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url || '/', 'http://localhost');
      const pathname = url.pathname;

      if (req.method === 'OPTIONS') {
        res.writeHead(204, {
          'access-control-allow-origin': '*',
          'access-control-allow-headers': 'content-type, x-telegram-init-data, x-demo-client',
          'access-control-allow-methods': 'GET, POST, DELETE, OPTIONS',
        });
        res.end();
        return;
      }

      if (pathname === '/health') {
        sendJson(res, 200, {
          ok: true,
          app: 'PaperPulse',
          uptimeSec: Math.floor((Date.now() - startedAt) / 1000),
          feed: market.getStatus(),
          botConfigured: Boolean(botToken),
          port: CONFIG.port,
        });
        return;
      }

      if (pathname === '/api/markets' && req.method === 'GET') {
        await market.refreshTickers();
        sendJson(res, 200, {
          ok: true,
          status: market.getStatus(),
          markets: market.getMarkets(),
        });
        return;
      }

      if (pathname === '/api/klines' && req.method === 'GET') {
        const symbol = url.searchParams.get('symbol') || 'BTCUSDT';
        const interval = url.searchParams.get('interval') || '15m';
        const limit = Math.min(200, Math.max(20, Number(url.searchParams.get('limit') || 90)));
        const candles = await market.getKlines(symbol, interval, limit);
        sendJson(res, 200, {
          ok: true,
          symbol: symbol.toUpperCase(),
          interval,
          source: market.getStatus().source,
          candles,
        });
        return;
      }

      if (pathname === '/api/card/markets.png' && req.method === 'GET') {
        await market.refreshTickers();
        const buf = renderMarketsPng(market.getMarkets(), market.getStatus());
        sendPng(res, buf, 'paperpulse-markets.png');
        return;
      }

      if (pathname.startsWith('/api/')) {
        const caller = resolveCaller(req, botToken);
        if (!caller) {
          sendJson(res, 401, { ok: false, error: 'Invalid Telegram initData signature.' });
          return;
        }

        if (pathname === '/api/card/portfolio.png' && req.method === 'GET') {
          await market.refreshTickers();
          const buf = renderPortfolioPng(trading.getPortfolio(caller), market.getStatus());
          sendPng(res, buf, 'paperpulse-portfolio.png');
          return;
        }

        if (pathname === '/api/card/ranks.png' && req.method === 'GET') {
          await market.refreshTickers();
          const buf = renderRanksPng(trading.getLeaderboard(caller.id, 10));
          sendPng(res, buf, 'paperpulse-ranks.png');
          return;
        }

        if (pathname === '/api/card/pnl.png' && req.method === 'GET') {
          await market.refreshTickers();
          const pf = trading.getPortfolio(caller);
          const lastClosed = (pf.history || []).find((t) => t.pnl !== null && t.pnl !== undefined);
          const buf = lastClosed
            ? renderTradeAlertPng(lastClosed, lastClosed.pnl >= 0 ? 'PROFIT SNAPSHOT' : 'LOSS SNAPSHOT')
            : renderPortfolioPng(pf, market.getStatus());
          sendPng(res, buf, 'paperpulse-pnl.png');
          return;
        }

        if (pathname === '/api/bot/send-card' && req.method === 'POST') {
          if (!bot || !botToken) {
            sendJson(res, 400, { ok: false, error: 'Telegram bot is not configured yet.' });
            return;
          }
          if (!caller.telegramId) {
            sendJson(res, 400, { ok: false, error: 'Open PaperPulse inside Telegram to send cards to your chat.' });
            return;
          }
          const body = await readJsonBody(req);
          const kind = String(body.kind || 'portfolio').toLowerCase();
          if (kind === 'markets') await bot.sendMarketsCard(caller.telegramId);
          else if (kind === 'ranks') await bot.sendRanksCard(caller.telegramId, caller);
          else if (kind === 'pnl') await bot.sendPnlCard(caller.telegramId, caller);
          else await bot.sendPortfolioCard(caller.telegramId, caller);
          sendJson(res, 200, { ok: true, sent: kind });
          return;
        }

        if (pathname === '/api/portfolio' && req.method === 'GET') {
          await market.refreshTickers();
          sendJson(res, 200, {
            ok: true,
            preview: Boolean(caller.isPreview),
            feed: market.getStatus(),
            portfolio: trading.getPortfolio(caller),
          });
          return;
        }

        if (pathname === '/api/leaderboard' && req.method === 'GET') {
          await market.refreshTickers();
          sendJson(res, 200, {
            ok: true,
            ...trading.getLeaderboard(caller.id, 30),
          });
          return;
        }

        if (pathname === '/api/order' && req.method === 'POST') {
          await market.refreshTickers();
          const body = await readJsonBody(req);
          const result = trading.placeOrder(caller, body);
          sendJson(res, 200, { ok: true, ...result });
          return;
        }

        if (pathname === '/api/position/close' && req.method === 'POST') {
          await market.refreshTickers();
          const body = await readJsonBody(req);
          const result = trading.closePosition(caller, body.symbol);
          sendJson(res, 200, { ok: true, ...result });
          return;
        }

        if (pathname === '/api/position/protection' && req.method === 'POST') {
          const body = await readJsonBody(req);
          const result = trading.updateProtection(caller, body.symbol, body);
          sendJson(res, 200, { ok: true, ...result });
          return;
        }

        if (pathname.startsWith('/api/order/') && req.method === 'DELETE') {
          const orderId = decodeURIComponent(pathname.slice('/api/order/'.length));
          const result = trading.cancelOrder(caller, orderId);
          sendJson(res, 200, { ok: true, ...result });
          return;
        }

        if (pathname === '/api/reset' && req.method === 'POST') {
          const portfolio = trading.resetAccount(caller);
          sendJson(res, 200, { ok: true, portfolio });
          return;
        }

        sendJson(res, 404, { ok: false, error: 'API route not found.' });
        return;
      }

      serveStatic(res, pathname);
    } catch (err) {
      if (err instanceof TradeError) {
        sendJson(res, 400, { ok: false, error: err.message, code: err.code });
        return;
      }
      console.error('[HTTP] Request error:', err.message);
      sendJson(res, 500, { ok: false, error: err.message || 'Internal server error.' });
    }
  });

  return server;
}
