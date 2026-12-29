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

export class TelegramClient {
  private readonly token: string;
  private readonly assetBaseUrl: string;
  private readonly store: GameStore;

  constructor(token: string, assetBaseUrl: string, store: GameStore) {
    this.token = token;
    this.assetBaseUrl = assetBaseUrl;
    this.store = store;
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
   * On first upload, caches the largest returned file_id for instant zero-bandwidth reuse.
   * Falls back gracefully to text message if image fetch ever fails.
   */
  async sendCardPhoto(
    chatId: string | number,
    cardKey: string,
    caption: string,
    buttons?: InlineKeyboard,
  ): Promise<TelegramApiResponse<SentMessage>> {
    const cachedFileId = await this.store.getCachedFileId(cardKey);
    const photo = cachedFileId ?? getCardUrl(this.assetBaseUrl, cardKey);

    const res = await this.call<SentMessage>('sendPhoto', {
      chat_id: chatId,
      photo,
      caption: toSafeTelegramHtml(caption),
      parse_mode: 'HTML',
      reply_markup: buttons ? { inline_keyboard: buttons } : undefined,
    });

    if (res.ok && !cachedFileId && res.result?.photo?.length) {
      const largest = res.result.photo[res.result.photo.length - 1];
      if (largest?.file_id) {
        await this.store.setCachedFileId(cardKey, largest.file_id);
      }
      return res;
    }

    // If a cached file_id ever became invalid, retry once with source URL
    if (!res.ok && cachedFileId) {
      const retry = await this.call<SentMessage>('sendPhoto', {
        chat_id: chatId,
        photo: getCardUrl(this.assetBaseUrl, cardKey),
        caption: toSafeTelegramHtml(caption),
        parse_mode: 'HTML',
        reply_markup: buttons ? { inline_keyboard: buttons } : undefined,
      });
      if (retry.ok && retry.result?.photo?.length) {
        const largest = retry.result.photo[retry.result.photo.length - 1];
        if (largest?.file_id) await this.store.setCachedFileId(cardKey, largest.file_id);
        return retry;
      }
    }

    if (!res.ok) {
      return this.sendMessage(chatId, caption, buttons);
    }

    return res;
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
