import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { CARD_KEYS, ENDINGS, ITEMS, MONSTERS } from '../src/data/catalog.ts';
import { START_NODE_ID, STORY_NODES } from '../src/data/story.ts';
import { resolveAutoCombat } from '../src/engine/combat.ts';
import {
  chooseOption,
  createNewPlayer,
  executeCombatTactic,
  renderCodexHtml,
  renderNodeCard,
  renderStatusHtml,
  visibleLength,
} from '../src/engine/game.ts';
import { MemoryGameStore } from '../src/engine/store.ts';
import { buildReplyKeyboard, TelegramClient, toSafeTelegramHtml } from '../src/telegram/api.ts';
import { handleTelegramUpdate } from '../src/telegram/handler.ts';

test('all story card assets exist in assets/cards/', () => {
  for (const key of CARD_KEYS) {
    const filePath = path.join(process.cwd(), 'assets', 'cards', `${key}.jpg`);
    assert.ok(fs.existsSync(filePath), `Missing card asset: ${filePath}`);
    const stat = fs.statSync(filePath);
    assert.ok(stat.size > 20_000, `Card asset too small/corrupt: ${filePath}`);
  }
});

test('every story choice, combat transition, and cardKey resolves validly', () => {
  const cardSet = new Set<string>(CARD_KEYS);
  assert.ok(STORY_NODES[START_NODE_ID], 'START_NODE_ID must exist');

  for (const node of Object.values(STORY_NODES)) {
    assert.ok(cardSet.has(node.cardKey), `Invalid cardKey '${node.cardKey}' on node '${node.id}'`);

    if (node.choices) {
      for (const c of node.choices) {
        assert.ok(
          STORY_NODES[c.nextNodeId],
          `Broken nextNodeId '${c.nextNodeId}' on node '${node.id}'`,
        );
        if (c.addItem) assert.ok(ITEMS[c.addItem], `Unknown item '${c.addItem}'`);
      }
    }

    if (node.monsterId) {
      assert.ok(MONSTERS[node.monsterId], `Unknown monster '${node.monsterId}'`);
      assert.ok(node.afterCombatNext, `Missing afterCombatNext on '${node.id}'`);
      assert.ok(STORY_NODES[node.afterCombatNext.victory]);
      assert.ok(STORY_NODES[node.afterCombatNext.narrowEscape]);
      assert.ok(STORY_NODES[node.afterCombatNext.defeat]);
    }

    if (node.endingId) {
      assert.ok(ENDINGS[node.endingId], `Unknown ending '${node.endingId}'`);
    }
  }
});

test('all rendered Telegram photo captions fit within 1024 visible chars', () => {
  const richState = createNewPlayer('1', 'tester', 1);
  richState.items = Object.keys(ITEMS);
  richState.flags = ['orlova_saved', 'medbay_done', 'vault_done', 'comms_done'];
  richState.wingCount = 3;
  const unlocks = {
    endings: Object.keys(ENDINGS),
    monsters: Object.keys(MONSTERS),
    relics: Object.keys(ITEMS),
  };

  for (const node of Object.values(STORY_NODES)) {
    const card = renderNodeCard(node, richState, unlocks);
    const vis = visibleLength(card.captionHtml);
    assert.ok(vis <= 1024, `Caption visible length too long (${vis}) on node '${node.id}'`);
  }
});

test('all 6 endings are reachable in the story graph', () => {
  const visited = new Set<string>();
  const queue = [START_NODE_ID];

  while (queue.length > 0) {
    const id = queue.shift()!;
    if (visited.has(id)) continue;
    visited.add(id);

    const node = STORY_NODES[id];
    for (const c of node.choices ?? []) queue.push(c.nextNodeId);
    if (node.afterCombatNext) {
      queue.push(
        node.afterCombatNext.victory,
        node.afterCombatNext.narrowEscape,
        node.afterCombatNext.defeat,
      );
    }
  }

  for (const endingId of Object.keys(ENDINGS)) {
    assert.ok(visited.has(endingId), `Ending '${endingId}' is unreachable`);
  }
});

test('auto-combat rewards weak tactic + relic synergy over resisted tactic', () => {
  const base = createNewPlayer('u1', 'diver', 1);
  base.items = ['abyssal_flare'];
  const fixedRng = () => 0.5;

  const weakRes = resolveAutoCombat('glass_leech', 'flare', base, fixedRng);
  const resistRes = resolveAutoCombat('glass_leech', 'ram', base, fixedRng);

  assert.equal(weakRes.record.outcome, 'VICTORY');
  assert.ok(weakRes.record.relicProcs.length > 0);
  assert.ok((weakRes.record.delta.hull ?? 0) > (resistRes.record.delta.hull ?? 0));
});

test('colored ReplyKeyboardMarkup preserves Bot API 9.4+ button styles', () => {
  const kb = buildReplyKeyboard([
    [
      { label: 'Dive', action: 'act:new', style: 'success' },
      { label: 'Sonar', action: 'ch:0', style: 'primary' },
      { label: 'Ram', action: 'tac:ram', style: 'danger' },
    ],
  ]);
  assert.equal(kb.resize_keyboard, true);
  assert.equal(kb.is_persistent, true);
  assert.equal(kb.keyboard[0][0].style, 'success');
  assert.equal(kb.keyboard[0][1].style, 'primary');
  assert.equal(kb.keyboard[0][2].style, 'danger');
});

