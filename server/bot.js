import { CONFIG } from './config.js';
import {
  renderPortfolioGif,
  renderMarketsGif,
  renderTradeAlertGif,
  renderRanksGif,
} from './gif_renderer.js';

function escapeHtml(text) {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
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

function padRight(str, len) {
  const s = String(str);
  return s.length >= len ? s.slice(0, len) : s + ' '.repeat(len - s.length);
}

function padLeft(str, len) {
  const s = String(str);
  return s.length >= len ? s.slice(0, len) : ' '.repeat(len - s.length) + s;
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

  async sendAnimationCard(chatId, gifBuffer, filename, captionHtml, replyMarkup = undefined) {
    try {
      const form = new FormData();
      form.append('chat_id', String(chatId));
      form.append('caption', captionHtml);
      form.append('parse_mode', 'HTML');
      if (replyMarkup) {
        form.append('reply_markup', JSON.stringify(replyMarkup));
      }
      const blob = new Blob([gifBuffer], { type: 'image/gif' });
      form.append('animation', blob, filename);

      const res = await fetch(`https://api.telegram.org/bot${this.token}/sendAnimation`, {
        method: 'POST',
        body: form,
      });
      const json = await res.json();
      if (json.ok) return json;
      console.warn('[BOT] sendAnimation failed, falling back to rich HTML:', json.description || json.error_code);
    } catch (err) {
      console.warn('[BOT] sendAnimation error, falling back to rich HTML:', err.message);
    }
    return this.sendMessage(chatId, captionHtml, replyMarkup);
  }

  async notifyUser(telegramId, html, trade = null) {
    if (!this.token || !telegramId) return;
    const kb = this.cardKeyboard('Open Portfolio', 'portfolio', 'refresh_portfolio');
    if (trade) {
      try {
        const isWin = trade.pnl === null || trade.pnl === undefined ? trade.side === 'BUY' : trade.pnl >= 0;
        const reason = String(trade.reason || '').toUpperCase();
        const heading =
          reason === 'TAKE_PROFIT' ? 'TAKE PROFIT HIT'
          : reason === 'STOP_LOSS' ? 'STOP LOSS HIT'
          : reason.includes('LIMIT') ? 'LIMIT ORDER FILLED'
          : 'TRADE EXECUTED';
        const pnlRow =
          trade.pnl !== null && trade.pnl !== undefined
            ? `\nPnL       ${trade.pnl >= 0 ? '▲' : '▼'} ${fmtUsd(trade.pnl, true)}`
            : '';
        const richCaption = [
          `<b>${heading}</b> · <b>${escapeHtml(trade.base || trade.symbol)}</b>`,
          `<blockquote><pre>${escapeHtml(`Side      ${trade.side}\nQty       ${trade.qty}\nPrice     ${fmtPrice(trade.price, 2)}\nTotal     ${fmtUsd(trade.notional)}${pnlRow}`)}</pre></blockquote>`,
          isWin ? `<i>Auto-executed cleanly. Zero real-money risk.</i>` : `<i>Risk cap protected your remaining balance.</i>`,
        ].join('\n');
        const gif = renderTradeAlertGif(trade);
        await this.sendAnimationCard(telegramId, gif, 'paperpulse-alert.gif', richCaption, kb);
        return;
      } catch (err) {
        console.warn('[BOT] Alert GIF render failed:', err.message);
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

    const summaryBlock = [
      `Equity    ${padLeft(fmtUsd(p.totalEquity), 12)}`,
      `Return    ${padLeft(`${sign}${p.totalPnlPct.toFixed(2)}%`, 12)}`,
      `Cash      ${padLeft(fmtUsd(p.cash), 12)}`,
      `Holdings  ${padLeft(fmtUsd(p.holdingsValue), 12)}`,
      `Realized  ${padLeft(fmtUsd(p.realizedPnl, true), 12)}`,
      `Win Rate  ${padLeft(`${p.winRate.toFixed(1)}% (${p.wins}W/${p.losses}L)`, 12)}`,
    ].join('\n');

    const parts = [
      `<b>${escapeHtml(header)}</b> · <b>${escapeHtml(p.user.name)}</b>`,
      `<blockquote><b>${arrow} ${fmtUsd(p.totalPnl, true)}</b> (${sign}${p.totalPnlPct.toFixed(2)}%)\n<pre>${escapeHtml(summaryBlock)}</pre></blockquote>`,
    ];

    if (p.positions.length > 0) {
      const lines = p.positions.slice(0, 6).map((pos) => {
        const ps = pos.pnlPct >= 0 ? '+' : '';
        return `${padRight(pos.base, 8)} ${padLeft(fmtUsd(pos.marketValue), 9)} ${padLeft(`${ps}${pos.pnlPct.toFixed(1)}%`, 7)}`;
      });
      parts.push(
        `<blockquote expandable><b>Open Positions (${p.positions.length})</b>\n<pre>${escapeHtml(lines.join('\n'))}</pre></blockquote>`,
      );
    } else {
      parts.push(`<i>No open positions yet — tap Open Portfolio to pick from 39 assets.</i>`);
    }

    const gif = renderPortfolioGif(p, this.market.getStatus());
    return this.sendAnimationCard(
      chatId,
      gif,
      'paperpulse-portfolio.gif',
      parts.join('\n'),
      this.cardKeyboard('Open Portfolio', 'portfolio', 'refresh_portfolio'),
    );
  }

  async sendMarketsCard(chatId) {
    await this.market.refreshTickers();
    const all = this.market.getMarkets();
    const preview = ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'NVDA', 'RELIANCE.NS', 'XAUUSD']
      .map((sym) => all.find((m) => m.symbol === sym))
      .filter(Boolean);

    const rows = preview.map((m) => {
      const s = m.change24hPct >= 0 ? '+' : '';
      return `${padRight(m.base, 9)} ${padLeft(fmtPrice(m.price, m.decimals), 10)} ${padLeft(`${s}${m.change24hPct.toFixed(2)}%`, 7)}`;
    });

    const status = this.market.getStatus();
    const caption = [
      `<b>Multi-Asset Live Markets</b> · <code>${all.length} ASSETS</code>`,
      `<blockquote><pre>${escapeHtml(rows.join('\n'))}</pre></blockquote>`,
      `<i>Feeds: ${escapeHtml(status.source)} · ${escapeHtml(status.tradFiSource)} · USD/INR ₹${status.usdInr.toFixed(2)}</i>`,
    ].join('\n');

    const gif = renderMarketsGif(all, status);
    return this.sendAnimationCard(
      chatId,
      gif,
      'paperpulse-markets.gif',
      caption,
      this.cardKeyboard('Trade Now', 'markets', 'refresh_markets'),
    );
  }

  async sendRanksCard(chatId, identity) {
    await this.market.refreshTickers();
    const board = this.trading.getLeaderboard(identity.id, 10);
    const lines = board.leaders.length
      ? board.leaders.slice(0, 8).map((r) => {
          const s = r.totalPnlPct >= 0 ? '+' : '';
          return `#${padRight(String(r.rank), 2)} ${padRight(r.name, 11)} ${padLeft(fmtUsd(r.totalEquity), 10)} ${padLeft(`${s}${r.totalPnlPct.toFixed(1)}%`, 7)}`;
        })
      : ['No traders ranked yet.'];

    const caption = [
      `<b>PaperPulse Global Leaderboard</b>`,
      `<blockquote><pre>${escapeHtml(lines.join('\n'))}</pre></blockquote>`,
      `<i>Total Traders: ${board.totalTraders} · Ranked live by total equity</i>`,
    ].join('\n');

    const gif = renderRanksGif(board);
    return this.sendAnimationCard(
      chatId,
      gif,
      'paperpulse-ranks.gif',
      caption,
      this.cardKeyboard('View Full Ranks', 'ranks', 'refresh_ranks'),
    );
  }

  async sendPnlCard(chatId, identity) {
    await this.market.refreshTickers();
    const p = this.trading.getPortfolio(identity);
    const lastClosed = (p.history || []).find((t) => t.pnl !== null && t.pnl !== undefined);
    if (lastClosed) {
      const arrow = lastClosed.pnl >= 0 ? '▲' : '▼';
      const detail = [
        `Asset     ${padLeft(lastClosed.base, 12)}`,
        `PnL       ${padLeft(fmtUsd(lastClosed.pnl, true), 12)}`,
        `Exit      ${padLeft(fmtPrice(lastClosed.price, 2), 12)}`,
        `Realized  ${padLeft(fmtUsd(p.realizedPnl, true), 12)}`,
        `Win Rate  ${padLeft(`${p.winRate.toFixed(1)}%`, 12)}`,
      ].join('\n');
      const caption = [
        `<b>Latest Closed Trade</b> · <b>${escapeHtml(p.user.name)}</b>`,
        `<blockquote><b>${arrow} ${fmtUsd(lastClosed.pnl, true)}</b>\n<pre>${escapeHtml(detail)}</pre></blockquote>`,
      ].join('\n');
      const gif = renderTradeAlertGif(lastClosed, lastClosed.pnl >= 0 ? 'PROFIT SNAPSHOT' : 'LOSS SNAPSHOT');
      return this.sendAnimationCard(
        chatId,
        gif,
        'paperpulse-pnl.gif',
        caption,
        this.cardKeyboard('Open Trade History', 'portfolio', 'refresh_pnl'),
      );
    }
    return this.sendPortfolioCard(chatId, identity, 'Live PnL Snapshot');
  }

  async handleUpdate(update) {
    if (update.callback_query) {
      const cb = update.callback_query;
      const chatId = cb.message?.chat?.id;
      const action = cb.data || '';
      const identity = this.identityFrom(cb.from);
      await this.call('answerCallbackQuery', { callback_query_id: cb.id, text: 'Rendering HD card…' }).catch(() => {});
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
      const caption = [
        `<b>PaperPulse</b> · Multi-Asset Paper Trading`,
        `<blockquote>Trade <b>39 live assets</b> — Crypto, US Stocks, India (NSE), Gold, Oil &amp; FX — with <b>$10,000</b> virtual cash.</blockquote>`,
        `<pre>${escapeHtml(`Equity    ${fmtUsd(p.totalEquity)} (${sign}${p.totalPnlPct.toFixed(2)}%)\nCash      ${fmtUsd(p.cash)}\nCommands  /portfolio /pnl /markets /ranks`)}</pre>`,
      ].join('\n');
      const gif = renderPortfolioGif(p, this.market.getStatus());
      await this.sendAnimationCard(
        chatId,
        gif,
        'paperpulse-welcome.gif',
        caption,
        this.cardKeyboard('Open Trading Terminal', '', 'refresh_portfolio'),
      );
      return;
    }

    if (cmd === '/markets') return this.sendMarketsCard(chatId);
    if (cmd === '/portfolio') return this.sendPortfolioCard(chatId, identity);
    if (cmd === '/pnl') return this.sendPnlCard(chatId, identity);
    if (cmd === '/ranks' || cmd === '/leaderboard') return this.sendRanksCard(chatId, identity);

    if (cmd === '/guide' || cmd === '/help') {
      const text = [
        `<b>PaperPulse Quick Guide</b>`,
        `<blockquote><b>1.</b> Start with <b>$10,000</b> virtual cash — zero real risk.\n<b>2.</b> Trade <b>Crypto (24/7)</b>, <b>US Stocks</b>, <b>India NSE</b> &amp; <b>Metals/FX</b>.\n<b>3.</b> Use <b>Market</b> (instant) or <b>Limit</b> (target price) orders.\n<b>4.</b> Set <b>TP / SL</b> to receive HD animated alerts when triggered.</blockquote>`,
        `<blockquote expandable><b>Chat Commands</b>\n<code>/portfolio</code>  HD animated equity &amp; curve card\n<code>/pnl</code>        Profit/Loss snapshot card\n<code>/markets</code>    Multi-asset live tickers GIF\n<code>/ranks</code>      Animated leaderboard bars\n<code>/guide</code>      Open visual beginner guide\n<code>/reset</code>      Reset virtual cash to $10,000</blockquote>`,
      ].join('\n');
      await this.sendMessage(chatId, text, this.cardKeyboard('Open Full Visual Guide', 'guide'));
      return;
    }

    if (cmd === '/reset') {
      const p = this.trading.resetAccount(identity);
      const gif = renderPortfolioGif(p, this.market.getStatus());
      await this.sendAnimationCard(
        chatId,
        gif,
        'paperpulse-reset.gif',
        `<b>Account Reset</b>\n<blockquote>Restored to <b>${fmtUsd(p.startingBalance)}</b> virtual cash. Fresh start!</blockquote>`,
        this.cardKeyboard('Start Trading', 'markets'),
      );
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
          { command: 'start', description: 'Open PaperPulse & HD welcome card' },
          { command: 'portfolio', description: 'HD animated portfolio & equity curve card' },
          { command: 'pnl', description: 'HD animated profit/loss snapshot card' },
          { command: 'markets', description: 'HD animated multi-asset markets card' },
          { command: 'ranks', description: 'HD animated leaderboard card' },
          { command: 'guide', description: 'Easy beginner guide to paper trading' },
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
