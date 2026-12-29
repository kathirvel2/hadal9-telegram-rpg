import { ENDINGS, ITEMS, MONSTERS, TOTAL_ENDINGS, TOTAL_MONSTERS, TOTAL_RELICS } from '../data/catalog.js';
import { START_NODE_ID, STORY_NODES } from '../data/story.js';
             
                  
               
              
            
              
            
                
                          
import { getAvailableTactics, resolveAutoCombat,            } from './combat.js';

function clampStat(val        )         {
  return Math.max(0, Math.min(100, Math.round(val)));
}

export function createNewPlayer(chatId        , username                = null, runCount = 1)              {
  const startNode = STORY_NODES[START_NODE_ID];
  const state              = {
    chatId,
    username,
    nodeId: START_NODE_ID,
    oxygen: 100,
    hull: 100,
    clarity: 90,
    flags: [],
    items: [],
    visited: [START_NODE_ID],
    wingCount: 0,
    lastCombat: null,
    runCount,
    updatedAt: Date.now(),
  };

  if (startNode.onEnterItem) addUnique(state.items, startNode.onEnterItem);
  if (startNode.onEnterFlag) addUnique(state.flags, startNode.onEnterFlag);
  if (startNode.onEnterDelta) applyDelta(state, startNode.onEnterDelta);
  return state;
}

function addUnique(list          , value        )       {
  if (!list.includes(value)) list.push(value);
}

export function applyDelta(state             , delta           )       {
  if (typeof delta.oxygen === 'number') state.oxygen = clampStat(state.oxygen + delta.oxygen);
  if (typeof delta.hull === 'number') state.hull = clampStat(state.hull + delta.hull);
  if (typeof delta.clarity === 'number') state.clarity = clampStat(state.clarity + delta.clarity);
}

export function formatDeltaLine(delta           )         {
  const parts           = [];
  if (delta.oxygen) parts.push(`O2 ${delta.oxygen > 0 ? '+' : ''}${delta.oxygen}`);
  if (delta.hull) parts.push(`Hull ${delta.hull > 0 ? '+' : ''}${delta.hull}`);
  if (delta.clarity) parts.push(`Clarity ${delta.clarity > 0 ? '+' : ''}${delta.clarity}`);
  return parts.join(' | ');
}

export function meetsCondition(state             , cond                  )          {
  if (!cond) return true;
  if (cond.requiresItem && !state.items.includes(cond.requiresItem)) return false;
  if (cond.requiresFlag && !state.flags.includes(cond.requiresFlag)) return false;
  if (cond.hideIfFlag && state.flags.includes(cond.hideIfFlag)) return false;
  if (typeof cond.minOxygen === 'number' && state.oxygen < cond.minOxygen) return false;
  if (typeof cond.minHull === 'number' && state.hull < cond.minHull) return false;
  if (typeof cond.minClarity === 'number' && state.clarity < cond.minClarity) return false;
  if (typeof cond.maxClarity === 'number' && state.clarity > cond.maxClarity) return false;
  if (typeof cond.minWings === 'number' && state.wingCount < cond.minWings) return false;
  return true;
}

export function getVisibleChoices(node           , state             )                {
  if (!node.choices) return [];
  return node.choices.filter((c) => meetsCondition(state, c.condition));
}

                             
                     
                  
                       
                              
                                                                            
 

function enterNode(state             , nextNodeId        )             {
  const unlocked                         = [];
  const nextNode = STORY_NODES[nextNodeId];
  if (!nextNode) {
    throw new Error(`Unknown story node: ${nextNodeId}`);
  }

  const firstVisit = !state.visited.includes(nextNode.id);
  state.nodeId = nextNode.id;
  addUnique(state.visited, nextNode.id);

  if (firstVisit) {
    if (nextNode.onEnterDelta) applyDelta(state, nextNode.onEnterDelta);
    if (nextNode.onEnterItem) {
      addUnique(state.items, nextNode.onEnterItem);
      unlocked.push({ kind: 'relic', itemId: nextNode.onEnterItem });
    }
    if (nextNode.onEnterFlag) addUnique(state.flags, nextNode.onEnterFlag);
  }

  if (nextNode.monsterId) {
    unlocked.push({ kind: 'monster', itemId: nextNode.monsterId });
  }

  if (state.oxygen <= 0 || state.hull <= 0) {
    const defeatNode = STORY_NODES['ending_defeat'];
    state.nodeId = defeatNode.id;
    addUnique(state.visited, defeatNode.id);
    unlocked.push({ kind: 'ending', itemId: defeatNode.endingId ?? 'ending_defeat' });
    state.updatedAt = Date.now();
    return { state, node: defeatNode, unlocked };
  }

  if (nextNode.endingId) {
    unlocked.push({ kind: 'ending', itemId: nextNode.endingId });
  }

  state.updatedAt = Date.now();
  return { state, node: nextNode, preludeText: nextNode.prelude, unlocked };
}

