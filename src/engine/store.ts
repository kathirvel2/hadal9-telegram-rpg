import type { PlayerState, UnlockSummary } from '../data/types.ts';

export interface GameStore {
  getPlayer(chatId: string): Promise<PlayerState | null>;
  savePlayer(state: PlayerState): Promise<void>;
  getUnlocks(chatId: string): Promise<UnlockSummary>;
  addUnlock(chatId: string, kind: 'ending' | 'monster' | 'relic', itemId: string): Promise<void>;
  getCachedFileId(assetKey: string): Promise<string | null>;
  setCachedFileId(assetKey: string, fileId: string): Promise<void>;
}

/**
 * Cloudflare D1 (SQLite) persistent store.
 */
export class D1GameStore implements GameStore {
  private readonly db: D1Database;

  constructor(db: D1Database) {
    this.db = db;
  }

  async getPlayer(chatId: string): Promise<PlayerState | null> {
    const row = await this.db
      .prepare('SELECT * FROM players WHERE chat_id = ?')
      .bind(chatId)
      .first<Record<string, unknown>>();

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

  async savePlayer(state: PlayerState): Promise<void> {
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

  async getUnlocks(chatId: string): Promise<UnlockSummary> {
    const res = await this.db
      .prepare('SELECT kind, item_id FROM unlocks WHERE chat_id = ?')
      .bind(chatId)
      .all<{ kind: string; item_id: string }>();

    const summary: UnlockSummary = { endings: [], monsters: [], relics: [] };
    for (const row of res.results ?? []) {
      if (row.kind === 'ending') summary.endings.push(row.item_id);
      if (row.kind === 'monster') summary.monsters.push(row.item_id);
      if (row.kind === 'relic') summary.relics.push(row.item_id);
    }
    return summary;
  }

  async addUnlock(
    chatId: string,
    kind: 'ending' | 'monster' | 'relic',
    itemId: string,
  ): Promise<void> {
    await this.db
      .prepare(
        'INSERT OR IGNORE INTO unlocks (chat_id, kind, item_id, unlocked_at) VALUES (?, ?, ?, ?)',
      )
      .bind(chatId, kind, itemId, Date.now())
      .run();
  }

  async getCachedFileId(assetKey: string): Promise<string | null> {
    const row = await this.db
      .prepare('SELECT telegram_file_id FROM media_cache WHERE asset_key = ?')
      .bind(assetKey)
      .first<{ telegram_file_id: string }>();
    return row?.telegram_file_id ?? null;
  }

  async setCachedFileId(assetKey: string, fileId: string): Promise<void> {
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
export class MemoryGameStore implements GameStore {
  private readonly players = new Map<string, PlayerState>();
  private readonly unlocks = new Map<string, Set<string>>();
  private readonly media = new Map<string, string>();

  async getPlayer(chatId: string): Promise<PlayerState | null> {
    const p = this.players.get(chatId);
    return p ? structuredClone(p) : null;
  }

  async savePlayer(state: PlayerState): Promise<void> {
    this.players.set(state.chatId, structuredClone(state));
  }

  async getUnlocks(chatId: string): Promise<UnlockSummary> {
    const set = this.unlocks.get(chatId) ?? new Set<string>();
    const out: UnlockSummary = { endings: [], monsters: [], relics: [] };
    for (const key of set) {
      const [kind, itemId] = key.split(':');
      if (kind === 'ending') out.endings.push(itemId);
      if (kind === 'monster') out.monsters.push(itemId);
      if (kind === 'relic') out.relics.push(itemId);
    }
    return out;
  }

  async addUnlock(
    chatId: string,
    kind: 'ending' | 'monster' | 'relic',
    itemId: string,
  ): Promise<void> {
    const set = this.unlocks.get(chatId) ?? new Set<string>();
    set.add(`${kind}:${itemId}`);
    this.unlocks.set(chatId, set);
  }

  async getCachedFileId(assetKey: string): Promise<string | null> {
    return this.media.get(assetKey) ?? null;
  }

  async setCachedFileId(assetKey: string, fileId: string): Promise<void> {
    this.media.set(assetKey, fileId);
  }
}

function safeJsonArray(raw: unknown): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(String(raw));
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}
