import { getCardUrl } from '../data/catalog.ts';
import type { KeyboardOption } from '../data/types.ts';
import type { GameStore } from '../engine/store.ts';

export type ReplyKeyboardButton = {
  text: string;
  style?: 'primary' | 'success' | 'danger';
};

export interface ReplyKeyboardMarkup {
  keyboard: ReplyKeyboardButton[][];
  resize_keyboard: boolean;
  is_persistent: boolean;
  one_time_keyboard?: boolean;
  input_field_placeholder?: string;
}

export interface TelegramApiResponse<T = unknown> {
  ok: boolean;
  result?: T;
  description?: string;
  error_code?: number;
}

export interface SentMessage {
  message_id: number;
  photo?: Array<{ file_id: string; width: number; height: number }>;
}

/**
 * Converts lightweight **bold** / *italic* markers into safe Telegram HTML
 * after escaping raw HTML entities (for plain-text strings).
 */
export function toSafeTelegramHtml(text: string): string {
  let escaped = text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
  escaped = escaped.replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>');
  escaped = escaped.replace(/\*([^*\n]+)\*/g, '<i>$1</i>');
  return escaped;
}

/**
 * Builds a Telegram Bot API 9.4+ ReplyKeyboardMarkup with optional colored button styles:
 *   "primary" (blue), "success" (green), "danger" (red).
 */
export function buildReplyKeyboard(
  rows: KeyboardOption[][],
  placeholder = 'Choose your next move...',
): ReplyKeyboardMarkup {
  return {
    keyboard: rows.map((row) =>
      row.map((btn) => {
        const out: ReplyKeyboardButton = { text: btn.label };
        if (btn.style) out.style = btn.style;
        return out;
      }),
    ),
    resize_keyboard: true,
    is_persistent: true,
    input_field_placeholder: placeholder,
  };
}

export type LocalCardLoader = (cardKey: string) => Promise<Uint8Array | null>;

