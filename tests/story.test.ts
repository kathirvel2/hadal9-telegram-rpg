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
  renderCodexText,
  renderNodeCard,
  renderStatusText,
} from '../src/engine/game.ts';
import { MemoryGameStore } from '../src/engine/store.ts';
import { toSafeTelegramHtml } from '../src/telegram/api.ts';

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

test('all rendered Telegram photo captions fit within 1024-char limit', () => {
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
    assert.ok(
      card.caption.length <= 1024,
      `Caption too long (${card.caption.length}) on node '${node.id}'`,
    );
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

test('full playthrough unlocks Orlova, Black Box, Leviathan calm, and True Ending', async () => {
  const store = new MemoryGameStore();
  let state = createNewPlayer('play-1', 'kathir', 1);

  // Prologue: active sonar -> gets sonar_lure
  state = chooseOption(state, 0).state;
  assert.equal(state.nodeId, 'airlock_entry');
  assert.ok(state.items.includes('sonar_lure'));

  // Airlock -> combat_glass_leech
  state = chooseOption(state, 1).state;
  assert.equal(state.nodeId, 'combat_glass_leech');

  // Auto-combat: Magnesium Flare
  const fight1 = executeCombatTactic(state, 'flare', () => 0.5);
  state = fight1.state;
  assert.equal(fight1.combatReport?.outcome, 'VICTORY');
  assert.ok(state.items.includes('pressure_seal'));

  // Hub -> Medbay -> Save Orlova
  state = chooseOption(state, 0).state; // medbay_entry
  state = chooseOption(state, 0).state; // medbay_saved
  assert.ok(state.flags.includes('orlova_saved'));
  assert.ok(state.items.includes('hadal_keycard'));
  state = chooseOption(state, 0).state; // back to hub

  // Hub -> Comms Dome -> Siphonophore -> Black Box
  state = chooseOption(state, 1).state; // comms_entry (medbay hidden)
  state = chooseOption(state, 0).state; // combat_siphonophore
  const fight2 = executeCombatTactic(state, 'drift', () => 0.5);
  state = fight2.state;
  assert.ok(state.items.includes('black_box'));
  state = chooseOption(state, 0).state; // back to hub

  // Hub -> Floor Hatch (now 2 wings explored!)
  const hatchIdx = renderNodeCard(STORY_NODES[state.nodeId], state, {
    endings: [],
    monsters: [],
    relics: [],
  }).buttons.findIndex((row) => row[0].text.includes('Floor Hatch'));
  assert.ok(hatchIdx >= 0, 'Floor Hatch should unlock after 2 wings');

  state = chooseOption(state, hatchIdx).state; // floor_hatch
  state = chooseOption(state, 1).state; // top up + combat_leviathan
  const boss = executeCombatTactic(state, 'resonate', () => 0.5);
  state = boss.state;
  assert.ok(state.flags.includes('leviathan_calmed'));

  // Finale -> Harmonic Covenant True Ending
  state = chooseOption(state, 0).state;
  assert.equal(state.nodeId, 'ending_covenant');

  await store.savePlayer(state);
  await store.addUnlock(state.chatId, 'ending', 'ending_covenant');
  const unlocks = await store.getUnlocks(state.chatId);
  assert.ok(renderStatusText(state, unlocks).includes('Orlova'));
  assert.ok(renderCodexText(unlocks).includes('Harmonic Covenant'));
});

test('HTML escaping safely converts italic markers without breaking angle brackets', () => {
  const safe = toSafeTelegramHtml('Alert <hull> & *signal*');
  assert.equal(safe, 'Alert &lt;hull&gt; &amp; <i>signal</i>');
});