export function chooseOption(state             , visibleIndex        )             {
  const current = STORY_NODES[state.nodeId];
  const visible = getVisibleChoices(current, state);
  const choice = visible[visibleIndex];
  if (!choice) {
    throw new Error(`Invalid choice index ${visibleIndex} at node ${state.nodeId}`);
  }

  const unlocked                         = [];
  if (choice.delta) applyDelta(state, choice.delta);
  if (choice.addItem) {
    addUnique(state.items, choice.addItem);
    unlocked.push({ kind: 'relic', itemId: choice.addItem });
  }
  if (choice.removeItem) {
    state.items = state.items.filter((i) => i !== choice.removeItem);
  }
  if (choice.addFlag) addUnique(state.flags, choice.addFlag);
  if (choice.incrementWing) state.wingCount += 1;

  const out = enterNode(state, choice.nextNodeId);
  return {
    ...out,
    preludeText: choice.preludeText ?? out.preludeText,
    unlocked: [...unlocked, ...out.unlocked],
  };
}

export function executeCombatTactic(
  state             ,
  tacticId        ,
  rng        = Math.random,
)             {
  const current = STORY_NODES[state.nodeId];
  if (!current.monsterId || !current.afterCombatNext) {
    throw new Error(`Node ${state.nodeId} is not a combat encounter`);
  }

  const { record, calmedBoss } = resolveAutoCombat(current.monsterId, tacticId, state, rng);
  applyDelta(state, record.delta);
  state.lastCombat = record;

  const unlocked                         = [{ kind: 'monster', itemId: current.monsterId }];
  if (record.lootItemId) {
    addUnique(state.items, record.lootItemId);
    unlocked.push({ kind: 'relic', itemId: record.lootItemId });
  }
  if (calmedBoss) {
    addUnique(state.flags, 'leviathan_calmed');
  }

  const nextId =
    record.outcome === 'DEFEAT'
      ? current.afterCombatNext.defeat
      : record.outcome === 'VICTORY'
        ? current.afterCombatNext.victory
        : current.afterCombatNext.narrowEscape;

  const out = enterNode(state, nextId);
  return {
    ...out,
    combatReport: record,
    unlocked: [...unlocked, ...out.unlocked],
  };
}

export function formatHudBar(state             )         {
  return `O2: ${state.oxygen}%  |  Hull: ${state.hull}%  |  Clarity: ${state.clarity}%`;
}

export function formatCombatSummaryText(record              )         {
  const header =
    record.outcome === 'VICTORY'
      ? `VICTORY — ${record.monsterName}`
      : record.outcome === 'NARROW_ESCAPE'
        ? `NARROW ESCAPE — ${record.monsterName}`
        : `HULL BREACH — ${record.monsterName}`;

  const lines = [header, `Tactic: ${record.tacticLabel}`, ''];
  for (const round of record.rounds) lines.push(`• ${round}`);

  if (record.relicProcs.length > 0) {
    lines.push('');
    for (const proc of record.relicProcs) lines.push(`+ ${proc}`);
  }

  const deltaText = formatDeltaLine(record.delta);
  if (deltaText) {
    lines.push('', `Impact: ${deltaText}`);
  }

  if (record.lootItemId && ITEMS[record.lootItemId]) {
    lines.push(`Loot Found: ${ITEMS[record.lootItemId].name}`);
  }

  return lines.join('\n');
}

                               
                  
                  
                                                                 
 

function trimCaption(text        , max = 1000)         {
  if (text.length <= max) return text;
  return `${text.slice(0, max - 3)}...`;
}