function sleep(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class TelegramClient {
  private readonly token: string;
  private readonly assetBaseUrl: string;
  private readonly store: GameStore;
  private readonly loadLocalCard?: LocalCardLoader;
  /** Caches whether sendMessageDraft is supported for this bot (requires BotFather Topic Mode). */
  private draftSupported: boolean | null = null;

  constructor(
    token: string,
    assetBaseUrl: string,
    store: GameStore,
    loadLocalCard?: LocalCardLoader,
  ) {
    this.token = token;
    this.assetBaseUrl = assetBaseUrl;
    this.store = store;
    this.loadLocalCard = loadLocalCard;
  }

  private async call<T = unknown>(
    method: string,
    payload: Record<string, unknown>,
  ): Promise<TelegramApiResponse<T>> {
    const res = await fetch(`https://api.telegram.org/bot${this.token}/${method}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    });

    try {
      return (await res.json()) as TelegramApiResponse<T>;
    } catch {
      return { ok: false, description: `HTTP ${res.status}` };
    }
  }

  private async uploadLocalPhoto(
    chatId: string | number,
    cardKey: string,
    bytes: Uint8Array,
    captionHtml: string,
    replyMarkup?: ReplyKeyboardMarkup,
  ): Promise<TelegramApiResponse<SentMessage>> {
    const form = new FormData();
    form.set('chat_id', String(chatId));
    form.set('caption', captionHtml);
    form.set('parse_mode', 'HTML');
    if (replyMarkup) form.set('reply_markup', JSON.stringify(replyMarkup));
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    form.set('photo', new Blob([copy], { type: 'image/jpeg' }), `${cardKey}.jpg`);

    const res = await fetch(`https://api.telegram.org/bot${this.token}/sendPhoto`, {
      method: 'POST',
      body: form,
    });
    try {
      return (await res.json()) as TelegramApiResponse<SentMessage>;
    } catch {
      return { ok: false, description: `HTTP ${res.status}` };
    }
  }

  async sendTyping(chatId: string | number): Promise<void> {
    await this.call('sendChatAction', {
      chat_id: chatId,
      action: 'typing',
    });
  }

  /**
   * Streams a partial lore transmission using Telegram Bot API 9.5+ `sendMessageDraft`
   * (smooth AI-like live typing preview in private chats when Forum Topic Mode is enabled).
   * Returns true if streaming succeeded; false so caller can seamlessly fall back to `typing...`.
   */
  async streamDraft(
    chatId: string | number,
    plainText: string,
    draftId: number,
    stepDelayMs = 260,
  ): Promise<boolean> {
    if (this.draftSupported === false) return false;
    const numericId = Number(chatId);
    if (!Number.isSafeInteger(numericId) || numericId <= 0) return false;
    const safeDraftId = draftId > 0 ? draftId : 1;

    const words = plainText.trim().split(/\s+/);
    if (words.length === 0) return false;

    // Stream in 3-4 smooth chunks so it feels cinematic without hitting rate limits
    const chunks = Math.min(4, Math.max(2, Math.ceil(words.length / 6)));
    for (let i = 1; i <= chunks; i++) {
      const end = i === chunks ? words.length : Math.ceil((words.length * i) / chunks);
      const partial = words.slice(0, end).join(' ');
      const res = await this.call('sendMessageDraft', {
        chat_id: numericId,
        draft_id: safeDraftId,
        text: toSafeTelegramHtml(partial),
        parse_mode: 'HTML',
      });

      if (!res.ok) {
        if (this.draftSupported === null) {
          this.draftSupported = false;
        }
        return false;
      }
      this.draftSupported = true;
      if (i < chunks) await sleep(stepDelayMs);
    }

    return true;
  }

  async sendHtmlMessage(
    chatId: string | number,
    html: string,
    replyMarkup?: ReplyKeyboardMarkup,
  ): Promise<TelegramApiResponse<SentMessage>> {
    return this.call<SentMessage>('sendMessage', {
      chat_id: chatId,
      text: html,
      parse_mode: 'HTML',
      reply_markup: replyMarkup,
    });
  }

  async sendMessage(
    chatId: string | number,
    text: string,
    replyMarkup?: ReplyKeyboardMarkup,
  ): Promise<TelegramApiResponse<SentMessage>> {
    return this.sendHtmlMessage(chatId, toSafeTelegramHtml(text), replyMarkup);
  }

  /**
   * Sends a rich-HTML card photo with a colored Reply Keyboard.
   * Uses cached file_id when available; uploads local bundled bytes or ASSET_BASE_URL once.
   */
  async sendCardPhotoHtml(
    chatId: string | number,
    cardKey: string,
    captionHtml: string,
    replyMarkup?: ReplyKeyboardMarkup,
  ): Promise<TelegramApiResponse<SentMessage>> {
    const cachedFileId = await this.store.getCachedFileId(cardKey);

    if (cachedFileId) {
      const cachedRes = await this.call<SentMessage>('sendPhoto', {
        chat_id: chatId,
        photo: cachedFileId,
        caption: captionHtml,
        parse_mode: 'HTML',
        reply_markup: replyMarkup,
      });
      if (cachedRes.ok) return cachedRes;
    }

    if (this.loadLocalCard) {
      const localBytes = await this.loadLocalCard(cardKey);
      if (localBytes) {
        const upRes = await this.uploadLocalPhoto(
          chatId,
          cardKey,
          localBytes,
          captionHtml,
          replyMarkup,
        );
        if (upRes.ok && upRes.result?.photo?.length) {
          const largest = upRes.result.photo[upRes.result.photo.length - 1];
          if (largest?.file_id) await this.store.setCachedFileId(cardKey, largest.file_id);
          return upRes;
        }
      }
    }

    const urlRes = await this.call<SentMessage>('sendPhoto', {
      chat_id: chatId,
      photo: getCardUrl(this.assetBaseUrl, cardKey),
      caption: captionHtml,
      parse_mode: 'HTML',
      reply_markup: replyMarkup,
    });

    if (urlRes.ok && urlRes.result?.photo?.length) {
      const largest = urlRes.result.photo[urlRes.result.photo.length - 1];
      if (largest?.file_id) {
        await this.store.setCachedFileId(cardKey, largest.file_id);
      }
      return urlRes;
    }

    return this.sendHtmlMessage(chatId, captionHtml, replyMarkup);
  }

  async answerCallback(callbackQueryId: string, text?: string): Promise<void> {
    await this.call('answerCallbackQuery', {
      callback_query_id: callbackQueryId,
      text,
    });
  }

  async setMyCommands(): Promise<TelegramApiResponse> {
    return this.call('setMyCommands', {
      commands: [
        { command: 'start', description: 'Begin or resume your HADAL-9 dive' },
        { command: 'status', description: 'Check vitals, gear & companion' },
        { command: 'codex', description: 'View unlocked endings, monsters & relics' },
        { command: 'restart', description: 'Start a fresh dive (keeps codex)' },
        { command: 'help', description: 'How to play HADAL-9' },
      ],
    });
  }

  async setWebhook(webhookUrl: string, secretToken: string): Promise<TelegramApiResponse> {
    return this.call('setWebhook', {
      url: webhookUrl,
      secret_token: secretToken,
      allowed_updates: ['message', 'callback_query'],
    });
  }
}
