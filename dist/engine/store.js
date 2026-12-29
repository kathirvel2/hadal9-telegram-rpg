                                                                   

                            
                                                         
                                                
                                                     
                                                                                                 
                                                            
                                                                   
 

/**
 * Cloudflare D1 (SQLite) persistent store.
 */
export class D1GameStore                      {
                   db            ;

  constructor(db            ) {
    this.db = db;
  }

  async getPlayer(chatId        )                              {
    const row = await this.db
      .prepare('SELECT * FROM players WHERE chat_id = ?')
      .bind(chatId)
      .first                         ();

    if (!row) return null;

    return {
      chatId: String(row.chat_id),
      username: row.username ? String(row.username) : null,
      nodeId: String(row.node_id),
      oxygen: Number(row.oxygen),
      hull: Number(row.hull),
      clarity: Number(row.clarity),
      flags: safeJsonArray(row.flags_json),
      items: safeJsonArray(row.items_json),
      visited: safeJsonArray(row.visited_json),
      wingCount: Number(row.wing_count ?? 0),
      lastCombat: row.last_combat_json ? JSON.parse(String(row.last_combat_json)) : null,
      activeButtons: row.active_buttons_json ? JSON.parse(String(row.active_buttons_json)) : [],
      runCount: Number(row.run_count ?? 1),
      updatedAt: Number(row.updated_at ?? Date.now()),
    };
  }

  async savePlayer(state             )                {
    await this.db
      .prepare(
        `INSERT INTO players (
          chat_id, username, node_id, oxygen, hull, clarity,
          flags_json, items_json, visited_json, wing_count,
          last_combat_json, active_buttons_json, run_count, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(chat_id) DO UPDATE SET
          username = excluded.username,
          node_id = excluded.node_id,
          oxygen = excluded.oxygen,
          hull = excluded.hull,
          clarity = excluded.clarity,
          flags_json = excluded.flags_json,
          items_json = excluded.items_json,
          visited_json = excluded.visited_json,
          wing_count = excluded.wing_count,
          last_combat_json = excluded.last_combat_json,
          active_buttons_json = excluded.active_buttons_json,
          run_count = excluded.run_count,
          updated_at = excluded.updated_at`,
      )
      .bind(
        state.chatId,
        state.username,
        state.nodeId,
        state.oxygen,
        state.hull,
        state.clarity,
        JSON.stringify(state.flags),
        JSON.stringify(state.items),
        JSON.stringify(state.visited),
        state.wingCount,
        state.lastCombat ? JSON.stringify(state.lastCombat) : null,
        JSON.stringify(state.activeButtons ?? []),
        state.runCount,
        state.updatedAt,
      )
      .run();
  }

  async getUnlocks(chatId        )                         {
    const res = await this.db
      .prepare('SELECT kind, item_id FROM unlocks WHERE chat_id = ?')
      .bind(chatId)
      .all                                   ();

    const summary                = { endings: [], monsters: [], relics: [] };
    for (const row of res.results ?? []) {
      if (row.kind === 'ending') summary.endings.push(row.item_id);
      if (row.kind === 'monster') summary.monsters.push(row.item_id);
      if (row.kind === 'relic') summary.relics.push(row.item_id);
    }
    return summary;
  }

  async addUnlock(
    chatId        ,
    kind                                ,
    itemId        ,
  )                {
    await this.db
      .prepare(
        'INSERT OR IGNORE INTO unlocks (chat_id, kind, item_id, unlocked_at) VALUES (?, ?, ?, ?)',
      )
      .bind(chatId, kind, itemId, Date.now())
      .run();
  }

  async getCachedFileId(assetKey        )                         {
    const row = await this.db
      .prepare('SELECT telegram_file_id FROM media_cache WHERE asset_key = ?')
      .bind(assetKey)
      .first                              ();
    return row?.telegram_file_id ?? null;
  }

  async setCachedFileId(assetKey        , fileId        )                {
    await this.db
      .prepare(
        `INSERT INTO media_cache (asset_key, telegram_file_id, updated_at)
         VALUES (?, ?, ?)
         ON CONFLICT(asset_key) DO UPDATE SET
           telegram_file_id = excluded.telegram_file_id,
           updated_at = excluded.updated_at`,
      )
      .bind(assetKey, fileId, Date.now())
      .run();
  }
}

/**
 * In-memory store for tests, CLI simulator, and quick local polling runs.
 */
export class MemoryGameStore                      {
                   players = new Map                     ();
                   unlocks = new Map                     ();
                   media = new Map                ();

  async getPlayer(chatId        )                              {
    const p = this.players.get(chatId);
    return p ? structuredClone(p) : null;
  }

  async savePlayer(state             )                {
    this.players.set(state.chatId, structuredClone(state));
  }

  async getUnlocks(chatId        )                         {
    const set = this.unlocks.get(chatId) ?? new Set        ();
    const out                = { endings: [], monsters: [], relics: [] };
    for (const key of set) {
      const [kind, itemId] = key.split(':');
      if (kind === 'ending') out.endings.push(itemId);
      if (kind === 'monster') out.monsters.push(itemId);
      if (kind === 'relic') out.relics.push(itemId);
    }
    return out;
  }

  async addUnlock(
    chatId        ,
    kind                                ,
    itemId        ,
  )                {
    const set = this.unlocks.get(chatId) ?? new Set        ();
    set.add(`${kind}:${itemId}`);
    this.unlocks.set(chatId, set);
  }

  async getCachedFileId(assetKey        )                         {
    return this.media.get(assetKey) ?? null;
  }

  async setCachedFileId(assetKey        , fileId        )                {
    this.media.set(assetKey, fileId);
  }
}

function safeJsonArray(raw         )           {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(String(raw));
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}


//# sourceURL=/home/antigravity/hadal9-telegram-rpg/src/engine/store.ts