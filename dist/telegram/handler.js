import { STORY_NODES } from '../data/story.js';
                                                                    
import {
  chooseOption,
  createNewPlayer,
  escapeHtml,
  executeCombatTactic,
  formatCombatSummaryHtml,
  renderCodexHtml,
  renderNodeCard,
  renderStatusHtml,
                  
} from '../engine/game.js';
                                                    
import { buildReplyKeyboard,                     } from './api.js';

                                 
                     
             
                       
                                       
                                                                  
                  
    
                    
               
                                                                 
                                                           
                  
    
 

                                 
                         
 

function sleep(ms        )                {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function applyUnlocks(
  store           ,
  chatId        ,
  unlocked                        ,
)                {
  for (const entry of unlocked) {
    await store.addUnlock(chatId, entry.kind, entry.itemId);
  }
}

/**
 * Plays a dramatic live transmission beat via `sendMessageDraft` (Bot API 9.5+ AI streaming)
 * when available, otherwise falls back seamlessly to `sendChatAction('typing')` + brief pause.
 */
async function playTransmissionBeat(
  tg                ,
  chatId        ,
  text        ,
  draftSeed        ,
  delayMs        ,
)                {
  const streamed =
    delayMs > 0
      ? await tg.streamDraft(chatId, text, draftSeed, Math.min(280, Math.round(delayMs / 3)))
      : false;

  if (!streamed) {
    await tg.sendTyping(chatId);
    await sleep(Math.min(delayMs, 850));
    await tg.sendHtmlMessage(chatId, `<blockquote><i>${escapeHtml(text.replaceAll('*', ''))}</i></blockquote>`);
    return;
  }

  // Persist the completed transmission cleanly before sending the photo card
  await sleep(180);
  await tg.sendHtmlMessage(chatId, `<blockquote><i>${escapeHtml(text.replaceAll('*', ''))}</i></blockquote>`);
}

async function sendPacedScene(
  tg                ,
  store           ,
  chatId        ,
  state             ,
  opts                ,
  extra                                                                    ,
)                {
  const delay = opts.pacingDelayMs ?? 800;
  const seed = extra?.draftSeed ?? Math.max(1, (state.updatedAt % 100000) || 1);

  if (extra?.combatHtml) {
    await tg.sendTyping(chatId);
    await sleep(Math.min(delay, 750));
    await tg.sendHtmlMessage(chatId, extra.combatHtml);
  }

  if (extra?.preludeText) {
    await playTransmissionBeat(tg, chatId, extra.preludeText, seed, delay);
  }

  await tg.sendTyping(chatId);
  await sleep(Math.min(delay, 600));

  const unlocks = await store.getUnlocks(chatId);
  const node = STORY_NODES[state.nodeId];
  const card = renderNodeCard(node, state, unlocks);

  // Persist current Reply Keyboard buttons so tapping text routes accurately
  state.activeButtons = card.options;
  await store.savePlayer(state);

  const keyboard = buildReplyKeyboard(
    card.keyboardRows,
    node.monsterId ? 'Choose your combat tactic...' : 'Choose your next action...',
  );

  await tg.sendCardPhotoHtml(chatId, card.cardKey, card.captionHtml, keyboard);
}

async function sendWelcomeCard(
  tg                ,
  store           ,
  chatId        ,
  existing                    ,
  delayMs        ,
)                {
  const unlocks = await store.getUnlocks(chatId);

  await tg.sendTyping(chatId);
  await sleep(Math.min(delayMs, 550));

  const captionHtml = [
    '<b>HADAL-9  •  THE SUNKEN SIGNAL</b>',
    '<i>A Deep-Ocean Story RPG</i>',
    '',
    '<blockquote>"YEAR 2143 — DEPTH 9,840m.\nStation HADAL-9 transmitted four words and vanished:\n<b>The floor isn’t rock.</b>"</blockquote>',
    '',
    'Every choice leaves a mark. Every relic turns the tide beneath.',
    `<code>Endings ${unlocks.endings.length}/6 │ Monsters ${unlocks.monsters.length}/4 │ Relics ${unlocks.relics.length}/7</code>`,
  ].join('\n');

  const options                   = existing
    ? [
        { label: '▶️ Continue Current Dive', action: 'act:continue', style: 'success' },
        { label: '🔄 Start New Dive', action: 'act:restart', style: 'primary' },
        { label: '📖 Archive Codex', action: 'act:codex' },
      ]
    : [
        { label: '🌊 Begin Descent (9,840m)', action: 'act:new', style: 'success' },
        { label: '📖 Archive Codex', action: 'act:codex', style: 'primary' },
      ];

  if (existing) {
    existing.activeButtons = options;
    await store.savePlayer(existing);
  }

  await tg.sendCardPhotoHtml(
    chatId,
    'cover_hadal9',
    captionHtml,
    buildReplyKeyboard(
      options.map((o) => [o]),
      'Tap Begin Descent to dive...',
    ),
  );
}

function matchKeyboardAction(text        , state                    )                {
  const trimmed = text.trim();
  const lower = trimmed.toLowerCase();

  // Direct global button aliases (work even if state was reset)
  if (lower.includes('begin descent') || lower === 'new dive') return 'act:new';
  if (lower.includes('continue current dive') || lower.includes('resume')) return 'act:continue';
  if (lower.includes('dive again') || lower.includes('start new dive')) return 'act:restart';
  if (lower === '📊 status' || lower === 'status') return 'act:status';
  if (lower === '📖 codex' || lower.includes('archive codex') || lower === 'codex') return 'act:codex';

  if (!state?.activeButtons?.length) return null;

  // Exact match first
  const exact = state.activeButtons.find((b) => b.label === trimmed);
  if (exact) return exact.action;

  // Case-insensitive match ignoring leading punctuation/spaces
  const soft = state.activeButtons.find((b) => b.label.toLowerCase() === lower);
  return soft ? soft.action : null;
}

async function runAction(
  action        ,
  chatId        ,
  username               ,
  state                    ,
  store           ,
  tg                ,
  opts                ,
  draftSeed        ,
)                {
  if (action === 'act:new' || action === 'act:restart') {
    const nextRun = state ? state.runCount + 1 : 1;
    const fresh = createNewPlayer(chatId, username, nextRun);
    await store.savePlayer(fresh);
    for (const item of fresh.items) await store.addUnlock(chatId, 'relic', item);
    await sendPacedScene(tg, store, chatId, fresh, opts, {
      preludeText: STORY_NODES[fresh.nodeId].prelude,
      draftSeed,
    });
    return;
  }

  if (action === 'act:codex') {
    const unlocks = await store.getUnlocks(chatId);
    const kbOptions                   = state
      ? [{ label: '▶️ Continue Current Dive', action: 'act:continue', style: 'primary' }]
      : [{ label: '🌊 Begin Descent (9,840m)', action: 'act:new', style: 'success' }];
    await tg.sendHtmlMessage(
      chatId,
      renderCodexHtml(unlocks),
      buildReplyKeyboard(kbOptions.map((o) => [o]), 'Tap to return to your dive...'),
    );
    return;
  }

  if (action === 'act:status') {
    if (!state) {
      await tg.sendHtmlMessage(
        chatId,
        '<blockquote>No active dive on record yet. Tap <b>Begin Descent</b> or send /start.</blockquote>',
        buildReplyKeyboard([[{ label: '🌊 Begin Descent (9,840m)', action: 'act:new', style: 'success' }]]),
      );
      return;
    }
    const unlocks = await store.getUnlocks(chatId);
    await tg.sendHtmlMessage(
      chatId,
      renderStatusHtml(state, unlocks),
      buildReplyKeyboard([
        [{ label: '▶️ Continue Current Dive', action: 'act:continue', style: 'primary' }],
        [{ label: '📖 Archive Codex', action: 'act:codex' }],
      ]),
    );
    return;
  }

  if (action === 'act:continue') {
    if (!state) {
      const fresh = createNewPlayer(chatId, username, 1);
      await store.savePlayer(fresh);
      for (const item of fresh.items) await store.addUnlock(chatId, 'relic', item);
      await sendPacedScene(tg, store, chatId, fresh, opts, {
        preludeText: STORY_NODES[fresh.nodeId].prelude,
        draftSeed,
      });
      return;
    }
    await sendPacedScene(tg, store, chatId, state, {
      pacingDelayMs: Math.min(opts.pacingDelayMs ?? 800, 350),
    });
    return;
  }

  if (!state) {
    await tg.sendHtmlMessage(
      chatId,
      '<blockquote>Signal lost. Send /start to launch a fresh descent.</blockquote>',
      buildReplyKeyboard([[{ label: '🌊 Begin Descent (9,840m)', action: 'act:new', style: 'success' }]]),
    );
    return;
  }

  if (action.startsWith('ch:')) {
    const idx = Number.parseInt(action.slice(3), 10);
    if (!Number.isFinite(idx)) return;
    try {
      const out = chooseOption(state, idx);
      await store.savePlayer(out.state);
      await applyUnlocks(store, chatId, out.unlocked);
      await sendPacedScene(tg, store, chatId, out.state, opts, {
        preludeText: out.preludeText,
        draftSeed,
      });
    } catch {
      await sendPacedScene(tg, store, chatId, state, { pacingDelayMs: 250 });
    }
    return;
  }

  if (action.startsWith('tac:')) {
    const tacticId = action.slice(4);
    try {
      const out = executeCombatTactic(state, tacticId);
      await store.savePlayer(out.state);
      await applyUnlocks(store, chatId, out.unlocked);
      const combatHtml = out.combatReport ? formatCombatSummaryHtml(out.combatReport) : undefined;
      await sendPacedScene(tg, store, chatId, out.state, opts, {
        combatHtml,
        preludeText: out.preludeText,
        draftSeed,
      });
    } catch {
      await sendPacedScene(tg, store, chatId, state, { pacingDelayMs: 250 });
    }
  }
}

export async function handleTelegramUpdate(
  update                ,
  store           ,
  tg                ,
  opts                 = {},
)                {
  const delayMs = opts.pacingDelayMs ?? 800;

  // ── TEXT COMMANDS & COLORED REPLY KEYBOARD TAPS ────────────────────────────
  if (update.message?.text) {
    const chatId = String(update.message.chat.id);
    const username = update.message.from?.username ?? update.message.from?.first_name ?? null;
    const raw = update.message.text.trim();
    const draftSeed = (update.update_id ?? update.message.message_id ?? 1) + 1;

    if (raw.startsWith('/')) {
      const cmd = raw.split(/\s+/)[0].split('@')[0].toLowerCase();

      if (cmd === '/start') {
        const existing = await store.getPlayer(chatId);
        await sendWelcomeCard(tg, store, chatId, existing, delayMs);
        return;
      }

      if (cmd === '/restart') {
        const existing = await store.getPlayer(chatId);
        await runAction('act:restart', chatId, username, existing, store, tg, opts, draftSeed);
        return;
      }

      if (cmd === '/status') {
        const existing = await store.getPlayer(chatId);
        await runAction('act:status', chatId, username, existing, store, tg, opts, draftSeed);
        return;
      }

      if (cmd === '/codex') {
        const existing = await store.getPlayer(chatId);
        await runAction('act:codex', chatId, username, existing, store, tg, opts, draftSeed);
        return;
      }

      if (cmd === '/help') {
        await tg.sendHtmlMessage(
          chatId,
          [
            '<b>🧭 HADAL-9 DIVE MANUAL</b>',
            '',
            '<b>Commands</b>',
            '<code>/start</code> — Launch or resume your descent',
            '<code>/status</code> — Inspect O₂, Hull, Clarity &amp; gear',
            '<code>/codex</code> — View unlocked Endings (6), Bestiary (4) &amp; Relics (7)',
            '<code>/restart</code> — Begin a fresh dive <i>(Codex stays saved)</i>',
            '',
            '<b>Button Colors</b>',
            '🟢 <b>Green</b> — Calm, heal, ally or resonance',
            '🔵 <b>Blue</b> — Tech, sonar, explore or clues',
            '🔴 <b>Red</b> — Combat risk, brute force or sacrifice',
            '',
            '<blockquote>Tip: Tap blurred <i>spoilers</i> to uncover hidden dive hints, and tap expandable logs to inspect full combat telemetry.</blockquote>',
          ].join('\n'),
        );
        return;
      }
    }

    // Match pressed Reply Keyboard option
    const state = await store.getPlayer(chatId);
    const matchedAction = matchKeyboardAction(raw, state);
    if (matchedAction) {
      await runAction(matchedAction, chatId, username, state, store, tg, opts, draftSeed);
      return;
    }

    // Unknown free text → gently show the active scene card & keyboard
    if (state) {
      await tg.sendHtmlMessage(
        chatId,
        '<blockquote>Use the colored buttons on your keyboard below to guide <i>Pelagos-II</i>.</blockquote>',
      );
      await sendPacedScene(tg, store, chatId, state, { pacingDelayMs: 250 });
    } else {
      await sendWelcomeCard(tg, store, chatId, null, 250);
    }
    return;
  }

  // ── LEGACY INLINE CALLBACK SUPPORT ─────────────────────────────────────────
  if (update.callback_query?.data) {
    const cq = update.callback_query;
    const chatId = String(cq.message?.chat.id ?? cq.from.id);
    const username = cq.from.username ?? cq.from.first_name ?? null;
    await tg.answerCallback(cq.id);
    const state = await store.getPlayer(chatId);
    await runAction(cq.data, chatId, username, state, store, tg, opts, (update.update_id ?? 1) + 1);
  }
}


//# sourceURL=/home/antigravity/hadal9-telegram-rpg/src/telegram/handler.ts