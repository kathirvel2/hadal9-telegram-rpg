import { CARD_KEYS } from './data/catalog.ts';
import { D1GameStore } from './engine/store.ts';
import { TelegramClient } from './telegram/api.ts';
import { handleTelegramUpdate, type TelegramUpdate } from './telegram/handler.ts';

export interface Env {
  DB: D1Database;
  TELEGRAM_BOT_TOKEN: string;
  TELEGRAM_WEBHOOK_SECRET: string;
  ADMIN_SECRET?: string;
  ASSET_BASE_URL?: string;
  PACING_DELAY_MS?: string;
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body, null, 2), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const assetBaseUrl =
      env.ASSET_BASE_URL ??
      'https://raw.githubusercontent.com/kathirvel2/hadal9-telegram-rpg/main/assets/cards';
    const pacingDelayMs = Number.parseInt(env.PACING_DELAY_MS ?? '900', 10);

    // Health check endpoint
    if (request.method === 'GET' && (url.pathname === '/' || url.pathname === '/health')) {
      return jsonResponse({
        ok: true,
        game: 'HADAL-9: The Sunken Signal',
        cards: CARD_KEYS.length,
        runtime: 'cloudflare-workers-d1',
      });
    }

    // One-time admin helper to register Telegram webhook + bot command menu
    if (request.method === 'GET' && url.pathname === '/setup-webhook') {
      const provided = url.searchParams.get('secret') ?? '';
      if (!env.ADMIN_SECRET || !timingSafeEqual(provided, env.ADMIN_SECRET)) {
        return jsonResponse({ ok: false, error: 'Unauthorized' }, 401);
      }

      const webhookUrl = `${url.origin}/telegram/webhook`;
      const store = new D1GameStore(env.DB);
      const tg = new TelegramClient(env.TELEGRAM_BOT_TOKEN, assetBaseUrl, store);
      const webhookRes = await tg.setWebhook(webhookUrl, env.TELEGRAM_WEBHOOK_SECRET);
      const commandsRes = await tg.setMyCommands();

      return jsonResponse({
        ok: webhookRes.ok && commandsRes.ok,
        webhookUrl,
        webhook: webhookRes,
        commands: commandsRes,
      });
    }

    // Telegram webhook endpoint
    if (request.method === 'POST' && url.pathname === '/telegram/webhook') {
      const secretHeader = request.headers.get('X-Telegram-Bot-Api-Secret-Token') ?? '';
      if (!env.TELEGRAM_WEBHOOK_SECRET || !timingSafeEqual(secretHeader, env.TELEGRAM_WEBHOOK_SECRET)) {
        return jsonResponse({ ok: false, error: 'Invalid secret token' }, 403);
      }

      let update: TelegramUpdate;
      try {
        update = (await request.json()) as TelegramUpdate;
      } catch {
        return jsonResponse({ ok: false, error: 'Invalid JSON' }, 400);
      }

      const store = new D1GameStore(env.DB);
      const tg = new TelegramClient(env.TELEGRAM_BOT_TOKEN, assetBaseUrl, store);

      // Return 200 immediately so typing pacing never causes Telegram webhook retries
      ctx.waitUntil(
        handleTelegramUpdate(update, store, tg, {
          pacingDelayMs: Number.isFinite(pacingDelayMs) ? pacingDelayMs : 900,
        }).catch((err) => {
          console.error('Update handling error:', err);
        }),
      );

      return jsonResponse({ ok: true });
    }

    return jsonResponse({ ok: false, error: 'Not found' }, 404);
  },
};
