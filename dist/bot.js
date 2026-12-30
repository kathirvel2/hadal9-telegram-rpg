import fs from 'node:fs';
import path from 'node:path';
import { handleStoryUpdate, StoryTelegramClient,                  } from './stories/handler.js';
import { ReaderStore } from './stories/reader_store.js';

/**
 * Lightweight zero-dependency .env loader (never overrides real env vars).
 */
function loadDotEnv(filePath = '.env')       {
  if (!fs.existsSync(filePath)) return;
  const content = fs.readFileSync(filePath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = line.slice(0, eqIdx).trim();
    let value = line.slice(eqIdx + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

loadDotEnv();

const token = (process.env.TELEGRAM_BOT_TOKEN || process.env.BOT_TOKEN || '').trim();
if (!token || token.includes('replace-with')) {
  console.error('[CHRONICLE] ERROR: Missing TELEGRAM_BOT_TOKEN.');
  console.error('  On Bot-Hosting.net: open Environment tab -> Add variable:');
  console.error('    Key: TELEGRAM_BOT_TOKEN   (check Secret)');
  console.error('    Value: your token from @BotFather');
  console.error('  Or copy .env.example to .env and paste your token.');
  process.exit(1);
}

const dataFile = path.resolve(process.env.DATA_FILE || './data/stories_state.json');
const store = new ReaderStore(dataFile);
const tg = new StoryTelegramClient(token);

let stopping = false;
const abortController = new AbortController();

for (const signal of ['SIGINT', 'SIGTERM']         ) {
  process.once(signal, () => {
    console.log(`[CHRONICLE] Received ${signal}, shutting down cleanly...`);
    stopping = true;
    abortController.abort();
  });
}

async function botCall             (
  method        ,
  payload                          = {},
  signal              ,
)                                                                                  {
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
    signal,
  });
  return (await res.json())     
                
               
                         
                        
   ;
}

function sleep(ms        )                {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    if (stopping) {
      clearTimeout(timer);
      resolve();
    }
  });
}

async function main()                {
  const me = await botCall                                  ('getMe');
  if (!me.ok || !me.result) {
    console.error(`[CHRONICLE] Invalid TELEGRAM_BOT_TOKEN: ${me.description ?? 'Unknown error'}`);
    process.exit(1);
  }

  await botCall('deleteWebhook');
  await tg.setMyCommands();

  console.log(`[CHRONICLE] Online as @${me.result.username} (id: ${me.result.id})`);
  console.log(`[CHRONICLE] Reader state: ${dataFile}`);
  console.log('[CHRONICLE] Live story: Twenty Thousand Leagues Under the Seas — Chapter 1');
  console.log('[CHRONICLE] Mode: pure text, natural-pace streaming, colored Reply Keyboard');

  let offset = 0;
  let backoffMs = 2000;

  while (!stopping) {
    try {
      const res = await botCall               (
        'getUpdates',
        {
          offset,
          timeout: 50,
          allowed_updates: ['message'],
        },
        abortController.signal,
      );

      if (!res.ok) {
        if (res.error_code === 401) {
          console.error('[CHRONICLE] Token rejected by Telegram (401). Stopping.');
          process.exit(1);
        }
        console.warn(`[CHRONICLE] getUpdates warning: ${res.description ?? 'error'}`);
        await sleep(backoffMs);
        backoffMs = Math.min(backoffMs * 2, 30000);
        continue;
      }

      backoffMs = 2000;

      if (Array.isArray(res.result)) {
        for (const update of res.result) {
          if (typeof update.update_id === 'number') {
            offset = update.update_id + 1;
          }
          try {
            await handleStoryUpdate(update, store, tg);
          } catch (err) {
            console.error('[CHRONICLE] Error handling update:', err);
          }
        }
      }
    } catch (err) {
      if (stopping || (err instanceof Error && err.name === 'AbortError')) {
        break;
      }
      console.error(`[CHRONICLE] Poll error, retrying in ${backoffMs}ms:`, err);
      await sleep(backoffMs);
      backoffMs = Math.min(backoffMs * 2, 30000);
    }
  }

  console.log('[CHRONICLE] Stopped cleanly.');
}

main().catch((err) => {
  console.error('[CHRONICLE] Fatal error:', err);
  process.exit(1);
});


//# sourceURL=/home/antigravity/hadal9-telegram-rpg/src/bot.ts