test('Reply Keyboard tap routes through handler with draft fallback to typing', async () => {
  const store = new MemoryGameStore();
  const calls: Array<{ method: string; body: Record<string, unknown> }> = [];
  const originalFetch = globalThis.fetch;

  globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
    const method = String(url).split('/').pop()!;
    const body = init?.body ? JSON.parse(String(init.body)) : {};
    calls.push({ method, body });

    // Simulate sendMessageDraft disabled (topic mode off) so typing fallback runs
    if (method === 'sendMessageDraft') {
      return new Response(JSON.stringify({ ok: false, description: 'Topics disabled' }), {
        status: 400,
      });
    }
    return new Response(
      JSON.stringify({
        ok: true,
        result: { message_id: calls.length, photo: [{ file_id: 'fid-1', width: 800, height: 600 }] },
      }),
      { status: 200 },
    );
  }) as typeof fetch;

  try {
    const tg = new TelegramClient('tok', 'https://example.com/cards', store);

    // 1. /start sends welcome card with colored Reply Keyboard
    await handleTelegramUpdate(
      {
        update_id: 1,
        message: { message_id: 1, chat: { id: 77, type: 'private' }, text: '/start' },
      },
      store,
      tg,
      { pacingDelayMs: 0 },
    );

    const welcomePhoto = calls.find((c) => c.method === 'sendPhoto');
    assert.ok(welcomePhoto, 'Should send cover card photo');
    const rm = welcomePhoto.body.reply_markup as { keyboard: Array<Array<{ text: string; style?: string }>> };
    assert.ok(Array.isArray(rm.keyboard), 'Should use ReplyKeyboardMarkup, not inline_keyboard');
    assert.equal(rm.keyboard[0][0].style, 'success');

    // 2. Tapping the Reply Keyboard button starts the descent
    await handleTelegramUpdate(
      {
        update_id: 2,
        message: {
          message_id: 2,
          chat: { id: 77, type: 'private' },
          text: rm.keyboard[0][0].text,
        },
      },
      store,
      tg,
      { pacingDelayMs: 0 },
    );

    const saved = await store.getPlayer('77');
    assert.equal(saved?.nodeId, 'descent_intro');
    assert.ok(saved?.activeButtons && saved.activeButtons.length >= 3);

    // 3. Tapping first colored choice advances to airlock_entry
    await handleTelegramUpdate(
      {
        update_id: 3,
        message: {
          message_id: 3,
          chat: { id: 77, type: 'private' },
          text: saved!.activeButtons![0].label,
        },
      },
      store,
      tg,
      { pacingDelayMs: 0 },
    );
    assert.equal((await store.getPlayer('77'))?.nodeId, 'airlock_entry');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('full playthrough unlocks Orlova, Black Box, Leviathan calm, and True Ending', async () => {
  const store = new MemoryGameStore();
  let state = createNewPlayer('play-1', 'kathir', 1);

  state = chooseOption(state, 0).state; // active sonar -> sonar_lure
  assert.equal(state.nodeId, 'airlock_entry');
  assert.ok(state.items.includes('sonar_lure'));

  state = chooseOption(state, 1).state; // combat_glass_leech
  const fight1 = executeCombatTactic(state, 'flare', () => 0.5);
  state = fight1.state;
  assert.equal(fight1.combatReport?.outcome, 'VICTORY');
  assert.ok(state.items.includes('pressure_seal'));

  state = chooseOption(state, 0).state; // medbay_entry
  state = chooseOption(state, 0).state; // medbay_saved
  assert.ok(state.flags.includes('orlova_saved'));
  assert.ok(state.items.includes('hadal_keycard'));
  state = chooseOption(state, 0).state; // hub

  state = chooseOption(state, 1).state; // comms_entry
  state = chooseOption(state, 0).state; // combat_siphonophore
  const fight2 = executeCombatTactic(state, 'drift', () => 0.5);
  state = fight2.state;
  assert.ok(state.items.includes('black_box'));
  state = chooseOption(state, 0).state; // hub

  const hatchIdx = renderNodeCard(STORY_NODES[state.nodeId], state, {
    endings: [],
    monsters: [],
    relics: [],
  }).options.findIndex((o) => o.label.includes('Floor Hatch'));
  assert.ok(hatchIdx >= 0, 'Floor Hatch should unlock after 2 wings');

  state = chooseOption(state, hatchIdx).state; // floor_hatch
  state = chooseOption(state, 1).state; // top up + combat_leviathan
  const boss = executeCombatTactic(state, 'resonate', () => 0.5);
  state = boss.state;
  assert.ok(state.flags.includes('leviathan_calmed'));

  state = chooseOption(state, 0).state; // ending_covenant
  assert.equal(state.nodeId, 'ending_covenant');

  await store.savePlayer(state);
  await store.addUnlock(state.chatId, 'ending', 'ending_covenant');
  const unlocks = await store.getUnlocks(state.chatId);
  assert.ok(renderStatusHtml(state, unlocks).includes('Orlova'));
  assert.ok(renderCodexHtml(unlocks).includes('Harmonic Covenant'));
});

test('HTML escaping safely converts bold and italic markers without breaking angle brackets', () => {
  const safe = toSafeTelegramHtml('Alert <hull> & **critical** *signal*');
  assert.equal(safe, 'Alert &lt;hull&gt; &amp; <b>critical</b> <i>signal</i>');
});
