import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import test from 'node:test';
import { JsonFileGameStore } from '../src/engine/file_store.ts';
import { createNewPlayer } from '../src/engine/game.ts';
import { TelegramClient } from '../src/telegram/api.ts';

test('JsonFileGameStore persists players, unlocks, and file_id cache across reloads', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hadal9-store-'));
  const filePath = path.join(tmpDir, 'data', 'state.json');

  try {
    const store1 = new JsonFileGameStore(filePath);
    const p = createNewPlayer('42', 'diver', 1);
    p.oxygen = 73;
    p.items.push('black_box');
    await store1.savePlayer(p);
    await store1.addUnlock('42', 'ending', 'ending_covenant');
    await store1.addUnlock('42', 'monster', 'abyss_wyrm');
    await store1.setCachedFileId('cover_hadal9', 'tg-file-xyz');

    // Simulate process restart with a brand new store instance
    const store2 = new JsonFileGameStore(filePath);
    const loaded = await store2.getPlayer('42');
    assert.ok(loaded);
    assert.equal(loaded.oxygen, 73);
    assert.ok(loaded.items.includes('black_box'));

    const unlocks = await store2.getUnlocks('42');
    assert.deepEqual(unlocks.endings, ['ending_covenant']);
    assert.deepEqual(unlocks.monsters, ['abyss_wyrm']);
    assert.equal(await store2.getCachedFileId('cover_hadal9'), 'tg-file-xyz');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('TelegramClient uploads bundled local card bytes and caches file_id', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hadal9-upload-'));
  const store = new JsonFileGameStore(path.join(tmpDir, 'state.json'));
  const originalFetch = globalThis.fetch;
  let callCount = 0;
  let sawFormData = false;
  let sawCachedId = false;

  globalThis.fetch = (async (_url: string | URL | Request, init?: RequestInit) => {
    callCount++;
    if (init?.body instanceof FormData) {
      sawFormData = true;
    } else if (typeof init?.body === 'string' && init.body.includes('tg-local-id-99')) {
      sawCachedId = true;
    }
    return new Response(
      JSON.stringify({
        ok: true,
        result: {
          message_id: callCount,
          photo: [{ file_id: 'tg-local-id-99', width: 1024, height: 768 }],
        },
      }),
      { status: 200, headers: { 'content-type': 'application/json' } },
    );
  }) as typeof fetch;

  try {
    const fakeBytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
    const tg = new TelegramClient('tok', 'https://example.com/cards', store, async () => fakeBytes);

    await tg.sendCardPhotoHtml('123', 'cover_hadal9', '<b>Hello trench</b>');
    assert.equal(sawFormData, true, 'First send should upload local card via FormData');
    assert.equal(await store.getCachedFileId('cover_hadal9'), 'tg-local-id-99');

    await tg.sendCardPhotoHtml('123', 'cover_hadal9', '<b>Second send</b>');
    assert.equal(sawCachedId, true, 'Second send should reuse cached file_id');
  } finally {
    globalThis.fetch = originalFetch;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('built index.js runs in plain Node and prints clear token hint when missing', () => {
  let stderr = '';
  let exitCode = 0;
  try {
    execFileSync(process.execPath, ['index.js'], {
      cwd: process.cwd(),
      env: { ...process.env, TELEGRAM_BOT_TOKEN: '', BOT_TOKEN: '' },
      stdio: 'pipe',
    });
  } catch (err: unknown) {
    const e = err as { status?: number; stderr?: Buffer };
    exitCode = e.status ?? 0;
    stderr = e.stderr ? e.stderr.toString('utf8') : '';
  }
  assert.equal(exitCode, 1);
  assert.ok(stderr.includes('TELEGRAM_BOT_TOKEN'), `Unexpected stderr: ${stderr}`);
  assert.ok(stderr.includes('Bot-Hosting.net'), `Expected Bot-Hosting hint in stderr: ${stderr}`);
});
