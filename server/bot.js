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
   * Sends an animated GIF89a card via Telegram Bot API sendAnimation using native FormData.
   * Falls back to plain HTML sendMessage if animation upload fails.
   */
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
      console.warn('[BOT] sendAnimation failed, falling back to text:', json.description || json.error_code);
    } catch (err) {
      console.warn('[BOT] sendAnimation error, falling back to text:', err.message);
    }
    return this.sendMessage(chatId, captionHtml, replyMarkup);
  }

  async notifyUser(telegramId, html, trade = null) {
    if (!this.token || !telegramId) return;
    const kb = this.cardKeyboard('View Portfolio', 'portfolio', 'refresh_portfolio');
    if (trade) {
      try {
        const gif = renderTradeAlertGif(trade);
        await this.sendAnimationCard(telegramId, gif, 'paperpulse-alert.gif', html, kb);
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
    if (refreshAction) secondRow.push({ text: '🔄 Refresh Card', callback_data: refreshAction });
    const guideUrl = this.appUrl('guide');
    if (guideUrl && tab !== 'guide') secondRow.push({ text: '📘 Guide', web_app: { url: guideUrl } });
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

  async sendPortfolioCard(chatId, identity, header = 'Portfolio Snapshot') {
    await this.market.refreshTickers();
    const p = this.trading.getPortfolio(identity);
    const sign = p.totalPnl >= 0 ? '+' : '';
    const posLines = p.positions.length
      ? p.positions.slice(0, 5).map((pos) => {
          const ps = pos.pnl >= 0 ? '+' : '';
          return `• <b>${escapeHtml(pos.base)}</b>: ${pos.qty} (${fmtUsd(pos.marketValue)} · ${ps}${pos.pnlPct.toFixed(2)}%)`;
        })
      : ['• No open positions yet.'];
    const caption = [
      `<b>${escapeHtml(header)}</b> · ${escapeHtml(p.user.name)}`,
      `Equity: <b>${fmtUsd(p.totalEquity)}</b> (${sign}${p.totalPnlPct.toFixed(2)}%)`,
      `Cash: ${fmtUsd(p.cash)} · Win Rate: ${p.winRate.toFixed(1)}% (${p.wins}W/${p.losses}L)`,
      ``,
      ...posLines,
    ].join('\n');

    const gif = renderPortfolioGif(p, this.market.getStatus());
    return this.sendAnimationCard(
      chatId,
      gif,
      'paperpulse-portfolio.gif',
      caption,
      this.cardKeyboard('Open Portfolio', 'portfolio', 'refresh_portfolio'),
    );
  }

  async sendMarketsCard(chatId) {
    await this.market.refreshTickers();
    const all = this.market.getMarkets();
    const preview = ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'NVDA', 'RELIANCE.NS', 'XAUUSD']
      .map((sym) => all.find((m) => m.symbol === sym))
      .filter(Boolean);
    const lines = preview.map((m) => {
      const s = m.change24hPct >= 0 ? '+' : '';
      return `• <b>${escapeHtml(m.base)}</b> ${fmtPrice(m.price, m.decimals)} (${s}${m.change24hPct.toFixed(2)}%)`;
    });
    const status = this.market.getStatus();
    const caption = [
      `<b>Live Multi-Asset Markets</b> (${all.length} total)`,
      `Feeds: ${escapeHtml(status.source)} · ${escapeHtml(status.tradFiSource)}`,
      ``,
      ...lines,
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
      ? board.leaders.slice(0, 6).map((r) => {
          const s = r.totalPnlPct >= 0 ? '+' : '';
          return `${r.rank}. <b>${escapeHtml(r.name)}</b> — ${fmtUsd(r.totalEquity)} (${s}${r.totalPnlPct.toFixed(2)}%)`;
        })
      : ['No traders yet. Open the app to claim #1!'];
    const caption = [`<b>PaperPulse Leaderboard</b>`, ``, ...lines].join('\n');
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
      const sign = lastClosed.pnl >= 0 ? '+' : '';
      const caption = [
        `<b>Latest Closed Trade</b> · ${escapeHtml(p.user.name)}`,
        `<b>${escapeHtml(lastClosed.base)}</b> · PnL: <b>${sign}${fmtUsd(lastClosed.pnl)}</b>`,
        `Realized Total: ${fmtUsd(p.realizedPnl, true)} · Win Rate: ${p.winRate.toFixed(1)}%`,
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
      await this.call('answerCallbackQuery', { callback_query_id: cb.id, text: 'Generating fresh card…' }).catch(() => {});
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
        ``,
        `Trade <b>39 live assets</b> — Crypto, US Stocks, India (NSE), Gold, Oil &amp; FX — with virtual cash.`,
        `Equity: <b>${fmtUsd(p.totalEquity)}</b> (${sign}${p.totalPnlPct.toFixed(2)}%)`,
        ``,
        `Cards: /portfolio · /pnl · /markets · /ranks · /guide`,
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

    if (cmd === '/markets') {
      await this.sendMarketsCard(chatId);
      return;
    }

    if (cmd === '/portfolio') {
      await this.sendPortfolioCard(chatId, identity);
      return;
    }

    if (cmd === '/pnl') {
      await this.sendPnlCard(chatId, identity);
      return;
    }

    if (cmd === '/ranks' || cmd === '/leaderboard') {
      await this.sendRanksCard(chatId, identity);
      return;
    }

    if (cmd === '/guide' || cmd === '/help') {
      const text = [
        `<b>PaperPulse Quick Guide</b>`,
        ``,
        `1. Start with <b>$10,000</b> virtual cash — zero real money at risk.`,
        `2. Pick any asset across <b>Crypto (24/7)</b>, <b>US Stocks</b>, <b>India NSE</b>, or <b>Metals &amp; FX</b>.`,
        `3. Use <b>Market</b> for instant execution or <b>Limit</b> to buy/sell at your target price.`,
        `4. Add <b>Take Profit (TP)</b> &amp; <b>Stop Loss (SL)</b> — I'll send you an animated GIF alert when hit!`,
        ``,
        `<b>Animated Chat Cards:</b>`,
        `/portfolio · /pnl · /markets · /ranks · /reset`,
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
        `Account reset to <b>${fmtUsd(p.startingBalance)}</b> virtual cash. Fresh start!`,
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
          { command: 'start', description: 'Open PaperPulse & live welcome card' },
          { command: 'portfolio', description: 'Animated portfolio & equity card' },
          { command: 'pnl', description: 'Animated profit/loss snapshot card' },
          { command: 'markets', description: 'Animated multi-asset live markets card' },
          { command: 'ranks', description: 'Animated leaderboard card' },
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
          {
            offset: this.offset,
            timeout: 25,
            allowed_updates: ['message', 'callback_query'],
          },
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
