import { getCardUrl } from '../data/catalog.ts';
import type { GameStore } from '../engine/store.ts';

export type InlineKeyboard = Array<Array<{ text: string; callback_data: string }>>;

export interface TelegramApiResponse<T = unknown> {
  ok: boolean;
  result?: T;
  description?: string;
}

export interface SentMessage {
  message_id: number;
  photo?: Array<{ file_id: string; width: number; height: number }>;
}

/**
 * Converts lightweight *italic* markers into safe Telegram HTML after escaping HTML entities.
 */
export function toSafeTelegramHtml(text: string): string {
  const escaped = text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
  return escaped.replace(/\*([^*\n]+)\*/g, '<i>$1</i>');
}

export type LocalCardLoader = (cardKey: string) => Promise<Uint8Array | null>;

export class TelegramClient {
  private readonly token: string;
  private readonly assetBaseUrl: string;
  private readonly store: GameStore;
  private readonly loadLocalCard?: LocalCardLoader;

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
    caption: string,
    buttons?: InlineKeyboard,
  ): Promise<TelegramApiResponse<SentMessage>> {
    const form = new FormData();
    form.set('chat_id', String(chatId));
    form.set('caption', toSafeTelegramHtml(caption));
    form.set('parse_mode', 'HTML');
    if (buttons) form.set('reply_markup', JSON.stringify({ inline_keyboard: buttons }));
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

  async sendMessage(
    chatId: string | number,
    text: string,
    buttons?: InlineKeyboard,
  ): Promise<TelegramApiResponse<SentMessage>> {
    return this.call<SentMessage>('sendMessage', {
      chat_id: chatId,
      text: toSafeTelegramHtml(text),
      parse_mode: 'HTML',
      reply_markup: buttons ? { inline_keyboard: buttons } : undefined,
    });
  }

  /**
   * Sends a card photo using cached Telegram file_id when available.
   * On first upload, prefers local card bytes (when available in Node/zip builds)
   * or falls back to ASSET_BASE_URL, then caches file_id for instant reuse.
   */
  async sendCardPhoto(
    chatId: string | number,
    cardKey: string,
    caption: string,
    buttons?: InlineKeyboard,
  ): Promise<TelegramApiResponse<SentMessage>> {
    const cachedFileId = await this.store.getCachedFileId(cardKey);

    if (cachedFileId) {
      const cachedRes = await this.call<SentMessage>('sendPhoto', {
        chat_id: chatId,
        photo: cachedFileId,
        caption: toSafeTelegramHtml(caption),
        parse_mode: 'HTML',
        reply_markup: buttons ? { inline_keyboard: buttons } : undefined,
      });
      if (cachedRes.ok) return cachedRes;
    }

    // Prefer bundled local card file when running on Bot-Hosting.net / Node
    if (this.loadLocalCard) {
      const localBytes = await this.loadLocalCard(cardKey);
      if (localBytes) {
        const upRes = await this.uploadLocalPhoto(chatId, cardKey, localBytes, caption, buttons);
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
      caption: toSafeTelegramHtml(caption),
      parse_mode: 'HTML',
      reply_markup: buttons ? { inline_keyboard: buttons } : undefined,
    });

    if (urlRes.ok && urlRes.result?.photo?.length) {
      const largest = urlRes.result.photo[urlRes.result.photo.length - 1];
      if (largest?.file_id) {
        await this.store.setCachedFileId(cardKey, largest.file_id);
      }
      return urlRes;
    }

    return this.sendMessage(chatId, caption, buttons);
  }

  async answerCallback(callbackQueryId: string, text?: string): Promise<void> {
    await this.call('answerCallbackQuery', {
      callback_query_id: callbackQueryId,
      text,
    });
  }

  async setWebhook(webhookUrl: string, secretToken: string): Promise<TelegramApiResponse> {
    return this.call('setWebhook', {
      url: webhookUrl,
      secret_token: secretToken,
      allowed_updates: ['message', 'callback_query'],
    });
  }

  async setMyCommands(): Promise<TelegramApiResponse> {
    return this.call('setMyCommands', {
      commands: [
        { command: 'start', description: 'Begin or resume your HADAL-9 dive' },
        { command: 'status', description: 'Check vitals, gear & ally status' },
        { command: 'codex', description: 'View unlocked endings, monsters & relics' },
        { command: 'restart', description: 'Start a fresh dive (keeps codex)' },
        { command: 'help', description: 'How to play HADAL-9' },
      ],
    });
  }
}
