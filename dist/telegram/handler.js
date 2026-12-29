import { STORY_NODES } from '../data/story.js';
                                                    
import {
  chooseOption,
  createNewPlayer,
  executeCombatTactic,
  formatCombatSummaryText,
  renderCodexText,
  renderNodeCard,
  renderStatusText,
                  
} from '../engine/game.js';
                                                    
                                               

                                 
                     
             
                       
                                       
                                                                  
                  
    
                    
               
                                                                 
                                                           
                  
    
 

                                 
                         
 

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

async function sendPacedScene(
  tg                ,
  store           ,
  chatId        ,
  state             ,
  opts                ,
  extra                                                ,
)                {
  const delay = opts.pacingDelayMs ?? 900;

  if (extra?.combatText) {
    await tg.sendTyping(chatId);
    await sleep(Math.min(delay, 900));
    await tg.sendMessage(chatId, extra.combatText);
  }

  if (extra?.preludeText) {
    await tg.sendTyping(chatId);
    await sleep(Math.min(delay, 850));
    await tg.sendMessage(chatId, extra.preludeText);
  }

  await tg.sendTyping(chatId);
  await sleep(Math.min(delay, 700));

  const unlocks = await store.getUnlocks(chatId);
  const node = STORY_NODES[state.nodeId];
  const card = renderNodeCard(node, state, unlocks);
  await tg.sendCardPhoto(chatId, card.cardKey, card.caption, card.buttons);
}

async function sendWelcomeCard(
  tg                ,
  store           ,
  chatId        ,
  existing                    ,
)                {
  const unlocks = await store.getUnlocks(chatId);
  const caption = [
    'HADAL-9  •  THE SUNKEN SIGNAL',
    'A Deep-Ocean Story RPG',
    '',
    'Seven months ago, station HADAL-9 went silent 9,840 meters beneath the Pacific. Its final transmission: *"The floor isn\'t rock."*',
    '',
    `Progress: Endings ${unlocks.endings.length}/6  |  Monsters ${unlocks.monsters.length}/4  |  Relics ${unlocks.relics.length}/7`,
  ].join('\n');

  const buttons = existing
    ? [
        [{ text: 'Continue Current Dive', callback_data: 'act:continue' }],
        [{ text: 'Start New Dive', callback_data: 'act:restart' }],
        [{ text: 'Open Codex', callback_data: 'act:codex' }],
      ]
    : [
        [{ text: 'Begin Descent (9,840m)', callback_data: 'act:new' }],
        [{ text: 'Open Codex', callback_data: 'act:codex' }],
      ];

  await tg.sendCardPhoto(chatId, 'cover_hadal9', caption, buttons);
}