export function renderNodeCard(
  node           ,
  state             ,
  unlocks               ,
)               {
  if (node.endingId && ENDINGS[node.endingId]) {
    const ending = ENDINGS[node.endingId];
    const unlockedCount = new Set([...unlocks.endings, ending.id]).size;
    const caption = trimCaption(
      [
        `${ending.code}  •  ${ending.tier}`,
        ending.title.toUpperCase(),
        '',
        ending.epilogue,
        '',
        `Final Vitals — ${formatHudBar(state)}`,
        `Endings Unlocked: ${unlockedCount}/${TOTAL_ENDINGS}  |  Run #${state.runCount}`,
      ].join('\n'),
    );

    return {
      cardKey: ending.cardKey,
      caption,
      buttons: [
        [{ text: 'Dive Again (New Run)', callback_data: 'act:restart' }],
        [{ text: `View Codex (${unlockedCount}/${TOTAL_ENDINGS})`, callback_data: 'act:codex' }],
      ],
    };
  }

  if (node.monsterId && MONSTERS[node.monsterId]) {
    const monster = MONSTERS[node.monsterId];
    const tactics = getAvailableTactics(monster, state);
    const caption = trimCaption(
      [
        `${node.chapter}`,
        `${monster.name.toUpperCase()}  •  Threat ${'★'.repeat(monster.threat)}`,
        '',
        node.body,
        '',
        `Hint: ${monster.weakHint}`,
        '',
        formatHudBar(state),
      ].join('\n'),
    );

    const buttons = tactics.map((t) => [
      { text: `${t.label} (${t.shortDesc})`, callback_data: `tac:${t.id}` },
    ]);

    return {
      cardKey: monster.cardKey,
      caption,
      buttons,
    };
  }

  const visible = getVisibleChoices(node, state);
  const caption = trimCaption(
    [
      node.chapter,
      node.title.toUpperCase(),
      '',
      node.body,
      '',
      formatHudBar(state),
    ].join('\n'),
  );

  const buttons = visible.map((choice, idx) => [
    { text: choice.label, callback_data: `ch:${idx}` },
  ]);

  return {
    cardKey: node.cardKey,
    caption,
    buttons,
  };
}

export function renderStatusText(state             , unlocks               )         {
  const itemLines =
    state.items.length > 0
      ? state.items.map((id) => `• ${ITEMS[id]?.name ?? id}`).join('\n')
      : '• None yet';

  const allyLine = state.flags.includes('orlova_saved')
    ? 'Dr. Nadia Orlova (Alive & Assisting)'
    : state.flags.includes('orlova_left')
      ? 'None (Medbay diverted)'
      : 'Unknown';

  return [
    `PELAGOS-II STATUS  •  Run #${state.runCount}`,
    formatHudBar(state),
    `Current Node: ${STORY_NODES[state.nodeId]?.title ?? state.nodeId}`,
    `Wings Explored: ${state.wingCount}/3`,
    `Ally: ${allyLine}`,
    '',
    'Relics & Gear:',
    itemLines,
    '',
    `Codex Progress: Endings ${unlocks.endings.length}/${TOTAL_ENDINGS} | Monsters ${unlocks.monsters.length}/${TOTAL_MONSTERS} | Relics ${unlocks.relics.length}/${TOTAL_RELICS}`,
  ].join('\n');
}

export function renderCodexText(unlocks               )         {
  const endingLines = Object.values(ENDINGS).map((e) =>
    unlocks.endings.includes(e.id)
      ? `• [✓] ${e.title} (${e.tier})`
      : `• [?] ??? (${e.tier})`,
  );

  const monsterLines = Object.values(MONSTERS).map((m) =>
    unlocks.monsters.includes(m.id) ? `• [✓] ${m.name}` : '• [?] Undiscovered',
  );

  const relicLines = Object.values(ITEMS).map((r) =>
    unlocks.relics.includes(r.id) ? `• [✓] ${r.name} — ${r.rarity}` : '• [?] Undiscovered',
  );

  return [
    'HADAL-9 ARCHIVE CODEX',
    '',
    `ENDINGS (${unlocks.endings.length}/${TOTAL_ENDINGS})`,
    ...endingLines,
    '',
    `BESTIARY (${unlocks.monsters.length}/${TOTAL_MONSTERS})`,
    ...monsterLines,
    '',
    `RELICS (${unlocks.relics.length}/${TOTAL_RELICS})`,
    ...relicLines,
  ].join('\n');
}


//# sourceURL=/home/antigravity/hadal9-telegram-rpg/src/engine/game.ts