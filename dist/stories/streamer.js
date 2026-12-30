                                              

                               
                     
                 
                          
                           
                          
 

export const SPEED_PROFILES                                    = {
  slow: {
    chunkWords: 2,
    baseMs: 700,
    sentencePauseMs: 1300,
    paragraphPauseMs: 1700,
    finalizePauseMs: 550,
  },
  natural: {
    chunkWords: 3,
    baseMs: 490,
    sentencePauseMs: 920,
    paragraphPauseMs: 1300,
    finalizePauseMs: 420,
  },
  fast: {
    chunkWords: 6,
    baseMs: 280,
    sentencePauseMs: 500,
    paragraphPauseMs: 700,
    finalizePauseMs: 250,
  },
};

                              
               
                       
 

const VOID_TAGS = new Set(['br']);

/**
 * Closes any currently open HTML tags so partial streamed frames are always valid Telegram HTML.
 */
export function balanceOpenHtmlTags(fragment        )         {
  const stack           = [];
  const tagRe = /<\/?([a-z][a-z0-9-]*)(?:\s[^>]*)?>/gi;
  let match                        ;

  while ((match = tagRe.exec(fragment)) !== null) {
    const raw = match[0];
    const name = match[1].toLowerCase();
    if (VOID_TAGS.has(name) || raw.endsWith('/>')) continue;
    if (raw.startsWith('</')) {
      const idx = stack.lastIndexOf(name);
      if (idx !== -1) stack.splice(idx, 1);
    } else {
      stack.push(name);
    }
  }

  let closed = fragment;
  for (let i = stack.length - 1; i >= 0; i--) {
    closed += `</${stack[i]}>`;
  }
  return closed;
}

/**
 * Splits a full HTML passage into natural-writing streaming frames:
 * - Never splits inside an HTML tag
 * - Pauses longer on sentence endings (., !, ?, …, —) and paragraph breaks
 * - Always closes open tags on every intermediate frame
 */
export function buildStreamFrames(fullHtml        , speed             )                {
  const profile = SPEED_PROFILES[speed] ?? SPEED_PROFILES.natural;

  // Tokenize into HTML tags, whitespace/newlines, and plain words
  const tokens = fullHtml.match(/<[^>]+>|\r?\n\r?\n|\s+|[^\s<]+/g) ?? [];
  const frames                = [];

  let acc = '';
  let wordsSinceEmit = 0;

  const emit = (delayAfterMs        ) => {
    const trimmed = acc.trimEnd();
    if (!trimmed) return;
    frames.push({
      html: balanceOpenHtmlTags(trimmed),
      delayAfterMs,
    });
    wordsSinceEmit = 0;
  };

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];

    // Paragraph break — emit current buffer and breathe!
    if (/^\r?\n\r?\n$/.test(tok)) {
      emit(profile.paragraphPauseMs);
      acc += tok;
      continue;
    }

    // HTML tag — attach invisibly without counting as a visible word
    if (tok.startsWith('<')) {
      acc += tok;
      continue;
    }

    // Spaces/single newline
    if (/^\s+$/.test(tok)) {
      acc += tok;
      continue;
    }

    // Regular word token
    acc += tok;
    wordsSinceEmit += 1;

    const isLastToken = i === tokens.length - 1;
    const endsSentence = /[.!?…]["”’)]?$/.test(tok) || /[—–]$/.test(tok);
    const nextIsParagraphBreak = i + 1 < tokens.length && /^\r?\n\r?\n$/.test(tokens[i + 1]);

    if (isLastToken) {
      emit(profile.finalizePauseMs);
    } else if (nextIsParagraphBreak) {
      // Wait for paragraph break branch to emit with longer pause
      continue;
    } else if (endsSentence && wordsSinceEmit >= 1) {
      emit(profile.sentencePauseMs);
    } else if (wordsSinceEmit >= profile.chunkWords) {
      emit(profile.baseMs);
    }
  }

  // Ensure the final frame is always the exact complete passage
  if (frames.length === 0) {
    return [{ html: fullHtml, delayAfterMs: profile.finalizePauseMs }];
  }
  frames[frames.length - 1] = { html: fullHtml, delayAfterMs: profile.finalizePauseMs };
  return frames;
}

export function getSpeedLabel(speed             )         {
  if (speed === 'slow') return 'Slow (cozy novel)';
  if (speed === 'fast') return 'Fast (brisk read)';
  return 'Natural (live writer)';
}


//# sourceURL=/home/antigravity/hadal9-telegram-rpg/src/stories/streamer.ts