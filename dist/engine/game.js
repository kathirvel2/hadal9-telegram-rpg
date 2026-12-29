import { ENDINGS, ITEMS, MONSTERS, TOTAL_ENDINGS, TOTAL_MONSTERS, TOTAL_RELICS } from '../data/catalog.js';
import { START_NODE_ID, STORY_NODES } from '../data/story.js';
             
                  
               
                 
              
            
              
            
                
                          
import { getAvailableTactics, resolveAutoCombat,            } from './combat.js';

function clampStat(val        )         {
  return Math.max(0, Math.min(100, Math.round(val)));
}

export function escapeHtml(raw        )         {
  return raw
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

/**
 * Formats story text safely as Telegram HTML, converting **bold** and *italic*
 * after escaping any raw angle brackets or ampersands.
 */
export function formatLoreText(raw        )         {
  let out = escapeHtml(raw);
  out = out.replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>');
  out = out.replace(/\*([^*\n]+)\*/g, '<i>$1</i>');
  return out;
}

export function miniBar(value        )         {
  const filled = Math.max(0, Math.min(4, Math.round((value / 100) * 4)));
  return `${'▓'.repeat(filled)}${'░'.repeat(4 - filled)}`;
}

export function formatHudBar(state             )         {
  return `<code>O₂ ${miniBar(state.oxygen)} ${state.oxygen}% │ HULL ${miniBar(state.hull)} ${state.hull}% │ CLR ${miniBar(state.clarity)} ${state.clarity}%</code>`;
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
    activeButtons: [],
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
  if (delta.oxygen) parts.push(`O₂ ${delta.oxygen > 0 ? '+' : ''}${delta.oxygen}%`);
  if (delta.hull) parts.push(`Hull ${delta.hull > 0 ? '+' : ''}${delta.hull}%`);
  if (delta.clarity) parts.push(`Clarity ${delta.clarity > 0 ? '+' : ''}${delta.clarity}%`);
  return parts.join('  •  ');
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

/**
 * Strips HTML tags to measure visible character length against Telegram's caption limit.
 */
export function visibleLength(html        )         {
  return html
    .replace(/<[^>]+>/g, '')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&amp;', '&').length;
}

export function formatCombatSummaryHtml(record              )         {
  const badge =
    record.outcome === 'VICTORY'
      ? '🏆 <b>ENCOUNTER CLEARED</b>'
      : record.outcome === 'NARROW_ESCAPE'
        ? '⚠️ <b>NARROW ESCAPE</b>'
        : '💀 <b>HULL COMPROMISED</b>';

  const roundLines = record.rounds.map((r) => `• ${escapeHtml(r)}`).join('\n');
  const relicBlock =
    record.relicProcs.length > 0
      ? `\n\n<b>Relic &amp; Ally Sync</b>\n${record.relicProcs.map((p) => `✦ ${escapeHtml(p)}`).join('\n')}`
      : '';

  const deltaText = formatDeltaLine(record.delta);
  const lootLine =
    record.lootItemId && ITEMS[record.lootItemId]
      ? `\n🎁 <b>Recovered:</b> ${escapeHtml(ITEMS[record.lootItemId].name)}`
      : '';

  return [
    `${badge}  —  <i>${escapeHtml(record.monsterName)}</i>`,
    `<code>Tactic: ${escapeHtml(record.tacticLabel)}</code>`,
    '',
    `<blockquote expandable>${roundLines}${relicBlock}</blockquote>`,
    deltaText ? `<code>${escapeHtml(deltaText)}</code>` : '',
    lootLine.trim(),
  ]
    .filter(Boolean)
    .join('\n');
}

                               
                  
                                                                                     
                      
                                                                              
                                   
                                                                                    
                            
 

export const UTILITY_ROW                   = [
  { label: '📊 Status', action: 'act:status' },
  { label: '📖 Codex', action: 'act:codex' },
];

export function renderNodeCard(
  node           ,
  state             ,
  unlocks               ,
)               {
  if (node.endingId && ENDINGS[node.endingId]) {
    const ending = ENDINGS[node.endingId];
    const unlockedCount = new Set([...unlocks.endings, ending.id]).size;

    const captionHtml = [
      `<b>${ending.icon} ${escapeHtml(ending.code)}  •  ${escapeHtml(ending.tier)}</b>`,
      `<b>${escapeHtml(ending.title.toUpperCase())}</b>`,
      '',
      `<blockquote>${formatLoreText(ending.epilogue)}</blockquote>`,
      '',
      formatHudBar(state),
      `<i>Endings Unlocked: ${unlockedCount}/${TOTAL_ENDINGS}  •  Run #${state.runCount}</i>`,
    ].join('\n');

    const options                   = [
      { label: '🔄 Dive Again (New Run)', action: 'act:restart', style: 'success' },
      { label: `📖 Archive Codex (${unlockedCount}/${TOTAL_ENDINGS})`, action: 'act:codex', style: 'primary' },
    ];

    return {
      cardKey: ending.cardKey,
      captionHtml,
      keyboardRows: options.map((o) => [o]),
      options,
    };
  }

  if (node.monsterId && MONSTERS[node.monsterId]) {
    const monster = MONSTERS[node.monsterId];
    const tactics = getAvailableTactics(monster, state);

    const parts = [
      `<b>${escapeHtml(node.chapter)}</b>`,
      `⚠️ <b>${escapeHtml(monster.name.toUpperCase())}</b>  <code>${'★'.repeat(monster.threat)}</code>`,
      '',
      formatLoreText(node.body),
    ];

    if (node.loreQuote) {
      parts.push('', `<blockquote>${escapeHtml(node.loreQuote)}</blockquote>`);
    }

    parts.push('', `<tg-spoiler>💡 ${escapeHtml(monster.weakHint)}</tg-spoiler>`, '', formatHudBar(state));

    const options                   = tactics.map((t) => ({
      label: `${t.label} · ${t.shortDesc}`,
      action: `tac:${t.id}`,
      style: t.style,
    }));

    return {
      cardKey: monster.cardKey,
      captionHtml: parts.join('\n'),
      keyboardRows: [...options.map((o) => [o]), UTILITY_ROW],
      options: [...options, ...UTILITY_ROW],
    };
  }

  const visible = getVisibleChoices(node, state);
  const parts = [
    `<b>${escapeHtml(node.chapter)}</b>`,
    `<b>${escapeHtml(node.title.toUpperCase())}</b>`,
    '',
    formatLoreText(node.body),
  ];

  if (node.loreQuote) {
    parts.push('', `<blockquote>${escapeHtml(node.loreQuote)}</blockquote>`);
  }

  if (node.spoilerHint) {
    parts.push('', `<tg-spoiler>▸ ${escapeHtml(node.spoilerHint)}</tg-spoiler>`);
  }

  parts.push('', formatHudBar(state));

  const options                   = visible.map((choice, idx) => ({
    label: choice.label,
    action: `ch:${idx}`,
    style: choice.style,
  }));

  return {
    cardKey: node.cardKey,
    captionHtml: parts.join('\n'),
    keyboardRows: [...options.map((o) => [o]), UTILITY_ROW],
    options: [...options, ...UTILITY_ROW],
  };
}

export function renderStatusHtml(state             , unlocks               )         {
  const itemLines =
    state.items.length > 0
      ? state.items.map((id) => `• <b>${escapeHtml(ITEMS[id]?.name ?? id)}</b> — <i>${escapeHtml(ITEMS[id]?.rarity ?? '')}</i>`).join('\n')
      : '• <i>No relics recovered yet</i>';

  const allyLine = state.flags.includes('orlova_saved')
    ? '🟢 Dr. Nadia Orlova <i>(Alive &amp; Assisting)</i>'
    : state.flags.includes('orlova_left')
      ? '🔴 None <i>(Medbay power diverted)</i>'
      : '⚪ Unknown';

  return [
    `<b>📊 PELAGOS-II TELEMETRY</b>  •  <code>Run #${state.runCount}</code>`,
    formatHudBar(state),
    '',
    `<b>Sector:</b> ${escapeHtml(STORY_NODES[state.nodeId]?.title ?? state.nodeId)}`,
    `<b>Wings Checked:</b> <code>${state.wingCount}/3</code>`,
    `<b>Companion:</b> ${allyLine}`,
    '',
    `<blockquote expandable><b>Recovered Gear &amp; Relics</b>\n${itemLines}</blockquote>`,
    '',
    `<code>Endings ${unlocks.endings.length}/${TOTAL_ENDINGS} │ Bestiary ${unlocks.monsters.length}/${TOTAL_MONSTERS} │ Relics ${unlocks.relics.length}/${TOTAL_RELICS}</code>`,
  ].join('\n');
}

export function renderCodexHtml(unlocks               )         {
  const endingLines = Object.values(ENDINGS).map((e) =>
    unlocks.endings.includes(e.id)
      ? `• ${e.icon} <b>${escapeHtml(e.title)}</b> <i>(${escapeHtml(e.tier)})</i>`
      : `• ❔ <tg-spoiler>Undiscovered — ${escapeHtml(e.tier)}</tg-spoiler>`,
  );

  const monsterLines = Object.values(MONSTERS).map((m) =>
    unlocks.monsters.includes(m.id)
      ? `• ✅ <b>${escapeHtml(m.name)}</b>`
      : '• ❔ <i>Unregistered contact</i>',
  );

  const relicLines = Object.values(ITEMS).map((r) =>
    unlocks.relics.includes(r.id)
      ? `• ✅ <b>${escapeHtml(r.name)}</b> — <i>${escapeHtml(r.rarity)}</i>`
      : '• ❔ <i>Unrecovered relic</i>',
  );

  return [
    '<b>📖 HADAL-9 ARCHIVE CODEX</b>',
    '<i>Recovered records persist across every dive.</i>',
    '',
    `<blockquote expandable><b>ENDINGS (${unlocks.endings.length}/${TOTAL_ENDINGS})</b>\n${endingLines.join('\n')}</blockquote>`,
    `<blockquote expandable><b>BESTIARY (${unlocks.monsters.length}/${TOTAL_MONSTERS})</b>\n${monsterLines.join('\n')}</blockquote>`,
    `<blockquote expandable><b>RELICS (${unlocks.relics.length}/${TOTAL_RELICS})</b>\n${relicLines.join('\n')}</blockquote>`,
  ].join('\n');
}


//# sourceURL=/home/antigravity/hadal9-telegram-rpg/src/engine/game.ts