export async function handleTelegramUpdate(
  update                ,
  store           ,
  tg                ,
  opts                 = {},
)                {
  // ── TEXT COMMANDS ──────────────────────────────────────────────────────────
  if (update.message?.text) {
    const chatId = String(update.message.chat.id);
    const username = update.message.from?.username ?? update.message.from?.first_name ?? null;
    const raw = update.message.text.trim();
    const cmd = raw.split(/\s+/)[0].split('@')[0].toLowerCase();

    if (cmd === '/start') {
      const existing = await store.getPlayer(chatId);
      await sendWelcomeCard(tg, store, chatId, existing);
      return;
    }

    if (cmd === '/restart') {
      const existing = await store.getPlayer(chatId);
      const nextRun = existing ? existing.runCount + 1 : 1;
      const fresh = createNewPlayer(chatId, username, nextRun);
      await store.savePlayer(fresh);
      for (const item of fresh.items) await store.addUnlock(chatId, 'relic', item);
      await sendPacedScene(tg, store, chatId, fresh, opts, {
        preludeText: STORY_NODES[fresh.nodeId].prelude,
      });
      return;
    }

    if (cmd === '/status') {
      const state = await store.getPlayer(chatId);
      if (!state) {
        await tg.sendMessage(chatId, 'No active dive yet. Tap /start to descend into HADAL-9.');
        return;
      }
      const unlocks = await store.getUnlocks(chatId);
      await tg.sendMessage(chatId, renderStatusText(state, unlocks), [
        [{ text: 'Resume Story Card', callback_data: 'act:continue' }],
      ]);
      return;
    }

    if (cmd === '/codex') {
      const unlocks = await store.getUnlocks(chatId);
      await tg.sendMessage(chatId, renderCodexText(unlocks), [
        [{ text: 'Back to Dive', callback_data: 'act:continue' }],
      ]);
      return;
    }

    if (cmd === '/help') {
      await tg.sendMessage(
        chatId,
        [
          'HADAL-9 COMMANDS',
          '/start — Launch or resume your dive',
          '/status — View O2, Hull, Clarity, relics & ally',
          '/codex — View unlocked Endings (6), Monsters (4) & Relics (7)',
          '/restart — Begin a fresh dive (Codex unlocks stay saved!)',
          '',
          'Gameplay Tip: Your choices unlock flags and relics that automatically trigger during monster encounters and open secret endings.',
        ].join('\n'),
      );
      return;
    }

    // Any other free text gently prompts the user back to the active buttons
    await tg.sendMessage(
      chatId,
      'Use the buttons below your latest story card to choose your next action, or send /start.',
    );
    return;
  }

  // ── INLINE BUTTON CALLBACKS ────────────────────────────────────────────────
  if (update.callback_query?.data) {
    const cq = update.callback_query;
    const chatId = String(cq.message?.chat.id ?? cq.from.id);
    const username = cq.from.username ?? cq.from.first_name ?? null;
    const data = cq.data;

    await tg.answerCallback(cq.id);

    if (data === 'act:new' || data === 'act:restart') {
      const existing = await store.getPlayer(chatId);
      const nextRun = existing ? existing.runCount + 1 : 1;
      const fresh = createNewPlayer(chatId, username, nextRun);
      await store.savePlayer(fresh);
      for (const item of fresh.items) await store.addUnlock(chatId, 'relic', item);
      await sendPacedScene(tg, store, chatId, fresh, opts, {
        preludeText: STORY_NODES[fresh.nodeId].prelude,
      });
      return;
    }

    if (data === 'act:codex') {
      const unlocks = await store.getUnlocks(chatId);
      await tg.sendMessage(chatId, renderCodexText(unlocks), [
        [{ text: 'Resume / Start Dive', callback_data: 'act:continue' }],
      ]);
      return;
    }

    if (data === 'act:continue') {
      const existing = await store.getPlayer(chatId);
      if (!existing) {
        const fresh = createNewPlayer(chatId, username, 1);
        await store.savePlayer(fresh);
        for (const item of fresh.items) await store.addUnlock(chatId, 'relic', item);
        await sendPacedScene(tg, store, chatId, fresh, opts, {
          preludeText: STORY_NODES[fresh.nodeId].prelude,
        });
        return;
      }
      await sendPacedScene(tg, store, chatId, existing, { pacingDelayMs: Math.min(opts.pacingDelayMs ?? 900, 350) });
      return;
    }

    const state = await store.getPlayer(chatId);
    if (!state) {
      await tg.sendMessage(chatId, 'Session expired — tap /start to begin a new dive.');
      return;
    }

    if (data.startsWith('ch:')) {
      const idx = Number.parseInt(data.slice(3), 10);
      if (!Number.isFinite(idx)) return;
      try {
        const out = chooseOption(state, idx);
        await store.savePlayer(out.state);
        await applyUnlocks(store, chatId, out.unlocked);
        await sendPacedScene(tg, store, chatId, out.state, opts, {
          preludeText: out.preludeText,
        });
      } catch {
        await tg.sendMessage(chatId, 'That choice belongs to an earlier card. Tap below for your current scene:', [
          [{ text: 'Show Current Scene', callback_data: 'act:continue' }],
        ]);
      }
      return;
    }

    if (data.startsWith('tac:')) {
      const tacticId = data.slice(4);
      try {
        const out = executeCombatTactic(state, tacticId);
        await store.savePlayer(out.state);
        await applyUnlocks(store, chatId, out.unlocked);
        const combatText = out.combatReport ? formatCombatSummaryText(out.combatReport) : undefined;
        await sendPacedScene(tg, store, chatId, out.state, opts, {
          combatText,
          preludeText: out.preludeText,
        });
      } catch {
        await tg.sendMessage(chatId, 'That encounter has already resolved. Tap below for your current scene:', [
          [{ text: 'Show Current Scene', callback_data: 'act:continue' }],
        ]);
      }
    }
  }
}


//# sourceURL=/home/antigravity/hadal9-telegram-rpg/src/telegram/handler.ts