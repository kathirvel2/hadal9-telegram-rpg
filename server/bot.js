import { CONFIG } from './config.js';
import {
  renderPortfolioPng,
  renderMarketsPng,
  renderTradeAlertPng,
  renderRanksPng,
} from './card_renderer.js';

function escapeHtml(text) {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmtUsd(n, sign = false) {
  const num = Number(n || 0);
  const abs = Math.abs(num).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (num < 0) return `-$${abs}`;
  if (sign && num > 0) return `+$${abs}`;
  return `$${abs}`;
}

function fmtPrice(n, decimals = 2) {
  const num = Number(n || 0);
  if (num < 0.001) return `$${num.toFixed(Math.max(6, decimals))}`;
  if (num < 1) return `$${num.toFixed(4)}`;
  return `$${num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: Math.min(4, decimals) })}`;
}

export class TelegramBot {
  constructor({ token, miniAppUrl, trading, market }) {
    this.token = token;
    this.miniAppUrl = miniAppUrl;
    this.trading = trading;
    this.market = market;
    this.offset = 0;
    this.stopping = false;
    this.abortController = new AbortController();
  }

  async call(method, payload = {}, signal = undefined) {
    const res = await fetch(`https://api.telegram.org/bot${this.token}/${method}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
      signal,
    });
    return await res.json();
  }

  async sendMessage(chatId, html, replyMarkup = undefined) {
    const body = {
      chat_id: chatId,
      text: html,
      parse_mode: 'HTML',
      disable_web_page_preview: true,
    };
    if (replyMarkup) body.reply_markup = replyMarkup;
    return this.call('sendMessage', body);
  }

  /**
   * Sends a native Telegram Bot API 10.x Rich Message (`sendRichMessage`) with:
   * - Headings (<h2>/<h3>), native bordered <table>, <details> collapsible sections, <hr>, <blockquote>
   * - Optional inline high-res PNG photo bound via tg://photo?id=card + attach://card_file
   * Falls back cleanly to sendPhoto / sendMessage if Telegram rejects the rich payload.
   */
  async sendRich(chatId, richHtml, { pngBuffer = null, filename = 'card.png', fallbackText = '', replyMarkup = undefined } = {}) {
    try {
      if (pngBuffer) {
        const form = new FormData();
        form.append('chat_id', String(chatId));
        form.append(
          'rich_message',
          JSON.stringify({
            html: richHtml,
            media: [
              {
                id: 'card',
                media: {
                  type: 'photo',
                  media: 'attach://card_file',
                },
              },
            ],
          }),
        );
        if (replyMarkup) form.append('reply_markup', JSON.stringify(replyMarkup));
        form.append('card_file', new Blob([pngBuffer], { type: 'image/png' }), filename);

        const res = await fetch(`https://api.telegram.org/bot${this.token}/sendRichMessage`, {
          method: 'POST',
          body: form,
        });
        const json = await res.json();
        if (json.ok) return json;
        console.warn('[BOT] sendRichMessage (with photo) failed, falling back to sendPhoto:', json.description || json.error_code);
      } else {
        const body = {
          chat_id: chatId,
          rich_message: { html: richHtml },
        };
        if (replyMarkup) body.reply_markup = replyMarkup;
        const json = await this.call('sendRichMessage', body);
        if (json.ok) return json;
        console.warn('[BOT] sendRichMessage failed, falling back to sendMessage:', json.description || json.error_code);
      }
    } catch (err) {
      console.warn('[BOT] sendRichMessage error, falling back:', err.message);
    }

    // Fallback to fast native sendPhoto / sendMessage so replies never drop
    if (pngBuffer) {
      try {
        const form = new FormData();
        form.append('chat_id', String(chatId));
        if (fallbackText) {
          form.append('caption', fallbackText);
          form.append('parse_mode', 'HTML');
        }
        if (replyMarkup) form.append('reply_markup', JSON.stringify(replyMarkup));
        form.append('photo', new Blob([pngBuffer], { type: 'image/png' }), filename);
        const res = await fetch(`https://api.telegram.org/bot${this.token}/sendPhoto`, { method: 'POST', body: form });
        const json = await res.json();
        if (json.ok) return json;
      } catch {
        // fall through to sendMessage
      }
    }
    return this.sendMessage(chatId, fallbackText || 'Report ready — open PaperPulse to view.', replyMarkup);
  }

  async notifyUser(telegramId, html, trade = null) {
    if (!this.token || !telegramId) return;
    const kb = this.cardKeyboard('Open Portfolio', 'portfolio', 'refresh_portfolio');
    if (trade) {
      try {
        const reason = String(trade.reason || '').toUpperCase();
        const heading =
          reason === 'TAKE_PROFIT' ? 'Take Profit Hit'
          : reason === 'STOP_LOSS' ? 'Stop Loss Hit'
          : reason.includes('LIMIT') ? 'Limit Order Filled'
          : 'Order Executed';
        const hasPnl = trade.pnl !== null && trade.pnl !== undefined;
        const pnlRow = hasPnl
          ? `<tr><td><b>PnL</b></td><td><b>${trade.pnl >= 0 ? '▲ ' : '▼ '}${fmtUsd(trade.pnl, true)}</b></td></tr>`
          : '';
        const richHtml = [
          `<h2>${escapeHtml(heading)} — ${escapeHtml(trade.base || trade.symbol)}</h2>`,
          `<figure><img src="tg://photo?id=card"></figure>`,
          `<table bordered compact>`,
          `<tr><th>Field</th><th>Value</th></tr>`,
          `<tr><td>Side</td><td><b>${escapeHtml(trade.side)}</b></td></tr>`,
          `<tr><td>Quantity</td><td><code>${escapeHtml(String(trade.qty))}</code></td></tr>`,
          `<tr><td>Fill Price</td><td><code>${fmtPrice(trade.price, 2)}</code></td></tr>`,
          `<tr><td>Order Value</td><td><code>${fmtUsd(trade.notional)}</code></td></tr>`,
          pnlRow,
          `</table>`,
          `<blockquote>${hasPnl && trade.pnl < 0 ? 'Stop loss protected your remaining balance.' : 'Executed automatically with zero real-money risk.'}</blockquote>`,
        ].join('');

        const png = renderTradeAlertPng(trade);
        await this.sendRich(telegramId, richHtml, {
          pngBuffer: png,
          filename: 'paperpulse-alert.png',
          fallbackText: html,
          replyMarkup: kb,
        });
        return;
      } catch (err) {
        console.warn('[BOT] Alert PNG render failed:', err.message);
      }
    }
    await this.sendMessage(telegramId, html, kb).catch(() => {});
  }

  appUrl(tab = '') {
    if (!this.miniAppUrl || !this.miniAppUrl.startsWith('https://')) return '';
    return tab ? `${this.miniAppUrl}/?tab=${encodeURIComponent(tab)}` : this.miniAppUrl;
  }

  cardKeyboard(label = 'Open PaperPulse', tab = '', refreshAction = '') {
    const rows = [];
    const url = this.appUrl(tab);
    if (url) rows.push([{ text: label, web_app: { url } }]);
    const secondRow = [];
    if (refreshAction) secondRow.push({ text: 'Refresh', callback_data: refreshAction });
    const guideUrl = this.appUrl('guide');
    if (guideUrl && tab !== 'guide') secondRow.push({ text: 'Guide', web_app: { url: guideUrl } });
    if (secondRow.length > 0) rows.push(secondRow);
    return rows.length ? { inline_keyboard: rows } : undefined;
  }

  identityFrom(from) {
    return {
      id: String(from.id),
      telegramId: Number(from.id),
      name: [from.first_name, from.last_name].filter(Boolean).join(' ').trim() || from.username || `Trader ${from.id}`,
      username: from.username || '',
      isTelegram: true,
    };
  }

  async sendPortfolioCard(chatId, identity, header = 'Portfolio Report') {
    await this.market.refreshTickers();
    const p = this.trading.getPortfolio(identity);
    const arrow = p.totalPnl >= 0 ? '▲' : '▼';
    const sign = p.totalPnl >= 0 ? '+' : '';

    let positionsHtml = `<p><i>No open positions yet — open the Mini App to trade 39 live assets.</i></p>`;
    if (p.positions.length > 0) {
      const pRows = p.positions
        .slice(0, 8)
        .map((pos) => {
          const ps = pos.pnlPct >= 0 ? '+' : '';
          return `<tr><td><b>${escapeHtml(pos.base)}</b></td><td>${pos.qty}</td><td>${fmtUsd(pos.marketValue)}</td><td>${ps}${pos.pnlPct.toFixed(2)}%</td></tr>`;
        })
        .join('');
      positionsHtml = [
        `<details><summary>Open Positions (${p.positions.length})</summary>`,
        `<table bordered compact>`,
        `<tr><th>Asset</th><th>Qty</th><th>Value</th><th>PnL</th></tr>`,
        pRows,
        `</table>`,
        `</details>`,
      ].join('');
    }

    const richHtml = [
      `<h2>${escapeHtml(header)} — ${escapeHtml(p.user.name)}</h2>`,
      `<figure><img src="tg://photo?id=card"></figure>`,
      `<table bordered compact>`,
      `<tr><th>Metric</th><th>Value</th></tr>`,
      `<tr><td>Total Equity</td><td><b>${fmtUsd(p.totalEquity)}</b></td></tr>`,
      `<tr><td>Total Return</td><td><b>${arrow} ${fmtUsd(p.totalPnl, true)} (${sign}${p.totalPnlPct.toFixed(2)}%)</b></td></tr>`,
      `<tr><td>Available Cash</td><td>${fmtUsd(p.cash)}</td></tr>`,
      `<tr><td>Holdings</td><td>${fmtUsd(p.holdingsValue)}</td></tr>`,
      `<tr><td>Realized PnL</td><td>${fmtUsd(p.realizedPnl, true)}</td></tr>`,
      `<tr><td>Win Rate</td><td>${p.winRate.toFixed(1)}% (${p.wins}W / ${p.losses}L)</td></tr>`,
      `</table>`,
      positionsHtml,
    ].join('');

    const fallback = `<b>${escapeHtml(header)}</b> · ${escapeHtml(p.user.name)}\nEquity: <b>${fmtUsd(p.totalEquity)}</b> (${sign}${p.totalPnlPct.toFixed(2)}%)\nCash: ${fmtUsd(p.cash)} · Win Rate: ${p.winRate.toFixed(1)}%`;
    const png = renderPortfolioPng(p, this.market.getStatus());

    return this.sendRich(chatId, richHtml, {
      pngBuffer: png,
      filename: 'paperpulse-portfolio.png',
      fallbackText: fallback,
      replyMarkup: this.cardKeyboard('Open Portfolio', 'portfolio', 'refresh_portfolio'),
    });
  }

  async sendMarketsCard(chatId) {
    await this.market.refreshTickers();
    const all = this.market.getMarkets();
    const preview = ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'NVDA', 'RELIANCE.NS', 'XAUUSD']
      .map((sym) => all.find((m) => m.symbol === sym))
      .filter(Boolean);

    const rowsHtml = preview
      .map((m) => {
        const up = m.change24hPct >= 0;
        return `<tr><td><b>${escapeHtml(m.base)}</b></td><td>${escapeHtml(m.badge || m.assetClass)}</td><td><code>${fmtPrice(m.price, m.decimals)}</code></td><td>${up ? '▲ +' : '▼ '}${m.change24hPct.toFixed(2)}%</td></tr>`;
      })
      .join('');

    const status = this.market.getStatus();
    const richHtml = [
      `<h2>Live Multi-Asset Markets (${all.length})</h2>`,
      `<figure><img src="tg://photo?id=card"></figure>`,
      `<table bordered compact>`,
      `<tr><th>Asset</th><th>Market</th><th>Price</th><th>24h</th></tr>`,
      rowsHtml,
      `</table>`,
      `<blockquote>Feeds: <b>${escapeHtml(status.source)}</b> (Crypto) · <b>${escapeHtml(status.tradFiSource)}</b> (Stocks/India/FX) · USD/INR ₹${status.usdInr.toFixed(2)}</blockquote>`,
    ].join('');

    const fallback = `<b>Live Markets</b> (${all.length} assets)\n` + preview.map((m) => `• <b>${escapeHtml(m.base)}</b> ${fmtPrice(m.price, m.decimals)} (${m.change24hPct >= 0 ? '+' : ''}${m.change24hPct.toFixed(2)}%)`).join('\n');
    const png = renderMarketsPng(all, status);

    return this.sendRich(chatId, richHtml, {
      pngBuffer: png,
      filename: 'paperpulse-markets.png',
      fallbackText: fallback,
      replyMarkup: this.cardKeyboard('Trade Now', 'markets', 'refresh_markets'),
    });
  }

  async sendRanksCard(chatId, identity) {
    await this.market.refreshTickers();
    const board = this.trading.getLeaderboard(identity.id, 10);

    let tableHtml = `<p><i>No traders ranked yet. Open PaperPulse to claim #1!</i></p>`;
    if (board.leaders.length > 0) {
      const rHtml = board.leaders
        .slice(0, 10)
        .map((r) => {
          const up = r.totalPnlPct >= 0;
          return `<tr><td><b>#${r.rank}</b></td><td>${escapeHtml(r.name)}</td><td>${fmtUsd(r.totalEquity)}</td><td>${up ? '+' : ''}${r.totalPnlPct.toFixed(2)}%</td><td>${r.winRate.toFixed(0)}%</td></tr>`;
        })
        .join('');
      tableHtml = [
        `<table bordered compact>`,
        `<tr><th>#</th><th>Trader</th><th>Equity</th><th>ROI</th><th>Win</th></tr>`,
        rHtml,
        `</table>`,
      ].join('');
    }

    const richHtml = [
      `<h2>Global Leaderboard</h2>`,
      `<figure><img src="tg://photo?id=card"></figure>`,
      tableHtml,
      `<p><i>Total traders: ${board.totalTraders} · Ranked live by portfolio equity.</i></p>`,
    ].join('');

    const fallback = `<b>PaperPulse Leaderboard</b>\n` + board.leaders.slice(0, 6).map((r) => `${r.rank}. <b>${escapeHtml(r.name)}</b> — ${fmtUsd(r.totalEquity)} (${r.totalPnlPct >= 0 ? '+' : ''}${r.totalPnlPct.toFixed(2)}%)`).join('\n');
    const png = renderRanksPng(board);

    return this.sendRich(chatId, richHtml, {
      pngBuffer: png,
      filename: 'paperpulse-ranks.png',
      fallbackText: fallback,
      replyMarkup: this.cardKeyboard('View Full Ranks', 'ranks', 'refresh_ranks'),
    });
  }

  async sendPnlCard(chatId, identity) {
    await this.market.refreshTickers();
    const p = this.trading.getPortfolio(identity);
    const lastClosed = (p.history || []).find((t) => t.pnl !== null && t.pnl !== undefined);
    if (lastClosed) {
      const arrow = lastClosed.pnl >= 0 ? '▲' : '▼';
      const richHtml = [
        `<h2>Latest Closed Trade — ${escapeHtml(lastClosed.base)}</h2>`,
        `<figure><img src="tg://photo?id=card"></figure>`,
        `<table bordered compact>`,
        `<tr><th>Metric</th><th>Value</th></tr>`,
        `<tr><td>Trade PnL</td><td><b>${arrow} ${fmtUsd(lastClosed.pnl, true)}</b></td></tr>`,
        `<tr><td>Exit Price</td><td><code>${fmtPrice(lastClosed.price, 2)}</code></td></tr>`,
        `<tr><td>Realized Total</td><td>${fmtUsd(p.realizedPnl, true)}</td></tr>`,
        `<tr><td>Win Rate</td><td>${p.winRate.toFixed(1)}% (${p.wins}W / ${p.losses}L)</td></tr>`,
        `</table>`,
      ].join('');
      const png = renderTradeAlertPng(lastClosed, lastClosed.pnl >= 0 ? 'PROFIT SNAPSHOT' : 'LOSS SNAPSHOT');
      const fallback = `<b>Latest Closed Trade</b> · <b>${escapeHtml(lastClosed.base)}</b>\nPnL: <b>${fmtUsd(lastClosed.pnl, true)}</b> · Realized: ${fmtUsd(p.realizedPnl, true)}`;
      return this.sendRich(chatId, richHtml, {
        pngBuffer: png,
        filename: 'paperpulse-pnl.png',
        fallbackText: fallback,
        replyMarkup: this.cardKeyboard('Open History', 'portfolio', 'refresh_pnl'),
      });
    }
    return this.sendPortfolioCard(chatId, identity, 'Live PnL Snapshot');
  }

  async handleUpdate(update) {
    if (update.callback_query) {
      const cb = update.callback_query;
      const chatId = cb.message?.chat?.id;
      const action = cb.data || '';
      const identity = this.identityFrom(cb.from);
      await this.call('answerCallbackQuery', { callback_query_id: cb.id, text: 'Updating…' }).catch(() => {});
      if (!chatId) return;
      if (action === 'refresh_portfolio') await this.sendPortfolioCard(chatId, identity);
      else if (action === 'refresh_markets') await this.sendMarketsCard(chatId);
      else if (action === 'refresh_ranks') await this.sendRanksCard(chatId, identity);
      else if (action === 'refresh_pnl') await this.sendPnlCard(chatId, identity);
      return;
    }

    const msg = update.message;
    if (!msg || !msg.text || !msg.from) return;

    const chatId = msg.chat.id;
    const rawText = msg.text.trim();
    const cmd = rawText.split(/\s+/)[0].split('@')[0].toLowerCase();
    const identity = this.identityFrom(msg.from);

    if (cmd === '/start' || cmd === '/trade' || cmd === '/app') {
      await this.market.refreshTickers();
      const p = this.trading.getPortfolio(identity);
      const sign = p.totalPnl >= 0 ? '+' : '';
      const richHtml = [
        `<h2>PaperPulse — Multi-Asset Paper Trading</h2>`,
        `<figure><img src="tg://photo?id=card"></figure>`,
        `<p>Practice trading <b>39 live assets</b> across Crypto, US Stocks, India (NSE), Metals &amp; FX with <b>$10,000</b> virtual cash.</p>`,
        `<table bordered compact>`,
        `<tr><th>Account</th><th>Status</th></tr>`,
        `<tr><td>Total Equity</td><td><b>${fmtUsd(p.totalEquity)} (${sign}${p.totalPnlPct.toFixed(2)}%)</b></td></tr>`,
        `<tr><td>Available Cash</td><td>${fmtUsd(p.cash)}</td></tr>`,
        `<tr><td>Markets</td><td>39 live instruments</td></tr>`,
        `</table>`,
        `<details><summary>Bot Commands</summary>`,
        `<ul>`,
        `<li><code>/portfolio</code> — Equity card &amp; holdings table</li>`,
        `<li><code>/pnl</code> — Latest trade profit/loss report</li>`,
        `<li><code>/markets</code> — Multi-asset live tickers</li>`,
        `<li><code>/ranks</code> — Global trader leaderboard</li>`,
        `<li><code>/guide</code> — Beginner trading guide</li>`,
        `<li><code>/reset</code> — Reset balance to $10,000</li>`,
        `</ul>`,
        `</details>`,
      ].join('');
      const fallback = `<b>PaperPulse</b> · Equity: <b>${fmtUsd(p.totalEquity)}</b> (${sign}${p.totalPnlPct.toFixed(2)}%)\nCommands: /portfolio · /pnl · /markets · /ranks · /guide`;
      const png = renderPortfolioPng(p, this.market.getStatus());
      await this.sendRich(chatId, richHtml, {
        pngBuffer: png,
        filename: 'paperpulse-welcome.png',
        fallbackText: fallback,
        replyMarkup: this.cardKeyboard('Open Trading Terminal', '', 'refresh_portfolio'),
      });
      return;
    }

    if (cmd === '/markets') return this.sendMarketsCard(chatId);
    if (cmd === '/portfolio') return this.sendPortfolioCard(chatId, identity);
    if (cmd === '/pnl') return this.sendPnlCard(chatId, identity);
    if (cmd === '/ranks' || cmd === '/leaderboard') return this.sendRanksCard(chatId, identity);

    if (cmd === '/guide' || cmd === '/help') {
      const richHtml = [
        `<h2>PaperPulse Beginner Guide</h2>`,
        `<p>Everything you need to start paper trading in under a minute — zero real money at risk.</p>`,
        `<hr>`,
        `<h3>How It Works</h3>`,
        `<ol>`,
        `<li>Start with <b>$10,000</b> virtual cash (reset anytime).</li>`,
        `<li>Pick from <b>Crypto (24/7)</b>, <b>US Stocks</b>, <b>India NSE</b>, or <b>Metals &amp; FX</b>.</li>`,
        `<li>Choose <b>Market</b> (instant fill) or <b>Limit</b> (auto-fill at your target price).</li>`,
        `<li>Add <b>Take Profit</b> &amp; <b>Stop Loss</b> to get crisp instant alerts when hit.</li>`,
        `</ol>`,
        `<table bordered compact>`,
        `<tr><th>Command</th><th>What It Shows</th></tr>`,
        `<tr><td><code>/portfolio</code></td><td>HD PNG card + equity &amp; positions table</td></tr>`,
        `<tr><td><code>/pnl</code></td><td>Latest closed trade PnL report</td></tr>`,
        `<tr><td><code>/markets</code></td><td>Multi-asset prices &amp; sparklines</td></tr>`,
        `<tr><td><code>/ranks</code></td><td>Global trader leaderboard</td></tr>`,
        `<tr><td><code>/reset</code></td><td>Restore virtual cash to $10,000</td></tr>`,
        `</table>`,
      ].join('');
      const fallback = `<b>PaperPulse Quick Guide</b>\nOpen the full visual guide in the Mini App.`;
      await this.sendRich(chatId, richHtml, {
        fallbackText: fallback,
        replyMarkup: this.cardKeyboard('Open Full Visual Guide', 'guide'),
      });
      return;
    }

    if (cmd === '/reset') {
      const p = this.trading.resetAccount(identity);
      const richHtml = [
        `<h2>Account Reset Complete</h2>`,
        `<figure><img src="tg://photo?id=card"></figure>`,
        `<blockquote>Your virtual balance has been restored to <b>${fmtUsd(p.startingBalance)}</b>. Fresh start!</blockquote>`,
      ].join('');
      const png = renderPortfolioPng(p, this.market.getStatus());
      await this.sendRich(chatId, richHtml, {
        pngBuffer: png,
        filename: 'paperpulse-reset.png',
        fallbackText: `Account reset to <b>${fmtUsd(p.startingBalance)}</b> virtual cash.`,
        replyMarkup: this.cardKeyboard('Start Trading', 'markets'),
      });
      return;
    }
  }

  async start() {
    if (!this.token) {
      console.warn('[BOT] TELEGRAM_BOT_TOKEN is not set — skipping Telegram polling. Web app is still running!');
      return;
    }

    try {
      const me = await this.call('getMe');
      if (!me.ok) {
        console.error(`[BOT] Invalid TELEGRAM_BOT_TOKEN: ${me.description || 'Unknown error'}`);
        return;
      }
      console.log(`[BOT] Connected as @${me.result.username}`);

      await this.call('deleteWebhook', { drop_pending_updates: false }).catch(() => {});

      await this.call('setMyCommands', {
        commands: [
          { command: 'start', description: 'Open PaperPulse & rich welcome card' },
          { command: 'portfolio', description: 'Rich portfolio report & HD PNG card' },
          { command: 'pnl', description: 'Latest profit/loss report & card' },
          { command: 'markets', description: 'Live multi-asset markets table & card' },
          { command: 'ranks', description: 'Global leaderboard table & card' },
          { command: 'guide', description: 'Beginner guide to paper trading' },
          { command: 'reset', description: 'Reset virtual balance to $10,000' },
        ],
      }).catch(() => {});

      if (this.miniAppUrl.startsWith('https://')) {
        await this.call('setChatMenuButton', {
          menu_button: {
            type: 'web_app',
            text: 'Trade',
            web_app: { url: this.miniAppUrl },
          },
        }).catch(() => {});
      }
    } catch (err) {
      console.error('[BOT] Failed during startup:', err.message);
      return;
    }

    this.pollLoop();
  }

  async pollLoop() {
    while (!this.stopping) {
      try {
        const res = await this.call(
          'getUpdates',
          { offset: this.offset, timeout: 25, allowed_updates: ['message', 'callback_query'] },
          this.abortController.signal,
        );
        if (res.ok && Array.isArray(res.result)) {
          for (const upd of res.result) {
            this.offset = Math.max(this.offset, upd.update_id + 1);
            await this.handleUpdate(upd).catch((err) => {
              console.error('[BOT] Error handling update:', err.message);
            });
          }
        } else if (!res.ok) {
          console.warn('[BOT] getUpdates warning:', res.description || res.error_code);
          await new Promise((r) => setTimeout(r, 3000));
        }
      } catch {
        if (this.stopping) break;
        await new Promise((r) => setTimeout(r, 2500));
      }
    }
  }

  stop() {
    this.stopping = true;
    this.abortController.abort();
  }
}

export function createDefaultBot(trading, market) {
  return new TelegramBot({
    token: CONFIG.botToken,
    miniAppUrl: CONFIG.miniAppUrl,
    trading,
    market,
  });
}
