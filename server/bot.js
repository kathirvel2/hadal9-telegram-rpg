import { CONFIG } from './config.js';

function escapeHtml(text) {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function fmtUsd(n) {
  const num = Number(n || 0);
  return `$${num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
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

  async notifyUser(telegramId, html) {
    if (!this.token || !telegramId) return;
    await this.sendMessage(telegramId, html, this.openAppKeyboard('View Portfolio')).catch(() => {});
  }

  openAppKeyboard(label = 'Open PaperPulse') {
    if (!this.miniAppUrl || !this.miniAppUrl.startsWith('https://')) return undefined;
    return {
      inline_keyboard: [[{ text: label, web_app: { url: this.miniAppUrl } }]],
    };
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

  async handleUpdate(update) {
    const msg = update.message;
    if (!msg || !msg.text || !msg.from) return;

    const chatId = msg.chat.id;
    const rawText = msg.text.trim();
    const cmd = rawText.split(/\s+/)[0].split('@')[0].toLowerCase();
    const identity = this.identityFrom(msg.from);

    if (cmd === '/start' || cmd === '/trade' || cmd === '/app') {
      const p = this.trading.getPortfolio(identity);
      const sign = p.totalPnl >= 0 ? '+' : '';
      const text = [
        `<b>PaperPulse</b> · Multi-Asset Paper Trading`,
        ``,
        `Practice trading 39 live assets across <b>Crypto, US Stocks, India (NSE), Metals &amp; FX</b> with zero real money at risk.`,
        ``,
        `<b>Equity:</b> ${fmtUsd(p.totalEquity)} (${sign}${p.totalPnlPct.toFixed(2)}%)`,
        `<b>Cash:</b> ${fmtUsd(p.cash)}`,
        `<b>Feeds:</b> ${escapeHtml(this.market.getStatus().source)} · ${escapeHtml(this.market.getStatus().tradFiSource)}`,
        ``,
        `Commands: /portfolio · /markets · /ranks · /reset`,
      ].join('\n');
      await this.sendMessage(chatId, text, this.openAppKeyboard('Open Trading Terminal'));
      return;
    }

    if (cmd === '/markets') {
      const top = this.market.getMarkets().slice(0, 8);
      const lines = top.map((m) => {
        const sign = m.change24hPct >= 0 ? '+' : '';
        return `<b>${m.base}</b>  ${fmtPrice(m.price, m.decimals)}  (${sign}${m.change24hPct.toFixed(2)}%)`;
      });
      const text = [
        `<b>Live Markets</b> (${this.market.getStatus().source})`,
        ``,
        ...lines,
      ].join('\n');
      await this.sendMessage(chatId, text, this.openAppKeyboard('Trade Now'));
      return;
    }

    if (cmd === '/portfolio') {
      const p = this.trading.getPortfolio(identity);
      const sign = p.totalPnl >= 0 ? '+' : '';
      const posLines = p.positions.length
        ? p.positions.slice(0, 8).map((pos) => {
            const ps = pos.pnl >= 0 ? '+' : '';
            return `• <b>${pos.base}</b>: ${pos.qty} (${fmtUsd(pos.marketValue)} · ${ps}${pos.pnlPct.toFixed(2)}%)`;
          })
        : ['• No open positions yet.'];
      const text = [
        `<b>${escapeHtml(p.user.name)}'s Portfolio</b>`,
        ``,
        `Total Equity: <b>${fmtUsd(p.totalEquity)}</b>`,
        `Cash: ${fmtUsd(p.cash)} · Holdings: ${fmtUsd(p.holdingsValue)}`,
        `Total PnL: <b>${sign}${fmtUsd(p.totalPnl)}</b> (${sign}${p.totalPnlPct.toFixed(2)}%)`,
        `Win Rate: ${p.winRate}% (${p.wins}W / ${p.losses}L)`,
        ``,
        `<b>Open Positions</b>`,
        ...posLines,
      ].join('\n');
      await this.sendMessage(chatId, text, this.openAppKeyboard('Open Portfolio'));
      return;
    }

    if (cmd === '/ranks' || cmd === '/leaderboard') {
      const board = this.trading.getLeaderboard(identity.id, 10);
      const lines = board.leaders.length
        ? board.leaders.map((r) => {
            const s = r.totalPnlPct >= 0 ? '+' : '';
            return `${r.rank}. <b>${escapeHtml(r.name)}</b> — ${fmtUsd(r.totalEquity)} (${s}${r.totalPnlPct.toFixed(2)}%)`;
          })
        : ['No traders yet. Open the app to claim #1!'];
      const text = [`<b>PaperPulse Leaderboard</b>`, ``, ...lines].join('\n');
      await this.sendMessage(chatId, text, this.openAppKeyboard('View Full Ranks'));
      return;
    }

    if (cmd === '/reset') {
      const p = this.trading.resetAccount(identity);
      await this.sendMessage(
        chatId,
        `Account reset to <b>${fmtUsd(p.startingBalance)}</b> virtual cash. Fresh start!`,
        this.openAppKeyboard('Start Trading'),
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

      // Clear any leftover webhook from the old HADAL-9 project so long-polling works cleanly
      await this.call('deleteWebhook', { drop_pending_updates: false }).catch(() => {});

      await this.call('setMyCommands', {
        commands: [
          { command: 'start', description: 'Open PaperPulse paper trading Mini App' },
          { command: 'markets', description: 'Check top live crypto prices' },
          { command: 'portfolio', description: 'View balance & open positions' },
          { command: 'ranks', description: 'Show global paper trading leaderboard' },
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
            allowed_updates: ['message'],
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
      } catch (err) {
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
