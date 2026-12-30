import fs from 'node:fs';
import path from 'node:path';
                                              

                           
                  
                                       
 

function emptyStore()                  {
  return { version: 1, readers: {} };
}

/**
 * Atomic JSON-file store for interactive story reader state.
 * Zero native dependencies — persists cleanly on Bot-Hosting.net's disk.
 */
export class ReaderStore {
                   filePath        ;
          data                 ;

  constructor(filePath        ) {
    this.filePath = filePath;
    this.data = this.load();
  }

          load()                  {
    try {
      if (!fs.existsSync(this.filePath)) return emptyStore();
      const parsed = JSON.parse(fs.readFileSync(this.filePath, 'utf8'))                            ;
      return {
        version: 1,
        readers: parsed.readers && typeof parsed.readers === 'object' ? parsed.readers : {},
      };
    } catch {
      return emptyStore();
    }
  }

          persist()       {
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    const tmp = `${this.filePath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2), 'utf8');
    fs.renameSync(tmp, this.filePath);
  }

  get(chatId        )                     {
    const row = this.data.readers[chatId];
    return row ? structuredClone(row) : null;
  }

  getOrCreate(chatId        , username                = null)              {
    const existing = this.get(chatId);
    if (existing) return existing;
    const fresh              = {
      chatId,
      username,
      bookId: null,
      sceneId: null,
      flags: [],
      unlockedEndings: [],
      speed: 'natural',
      activeButtons: [],
      updatedAt: Date.now(),
    };
    this.save(fresh);
    return fresh;
  }

  save(state             )       {
    state.updatedAt = Date.now();
    this.data.readers[state.chatId] = structuredClone(state);
    this.persist();
  }
}


//# sourceURL=/home/antigravity/hadal9-telegram-rpg/src/stories/reader_store.ts