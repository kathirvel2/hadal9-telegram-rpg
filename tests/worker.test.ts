import assert from 'node:assert/strict';
import test from 'node:test';
import worker from '../src/index.ts';

function createFakeD1() {
  const players = new Map<string, Record<string, unknown>>();
  const media = new Map<string, string>();
  const unlocks: Array<{ chat_id: string; kind: string; item_id: string }> = [];

  return {
    prepare(sql: string) {
      let args: unknown[] = [];
      const stmt = {
        bind(...values: unknown[]) {
          args = values;
          return stmt;
        },
        async first() {
          if (sql.includes('FROM players')) {
            return players.get(String(args[0])) ?? null;
          }
          if (sql.includes('FROM media_cache')) {
            const id = media.get(String(args[0]));
            return id ? { telegram_file_id: id } : null;
          }
          return null;
        },
        async all() {
          if (sql.includes('FROM unlocks')) {
            return {
              results: unlocks
                .filter((u) => u.chat_id === String(args[0]))
                .map((u) => ({ kind: u.kind, item_id: u.item_id })),
            };
          }
          return { results: [] };
        },
        async run() {
          if (sql.includes('INSERT INTO players')) {
            players.set(String(args[0]), {
              chat_id: args[0],
              username: args[1],
              node_id: args[2],
              oxygen: args[3],
              hull: args[4],
              clarity: args[5],
              flags_json: args[6],
              items_json: args[7],
              visited_json: args[8],
              wing_count: args[9],
              last_combat_json: args[10],
              run_count: args[11],
              updated_at: args[12],
            });
          } else if (sql.includes('INSERT OR IGNORE INTO unlocks')) {
            unlocks.push({
              chat_id: String(args[0]),
              kind: String(args[1]),
              item_id: String(args[2]),
            });
          } else if (sql.includes('INSERT INTO media_cache')) {
            media.set(String(args[0]), String(args[1]));
          }
          return { success: true };
        },
      };
      return stmt;
    },
  } as unknown as D1Database;
}

test('worker /health returns ok and card count', async () => {
  const res = await worker.fetch(
    new Request('https://hadal9.example.workers.dev/health'),
    {
      DB: createFakeD1(),
      TELEGRAM_BOT_TOKEN: 'test-token',
      TELEGRAM_WEBHOOK_SECRET: 'top-secret',
    },
    { waitUntil() {}, passThroughOnException() {} } as unknown as ExecutionContext,
  );
  assert.equal(res.status, 200);
  const body = (await res.json()) as { ok: boolean; cards: number };
  assert.equal(body.ok, true);
  assert.equal(body.cards, 12);
});

test('worker rejects webhook without valid secret token', async () => {
  const res = await worker.fetch(
    new Request('https://hadal9.example.workers.dev/telegram/webhook', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'X-Telegram-Bot-Api-Secret-Token': 'wrong-secret',
      },
      body: JSON.stringify({ update_id: 1 }),
    }),
    {
      DB: createFakeD1(),
      TELEGRAM_BOT_TOKEN: 'test-token',
      TELEGRAM_WEBHOOK_SECRET: 'top-secret',
    },
    { waitUntil() {}, passThroughOnException() {} } as unknown as ExecutionContext,
  );
  assert.equal(res.status, 403);
});

test('worker accepts valid webhook and caches file_id via waitUntil', async () => {
  const tasks: Promise<unknown>[] = [];
  const calls: Array<{ url: string; body: Record<string, unknown> }> = [];
  const originalFetch = globalThis.fetch;

  globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({
      url: String(url),
      body: init?.body ? JSON.parse(String(init.body)) : {},
    });
    return new Response(
      JSON.stringify({
        ok: true,
        result: {
          message_id: 42,
          photo: [{ file_id: 'tg-cached-cover-123', width: 1024, height: 768 }],
        },
      }),
      { status: 200, headers: { 'content-type': 'application/json' } },
    );
  }) as typeof fetch;

  try {
    const db = createFakeD1();
    const res = await worker.fetch(
      new Request('https://hadal9.example.workers.dev/telegram/webhook', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'X-Telegram-Bot-Api-Secret-Token': 'top-secret',
        },
        body: JSON.stringify({
          update_id: 101,
          message: {
            message_id: 1,
            chat: { id: 999, type: 'private' },
            from: { id: 999, username: 'kathir' },
            text: '/start',
          },
        }),
      }),
      {
        DB: db,
        TELEGRAM_BOT_TOKEN: 'test-token',
        TELEGRAM_WEBHOOK_SECRET: 'top-secret',
        PACING_DELAY_MS: '0',
      },
      {
        waitUntil(p: Promise<unknown>) {
          tasks.push(p);
        },
        passThroughOnException() {},
      } as unknown as ExecutionContext,
    );

    assert.equal(res.status, 200);
    await Promise.all(tasks);

    assert.ok(calls.some((c) => c.url.endsWith('/sendPhoto')), 'Expected sendPhoto call');
    const cached = await db
      .prepare('SELECT telegram_file_id FROM media_cache WHERE asset_key = ?')
      .bind('cover_hadal9')
      .first<{ telegram_file_id: string }>();
    assert.equal(cached?.telegram_file_id, 'tg-cached-cover-123');
  } finally {
    globalThis.fetch = originalFetch;
  }
});
