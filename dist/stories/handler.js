import { getBookById, STORY_LIBRARY } from './library.js';
                                                     
import { buildStreamFrames, getSpeedLabel, SPEED_PROFILES } from './streamer.js';
import { LEAGUES_CH1_SCENES, LEAGUES_CH1_START } from './twenty_thousand_leagues_ch1.js';
                                                                                                   

                                      
               
                                           
 

                                      
                                    
                           
                         
                                   
 

                              
                     
             
                       
                                       
                                                                  
                  
    
 

                             
              
                   
                       
                      
                                        
 

function sleep(ms        )                {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function escapeHtml(text        )         {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

export function buildKeyboard(
  rows                  ,
  placeholder = 'Choose how you respond...',
)                      {
  return {
    keyboard: rows.map((row) =>
      row.map((b) => {
        const btn                      = { text: b.label };
        if (b.style) btn.style = b.style;
        return btn;
      }),
    ),
    resize_keyboard: true,
    is_persistent: true,
    input_field_placeholder: placeholder,
  };
}

/**
 * Pure-text Telegram Bot API client engineered for natural AI-style story streaming.
 * Uses Bot API 9.5+ `sendMessageDraft` (smooth in-place live writing animation)
 * and falls back gracefully to paragraph-paced `sendChatAction('typing')` when
 * Forum Topic Mode isn't enabled on the bot.
 */
export class StoryTelegramClient {
                   token        ;
          draftSupported                 = null;
                   disableTiming         ;

  constructor(token        , opts                              ) {
    this.token = token;
    this.disableTiming = Boolean(opts?.disableTiming);
  }

          async call(method        , payload                         )                      {
    const res = await fetch(`https://api.telegram.org/bot${this.token}/${method}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    });
    try {
      return (await res.json())              ;
    } catch {
      return { ok: false, description: `HTTP ${res.status}` };
    }
  }

  async sendTyping(chatId                 )                {
    await this.call('sendChatAction', { chat_id: chatId, action: 'typing' });
  }

  async sendHtml(
    chatId                 ,
    html        ,
    replyMarkup                      ,
  )                      {
    return this.call('sendMessage', {
      chat_id: chatId,
      text: html,
      parse_mode: 'HTML',
      reply_markup: replyMarkup,
      link_preview_options: { is_disabled: true },
    });
  }

  async setMyCommands()                      {
    return this.call('setMyCommands', {
      commands: [
        { command: 'start', description: 'Open the classic story shelf' },
        { command: 'library', description: 'Browse acclaimed stories' },
        { command: 'speed', description: 'Adjust writing animation speed' },
        { command: 'restart', description: 'Restart current chapter' },
        { command: 'help', description: 'How the live story engine works' },
      ],
    });
  }

  /**
   * Streams a rich-HTML passage naturally like a live writer.
   * When `sendMessageDraft` works, the entire passage unfolds smoothly in one bubble
   * and finalizes into ONE persistent message (zero duplicates, zero spam!).
   * Otherwise, reveals paragraph-by-paragraph with realistic `typing...` breathing pauses.
   */
  async streamStoryMessage(
    chatId                 ,
    fullHtml        ,
    speed             ,
    draftId        ,
    replyMarkup                      ,
  )                              {
    const profile = SPEED_PROFILES[speed] ?? SPEED_PROFILES.natural;
    const numericId = Number(chatId);
    const canTryDraft =
      this.draftSupported !== false && Number.isSafeInteger(numericId) && numericId > 0;

    if (canTryDraft) {
      const frames = buildStreamFrames(fullHtml, speed);
      let okAll = true;

      for (const frame of frames) {
        const res = await this.call('sendMessageDraft', {
          chat_id: numericId,
          draft_id: draftId > 0 ? draftId : 1,
          text: frame.html,
          parse_mode: 'HTML',
        });

        if (!res.ok) {
          if (res.error_code === 429 && res.parameters?.retry_after && !this.disableTiming) {
            await sleep(res.parameters.retry_after * 1000);
            continue;
          }
          if (this.draftSupported === null) this.draftSupported = false;
          okAll = false;
          break;
        }

        this.draftSupported = true;
        if (!this.disableTiming) await sleep(frame.delayAfterMs);
      }

      if (okAll) {
        await this.sendHtml(chatId, fullHtml, replyMarkup);
        return 'draft';
      }
    }

    // Smooth paragraph-by-paragraph fallback when Topic Mode is off in @BotFather
    const paragraphs = fullHtml
      .split(/\r?\n\r?\n/)
      .map((p) => p.trim())
      .filter(Boolean);

    if (paragraphs.length <= 1) {
      await this.sendTyping(chatId);
      if (!this.disableTiming) {
        const waitMs = Math.min(3200, Math.max(1200, Math.round(fullHtml.length * 16)));
        await sleep(waitMs);
      }
      await this.sendHtml(chatId, fullHtml, replyMarkup);
      return 'typing';
    }

    for (let i = 0; i < paragraphs.length; i++) {
      const isLast = i === paragraphs.length - 1;
      await this.sendTyping(chatId);
      if (!this.disableTiming) {
        const visibleLen = paragraphs[i].replace(/<[^>]+>/g, '').length;
        const factor = speed === 'slow' ? 28 : speed === 'fast' ? 11 : 19;
        const waitMs = Math.min(3400, Math.max(profile.sentencePauseMs, visibleLen * factor));
        await sleep(waitMs);
      }
      await this.sendHtml(chatId, paragraphs[i], isLast ? replyMarkup : undefined);
    }

    return 'typing';
  }
}

export function getVisibleSceneChoices(scene             , state             )                {
  return (scene.choices ?? []).filter((c) => {
    if (c.requiresFlag && !state.flags.includes(c.requiresFlag)) return false;
    if (c.hideIfFlag && state.flags.includes(c.hideIfFlag)) return false;
    return true;
  });
}

export function composeSceneHtml(scene             , state             )         {
  const parts           = [];

  if (scene.stamp) {
    parts.push(`<code>${escapeHtml(scene.stamp)}</code>`);
  }

  for (const para of scene.paragraphs) {
    parts.push(para);
  }

  for (const variant of scene.variants ?? []) {
    if (state.flags.includes(variant.requiresFlag)) {
      parts.push(variant.text);
    }
  }

  if (scene.ending) {
    const unlockedCount = new Set([...state.unlockedEndings, scene.ending.id]).size;
    parts.push(
      `<blockquote><b>${escapeHtml(scene.ending.title)}</b>\n<i>${escapeHtml(scene.ending.closingLine)}</i></blockquote>`,
      `<code>${escapeHtml(scene.ending.label)}  •  Paths seen: ${unlockedCount}/3</code>`,
    );
  }

  return parts.join('\n\n');
}

function renderLibraryHtml(state             )                                                                 {
  const liveLines = STORY_LIBRARY.filter((b) => b.available).map(
    (b) =>
      `<b>${escapeHtml(b.title)}</b>\n<i>${escapeHtml(b.author)} (${b.year})  •  ${escapeHtml(b.downloadsLabel)}</i>\n${escapeHtml(b.hook)}\n<code>${escapeHtml(b.liveChapterLabel ?? 'Chapter 1')}</code>`,
  );

  const queueLines = STORY_LIBRARY.filter((b) => !b.available).map(
    (b) => `• <b>${escapeHtml(b.title)}</b> — <i>${escapeHtml(b.author)}</i> <code>(${escapeHtml(b.downloadsLabel)})</code>`,
  );

  const html = [
    '<b>CHRONICLE  •  LIVE CLASSIC STORIES</b>',
    '<i>Timeless novels, unfolded quietly in real time — no images, no menus, just story.</i>',
    '',
    ...liveLines,
    '',
    `<blockquote expandable><b>Next on the Shelf (Project Gutenberg Classics)</b>\n${queueLines.join('\n')}</blockquote>`,
    `<code>Writing pace: ${escapeHtml(getSpeedLabel(state.speed))}</code>`,
  ].join('\n');

  const rows                   = [];
  if (state.bookId && state.sceneId && LEAGUES_CH1_SCENES[state.sceneId] && !LEAGUES_CH1_SCENES[state.sceneId].ending) {
    rows.push([{ label: 'Continue reading', action: 'act:continue', style: 'success' }]);
  }
  rows.push([{ label: 'Read: 20,000 Leagues (Ch. 1)', action: 'book:20k_leagues', style: 'primary' }]);
  rows.push([
    { label: `Pace: ${state.speed}`, action: 'act:cycle_speed' },
    { label: 'Library', action: 'act:library' },
  ]);

  return { html, rows, flat: rows.flat() };
}

function matchButton(rawText        , state             )                {
  const trimmed = rawText.trim();
  const lower = trimmed.toLowerCase();

  if (lower === 'library' || lower === 'return to library') return 'act:library';
  if (lower.startsWith('pace:')) return 'act:cycle_speed';
  if (lower === 'continue reading') return 'act:continue';
  if (lower.startsWith('read: 20,000 leagues') || lower === 'read chapter 1 again') {
    return 'book:20k_leagues';
  }

  const exact = state.activeButtons.find((b) => b.label === trimmed);
  if (exact) return exact.action;
  const soft = state.activeButtons.find((b) => b.label.toLowerCase() === lower);
  return soft ? soft.action : null;
}

async function showScene(
  tg                     ,
  store             ,
  state             ,
  scene             ,
  draftId        ,
  reactionLine         ,
)                {
  const htmlParts           = [];
  if (reactionLine) {
    htmlParts.push(`<i>${escapeHtml(reactionLine)}</i>`);
  }
  htmlParts.push(composeSceneHtml(scene, state));
  const fullHtml = htmlParts.join('\n\n');

  const rows                   = [];
  if (scene.ending) {
    if (!state.unlockedEndings.includes(scene.ending.id)) {
      state.unlockedEndings.push(scene.ending.id);
    }
    rows.push([{ label: 'Read Chapter 1 again', action: 'book:20k_leagues', style: 'primary' }]);
    rows.push([
      { label: 'Library', action: 'act:library' },
      { label: `Pace: ${state.speed}`, action: 'act:cycle_speed' },
    ]);
  } else {
    const visible = getVisibleSceneChoices(scene, state);
    for (let i = 0; i < visible.length; i++) {
      rows.push([
        {
          label: visible[i].label,
          action: `ch:${i}`,
          style: visible[i].style,
        },
      ]);
    }
    rows.push([
      { label: 'Library', action: 'act:library' },
      { label: `Pace: ${state.speed}`, action: 'act:cycle_speed' },
    ]);
  }

  state.activeButtons = rows.flat();
  store.save(state);

  await tg.streamStoryMessage(
    state.chatId,
    fullHtml,
    state.speed,
    draftId,
    buildKeyboard(rows, scene.ending ? 'Chapter 1 complete' : 'Choose your next impulse...'),
  );
}

export async function handleStoryUpdate(
  update             ,
  store             ,
  tg                     ,
)                {
  const msg = update.message;
  if (!msg?.text) return;

  const chatId = String(msg.chat.id);
  const username = msg.from?.username ?? msg.from?.first_name ?? null;
  const raw = msg.text.trim();
  const draftId = ((update.update_id ?? msg.message_id ?? 1) % 2_000_000_000) + 1;

  const state = store.getOrCreate(chatId, username);

  // Commands
  if (raw.startsWith('/')) {
    const cmd = raw.split(/\s+/)[0].split('@')[0].toLowerCase();

    if (cmd === '/start' || cmd === '/library') {
      const shelf = renderLibraryHtml(state);
      state.activeButtons = shelf.flat;
      store.save(state);
      await tg.sendHtml(chatId, shelf.html, buildKeyboard(shelf.rows, 'Pick a story to begin...'));
      return;
    }

    if (cmd === '/speed') {
      const order                = ['natural', 'slow', 'fast'];
      const next = order[(order.indexOf(state.speed) + 1) % order.length];
      state.speed = next;
      store.save(state);
      await tg.sendHtml(
        chatId,
        `Writing pace set to <b>${escapeHtml(getSpeedLabel(next))}</b>.`,
      );
      return;
    }

    if (cmd === '/restart') {
      state.bookId = '20k_leagues';
      state.sceneId = LEAGUES_CH1_START;
      state.flags = [];
      store.save(state);
      await showScene(tg, store, state, LEAGUES_CH1_SCENES[LEAGUES_CH1_START], draftId);
      return;
    }

    if (cmd === '/help') {
      await tg.sendHtml(
        chatId,
        [
          '<b>CHRONICLE  •  HOW IT WORKS</b>',
          '',
          'Each story is adapted from top-rated public-domain classics and unfolds naturally in real time.',
          '',
          '<code>/start</code> or <code>/library</code> — Browse the story shelf',
          '<code>/speed</code> — Cycle <i>Natural</i>, <i>Slow</i>, or <i>Fast</i> writing pace',
          '<code>/restart</code> — Restart Chapter 1 from New York',
          '',
          '<i>Tip: Enable <b>Forum Topic Mode</b> in @BotFather for smooth live word-by-word draft streaming. Without it, the bot still paces each paragraph naturally with typing… indicators.</i>',
        ].join('\n'),
      );
      return;
    }
  }

  // Reply keyboard tap
  const action = matchButton(raw, state);

  if (action === 'act:library') {
    const shelf = renderLibraryHtml(state);
    state.activeButtons = shelf.flat;
    store.save(state);
    await tg.sendHtml(chatId, shelf.html, buildKeyboard(shelf.rows, 'Pick a story to begin...'));
    return;
  }

  if (action === 'act:cycle_speed') {
    const order                = ['natural', 'slow', 'fast'];
    const next = order[(order.indexOf(state.speed) + 1) % order.length];
    state.speed = next;
    // Update Pace button label in place
    state.activeButtons = state.activeButtons.map((b) =>
      b.action === 'act:cycle_speed' ? { ...b, label: `Pace: ${next}` } : b,
    );
    store.save(state);

    const rows                   = [];
    const currentScene = state.sceneId ? LEAGUES_CH1_SCENES[state.sceneId] : null;
    if (currentScene && !currentScene.ending) {
      const visible = getVisibleSceneChoices(currentScene, state);
      for (let i = 0; i < visible.length; i++) {
        rows.push([{ label: visible[i].label, action: `ch:${i}`, style: visible[i].style }]);
      }
      rows.push([
        { label: 'Library', action: 'act:library' },
        { label: `Pace: ${next}`, action: 'act:cycle_speed' },
      ]);
    } else {
      const shelf = renderLibraryHtml(state);
      rows.push(...shelf.rows);
    }

    await tg.sendHtml(
      chatId,
      `Writing pace is now <b>${escapeHtml(getSpeedLabel(next))}</b>.`,
      buildKeyboard(rows),
    );
    return;
  }

  if (action === 'book:20k_leagues') {
    const book = getBookById('20k_leagues');
    state.bookId = '20k_leagues';
    state.sceneId = LEAGUES_CH1_START;
    state.flags = [];
    store.save(state);

    await tg.sendHtml(
      chatId,
      `<b>${escapeHtml(book?.title ?? 'Twenty Thousand Leagues Under the Seas')}</b>\n<i>${escapeHtml(book?.author ?? 'Jules Verne')}  •  Chapter 1: The Shifting Reef</i>`,
    );
    await showScene(tg, store, state, LEAGUES_CH1_SCENES[LEAGUES_CH1_START], draftId);
    return;
  }

  if (action === 'act:continue') {
    const scene = state.sceneId ? LEAGUES_CH1_SCENES[state.sceneId] : null;
    if (!scene) {
      const shelf = renderLibraryHtml(state);
      state.activeButtons = shelf.flat;
      store.save(state);
      await tg.sendHtml(chatId, shelf.html, buildKeyboard(shelf.rows));
      return;
    }
    await showScene(tg, store, state, scene, draftId);
    return;
  }

  if (action && action.startsWith('ch:') && state.sceneId) {
    const current = LEAGUES_CH1_SCENES[state.sceneId];
    if (!current) return;
    const idx = Number.parseInt(action.slice(3), 10);
    const visible = getVisibleSceneChoices(current, state);
    const picked = visible[idx];
    if (!picked) return;

    if (picked.addFlag && !state.flags.includes(picked.addFlag)) {
      state.flags.push(picked.addFlag);
    }

    const nextScene = LEAGUES_CH1_SCENES[picked.nextSceneId];
    if (!nextScene) return;
    state.sceneId = nextScene.id;
    store.save(state);

    await showScene(tg, store, state, nextScene, draftId, picked.reaction);
    return;
  }

  // Gentle fallback without breaking immersion
  const shelf = renderLibraryHtml(state);
  state.activeButtons = shelf.flat;
  store.save(state);
  await tg.sendHtml(chatId, shelf.html, buildKeyboard(shelf.rows, 'Pick a story to begin...'));
}


//# sourceURL=/home/antigravity/hadal9-telegram-rpg/src/stories/handler.ts