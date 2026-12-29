import fs from 'node:fs';
import path from 'node:path';
                                                                   
                                            

                         
                  
                                       
                                    
                                     
 

function emptyData()                {
  return { version: 1, players: {}, unlocks: {}, mediaCache: {} };
}

/**
 * Atomic JSON-file persistent store for Node.js hosts (e.g. Bot-Hosting.net).
 * Survives restarts without native SQLite binaries (zero ELF/node_modules issues).
 */
export class JsonFileGameStore                      {
                   filePath        ;
          data               ;

  constructor(filePath        ) {
    this.filePath = filePath;
    this.data = this.load();
  }

          load()                {
    try {
      if (!fs.existsSync(this.filePath)) return emptyData();
      const raw = fs.readFileSync(this.filePath, 'utf8');
      const parsed = JSON.parse(raw)                          ;
      return {
        version: 1,
        players: parsed.players && typeof parsed.players === 'object' ? parsed.players : {},
        unlocks: parsed.unlocks && typeof parsed.unlocks === 'object' ? parsed.unlocks : {},
        mediaCache:
          parsed.mediaCache && typeof parsed.mediaCache === 'object' ? parsed.mediaCache : {},
      };
    } catch (err) {
      console.warn(`[store] Could not read ${this.filePath}, starting fresh:`, err);
      return emptyData();
    }
  }

          persist()       {
    const dir = path.dirname(this.filePath);
    fs.mkdirSync(dir, { recursive: true });
    const tmpPath = `${this.filePath}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(this.data, null, 2), 'utf8');
    fs.renameSync(tmpPath, this.filePath);
  }

  async getPlayer(chatId        )                              {
    const player = this.data.players[chatId];
    return player ? structuredClone(player) : null;
  }

  async savePlayer(state             )                {
    this.data.players[state.chatId] = structuredClone(state);
    this.persist();
  }

  async getUnlocks(chatId        )                         {
    const list = this.data.unlocks[chatId] ?? [];
    const summary                = { endings: [], monsters: [], relics: [] };
    for (const entry of list) {
      const [kind, itemId] = entry.split(':');
      if (kind === 'ending') summary.endings.push(itemId);
      if (kind === 'monster') summary.monsters.push(itemId);
      if (kind === 'relic') summary.relics.push(itemId);
    }
    return summary;
  }

  async addUnlock(
    chatId        ,
    kind                                ,
    itemId        ,
  )                {
    const key = `${kind}:${itemId}`;
    const list = this.data.unlocks[chatId] ?? [];
    if (!list.includes(key)) {
      list.push(key);
      this.data.unlocks[chatId] = list;
      this.persist();
    }
  }

  async getCachedFileId(assetKey        )                         {
    return this.data.mediaCache[assetKey] ?? null;
  }

  async setCachedFileId(assetKey        , fileId        )                {
    this.data.mediaCache[assetKey] = fileId;
    this.persist();
  }
}


//# sourceURL=/home/antigravity/hadal9-telegram-rpg/src/engine/file_store.ts