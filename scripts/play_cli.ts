import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import { STORY_NODES } from '../src/data/story.ts';
import {
  chooseOption,
  createNewPlayer,
  executeCombatTactic,
  formatCombatSummaryHtml,
  renderCodexHtml,
  renderNodeCard,
  renderStatusHtml,
} from '../src/engine/game.ts';
import { MemoryGameStore } from '../src/engine/store.ts';

function stripHtml(html: string): string {
  return html
    .replace(/<[^>]+>/g, '')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&amp;', '&');
}

async function main() {
  const rl = readline.createInterface({ input, output });
  const store = new MemoryGameStore();
  const chatId = 'cli-player';
  let state = createNewPlayer(chatId, 'Diver', 1);
  await store.savePlayer(state);
  for (const item of state.items) await store.addUnlock(chatId, 'relic', item);

  console.log('\n=== HADAL-9: THE SUNKEN SIGNAL (Local CLI Playtest) ===\n');

  while (true) {
    const unlocks = await store.getUnlocks(chatId);
    const node = STORY_NODES[state.nodeId];
    const card = renderNodeCard(node, state, unlocks);

    console.log(`\n[CARD: ${card.cardKey}.jpg]`);
    console.log(stripHtml(card.captionHtml));
    console.log('');

    const choices = card.options.filter((o) => o.action !== 'act:status' && o.action !== 'act:codex');
    choices.forEach((btn, idx) => {
      const color = btn.style ? ` [${btn.style.toUpperCase()}]` : '';
      console.log(`  [${idx + 1}] ${btn.label}${color}`);
    });
    console.log('  [s] Status   [c] Codex   [q] Quit');

    const raw = (await rl.question('\n> Choose: ')).trim().toLowerCase();
    if (raw === 'q') break;
    if (raw === 's') {
      console.log('\n' + stripHtml(renderStatusHtml(state, await store.getUnlocks(chatId))));
      continue;
    }
    if (raw === 'c') {
      console.log('\n' + stripHtml(renderCodexHtml(await store.getUnlocks(chatId))));
      continue;
    }

    const pick = Number.parseInt(raw, 10) - 1;
    const btn = choices[pick];
    if (!btn) {
      console.log('Invalid selection.');
      continue;
    }

    if (btn.action === 'act:restart') {
      state = createNewPlayer(chatId, 'Diver', state.runCount + 1);
      await store.savePlayer(state);
      for (const item of state.items) await store.addUnlock(chatId, 'relic', item);
      continue;
    }

    if (btn.action === 'act:codex') {
      console.log('\n' + stripHtml(renderCodexHtml(await store.getUnlocks(chatId))));
      continue;
    }

    if (btn.action.startsWith('ch:')) {
      const out = chooseOption(state, Number.parseInt(btn.action.slice(3), 10));
      state = out.state;
      await store.savePlayer(state);
      for (const u of out.unlocked) await store.addUnlock(chatId, u.kind, u.itemId);
      if (out.preludeText) console.log(`\n... ${out.preludeText}`);
    } else if (btn.action.startsWith('tac:')) {
      const out = executeCombatTactic(state, btn.action.slice(4));
      state = out.state;
      await store.savePlayer(state);
      for (const u of out.unlocked) await store.addUnlock(chatId, u.kind, u.itemId);
      if (out.combatReport) {
        console.log('\n--- AUTO-COMBAT LOG ---');
        console.log(stripHtml(formatCombatSummaryHtml(out.combatReport)));
        console.log('-----------------------');
      }
      if (out.preludeText) console.log(`\n... ${out.preludeText}`);
    }
  }

  rl.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
