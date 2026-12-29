import { MemoryGameStore } from '../src/engine/store.ts';
import { TelegramClient } from '../src/telegram/api.ts';
import { handleTelegramUpdate, type TelegramUpdate } from '../src/telegram/handler.ts';

const token = process.env.TELEGRAM_BOT_TOKEN;
if (!token) {
  console.error('Missing TELEGRAM_BOT_TOKEN env var. Example:');
  console.error('  TELEGRAM_BOT_TOKEN=123:abc npm run poll');
  process.exit(1);
}

const assetBaseUrl =
  process.env.ASSET_BASE_URL ??
  'https://raw.githubusercontent.com/kathirvel2/hadal9-telegram-rpg/main/assets/cards';
const pacingDelayMs = Number.parseInt(process.env.PACING_DELAY_MS ?? '700', 10);

const store = new MemoryGameStore();
const tg = new TelegramClient(token, assetBaseUrl, store);

async function botCall<T = unknown>(method: string, payload: Record<string, unknown> = {}) {
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return (await res.json()) as { ok: boolean; result?: T; description?: string };
}

async function main() {
  // Ensure no stale webhook blocks polling
  await botCall('deleteWebhook');
  await tg.setMyCommands();

  const me = await botCall<{ username: string }>('getMe');
  console.log(`HADAL-9 polling live as @${me.result?.username ?? 'unknown'} (timeout=50s)...`);

  let offset = 0;
  while (true) {
    try {
      const res = await botCall<TelegramUpdate[]>('getUpdates', {
        offset,
        timeout: 50,
        allowed_updates: ['message', 'callback_query'],
      });

      if (res.ok && Array.isArray(res.result)) {
        for (const update of res.result) {
          if (typeof update.update_id === 'number') {
            offset = update.update_id + 1;
          }
          await handleTelegramUpdate(update, store, tg, { pacingDelayMs });
        }
      }
    } catch (err) {
      console.error('Poll error, retrying in 3s:', err);
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
}

main();
