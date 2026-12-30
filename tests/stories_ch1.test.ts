import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { handleStoryUpdate, StoryTelegramClient } from '../src/stories/handler.ts';
import { STORY_LIBRARY } from '../src/stories/library.ts';
import { ReaderStore } from '../src/stories/reader_store.ts';
import {
  balanceOpenHtmlTags,
  buildStreamFrames,
  SPEED_PROFILES,
} from '../src/stories/streamer.ts';
import {
  LEAGUES_CH1_SCENES,
  LEAGUES_CH1_START,
} from '../src/stories/twenty_thousand_leagues_ch1.ts';

test('classic story library lists top public-domain sci-fi works with 20k Leagues live', () => {
  assert.ok(STORY_LIBRARY.length >= 6);
  const live = STORY_LIBRARY.filter((b) => b.available);
  assert.equal(live.length, 1);
  assert.equal(live[0].id, '20k_leagues');
  assert.equal(live[0].gutenbergId, 164);
});

test('all Twenty Thousand Leagues Ch. 1 scenes and 3 cliffhangers are valid & reachable', () => {
  const visited = new Set<string>();
  const queue = [LEAGUES_CH1_START];

  while (queue.length > 0) {
    const id = queue.shift()!;
    if (visited.has(id)) continue;
    const scene = LEAGUES_CH1_SCENES[id];
    assert.ok(scene, `Missing scene: ${id}`);
    visited.add(id);

    for (const c of scene.choices ?? []) {
      assert.ok(LEAGUES_CH1_SCENES[c.nextSceneId], `Broken link ${id} -> ${c.nextSceneId}`);
      queue.push(c.nextSceneId);
    }
  }

  const endings = Object.values(LEAGUES_CH1_SCENES).filter((s) => s.ending);
  assert.equal(endings.length, 3);
  for (const e of endings) {
    assert.ok(visited.has(e.id), `Unreachable cliffhanger: ${e.id}`);
  }
});

test('balanceOpenHtmlTags keeps partial streamed HTML valid', () => {
  assert.equal(balanceOpenHtmlTags('<i>cold glass'), '<i>cold glass</i>');
  assert.equal(balanceOpenHtmlTags('<blockquote><b>Iron'), '<blockquote><b>Iron</b></blockquote>');
  assert.equal(balanceOpenHtmlTags('plain text'), 'plain text');
});

test('buildStreamFrames paces naturally with longer sentence & paragraph pauses', () => {
  const html = '<i>First line.</i>\n\nSecond paragraph has several words waiting inside it!';
  const frames = buildStreamFrames(html, 'natural');

  assert.ok(frames.length >= 4, `Expected gradual frames, got ${frames.length}`);
  assert.equal(frames[frames.length - 1].html, html);

  const hasParagraphPause = frames.some(
    (f) => f.delayAfterMs === SPEED_PROFILES.natural.paragraphPauseMs,
  );
  assert.ok(hasParagraphPause, 'Should pause longer at paragraph breaks');

  // Ensure no frame cuts inside an HTML tag
  for (const frame of frames) {
    const opens = (frame.html.match(/</g) ?? []).length;
    const closes = (frame.html.match(/>/g) ?? []).length;
    assert.equal(opens, closes, `Broken tag in frame: ${frame.html}`);
  }

  // Natural pace is slower than fast and faster than slow
  assert.ok(SPEED_PROFILES.natural.baseMs > SPEED_PROFILES.fast.baseMs);
  assert.ok(SPEED_PROFILES.slow.baseMs > SPEED_PROFILES.natural.baseMs);
});

test('StoryTelegramClient streams via sendMessageDraft then finalizes with ONE sendMessage', async () => {
  const calls: Array<{ method: string; body: Record<string, unknown> }> = [];
  const originalFetch = globalThis.fetch;

  globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
    const method = String(url).split('/').pop()!;
    calls.push({ method, body: init?.body ? JSON.parse(String(init.body)) : {} });
    return new Response(JSON.stringify({ ok: true, result: true }), { status: 200 });
  }) as typeof fetch;

  try {
    const tg = new StoryTelegramClient('tok', { disableTiming: true });
    const mode = await tg.streamStoryMessage(
      '12345',
      '<i>Rain needles the tall glass.</i>\n\nThe envelope lies waiting.',
      'natural',
      7,
    );
    assert.equal(mode, 'draft');
    const draftCalls = calls.filter((c) => c.method === 'sendMessageDraft');
    const finalCalls = calls.filter((c) => c.method === 'sendMessage');
    assert.ok(draftCalls.length >= 2, 'Should stream multiple natural draft frames');
    assert.equal(finalCalls.length, 1, 'Should finalize into exactly one persistent message');
    assert.ok(calls.every((c) => c.method !== 'sendPhoto'), 'Should send NO photos');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('handleStoryUpdate plays through Chapter 1 using colored Reply Keyboard without photos', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'chronicle-test-'));
  const store = new ReaderStore(path.join(tmpDir, 'state.json'));
  const calls: Array<{ method: string; body: Record<string, unknown> }> = [];
  const originalFetch = globalThis.fetch;

  globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
    const method = String(url).split('/').pop()!;
    calls.push({ method, body: init?.body ? JSON.parse(String(init.body)) : {} });
    return new Response(JSON.stringify({ ok: true, result: true }), { status: 200 });
  }) as typeof fetch;

  try {
    const tg = new StoryTelegramClient('tok', { disableTiming: true });

    await handleStoryUpdate(
      { update_id: 1, message: { message_id: 1, chat: { id: 55, type: 'private' }, text: '/start' } },
      store,
      tg,
    );
    let state = store.get('55')!;
    const readBtn = state.activeButtons.find((b) => b.action === 'book:20k_leagues');
    assert.ok(readBtn);

    // Start 20,000 Leagues Ch. 1
    await handleStoryUpdate(
      { update_id: 2, message: { message_id: 2, chat: { id: 55, type: 'private' }, text: readBtn.label } },
      store,
      tg,
    );
    state = store.get('55')!;
    assert.equal(state.sceneId, 'ny_hotel');

    // Follow first choice repeatedly until Chapter 1 cliffhanger
    let steps = 0;
    while (steps < 12) {
      state = store.get('55')!;
      const scene = LEAGUES_CH1_SCENES[state.sceneId!];
      if (scene.ending) break;
      const choiceBtn = state.activeButtons.find((b) => b.action.startsWith('ch:'));
      assert.ok(choiceBtn, `Expected a choice button at ${state.sceneId}`);
      await handleStoryUpdate(
        {
          update_id: 10 + steps,
          message: { message_id: 10 + steps, chat: { id: 55, type: 'private' }, text: choiceBtn.label },
        },
        store,
        tg,
      );
      steps++;
    }

    const finalState = store.get('55')!;
    assert.ok(finalState.unlockedEndings.length === 1, 'Should record Chapter 1 cliffhanger ending');
    assert.ok(calls.every((c) => c.method !== 'sendPhoto'), 'Story flow must stay pure text (no images)');

    // Confirm colored ReplyKeyboardMarkup was sent
    const withKb = calls.find(
      (c) =>
        c.method === 'sendMessage' &&
        (c.body.reply_markup as { keyboard?: Array<Array<{ style?: string }>> } | undefined)?.keyboard?.[0]?.[0]?.style,
    );
    assert.ok(withKb, 'Expected colored Reply Keyboard style on story options');

    // Confirm persistence across reload
    const reloaded = new ReaderStore(path.join(tmpDir, 'state.json')).get('55');
    assert.equal(reloaded?.unlockedEndings.length, 1);
  } finally {
    globalThis.fetch = originalFetch;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
