import fs from 'node:fs';
import path from 'node:path';
import type { PlayerState, UnlockSummary } from '../data/types.ts';
import type { GameStore } from './store.ts';

interface PersistedData {
  version: number;
  players: Record<string, PlayerState>;
  unlocks: Record<string, string[]>;
  mediaCache: Record<string, string>;
}

function emptyData(): PersistedData {
  return { version: 1, players: {}, unlocks: {}, mediaCache: {} };
}

/**
 * Atomic JSON-file persistent store for Node.js hosts (e.g. Bot-Hosting.net).
 * Survives restarts without native SQLite binaries (zero ELF/node_modules issues).
 */
export class JsonFileGameStore implements GameStore {
  private readonly filePath: string;
  private data: PersistedData;

  constructor(filePath: string) {
    this.filePath = filePath;
    this.data = this.load();
  }

  private load(): PersistedData {
    try {
      if (!fs.existsSync(this.filePath)) return emptyData();
      const raw = fs.readFileSync(this.filePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PersistedData>;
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

  private persist(): void {
    const dir = path.dirname(this.filePath);
    fs.mkdirSync(dir, { recursive: true });
    const tmpPath = `${this.filePath}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(this.data, null, 2), 'utf8');
    fs.renameSync(tmpPath, this.filePath);
  }

  async getPlayer(chatId: string): Promise<PlayerState | null> {
    const player = this.data.players[chatId];
    return player ? structuredClone(player) : null;
  }

  async savePlayer(state: PlayerState): Promise<void> {
    this.data.players[state.chatId] = structuredClone(state);
    this.persist();
  }

  async getUnlocks(chatId: string): Promise<UnlockSummary> {
    const list = this.data.unlocks[chatId] ?? [];
    const summary: UnlockSummary = { endings: [], monsters: [], relics: [] };
    for (const entry of list) {
      const [kind, itemId] = entry.split(':');
      if (kind === 'ending') summary.endings.push(itemId);
      if (kind === 'monster') summary.monsters.push(itemId);
      if (kind === 'relic') summary.relics.push(itemId);
    }
    return summary;
  }

  async addUnlock(
    chatId: string,
    kind: 'ending' | 'monster' | 'relic',
    itemId: string,
  ): Promise<void> {
    const key = `${kind}:${itemId}`;
    const list = this.data.unlocks[chatId] ?? [];
    if (!list.includes(key)) {
      list.push(key);
      this.data.unlocks[chatId] = list;
      this.persist();
    }
  }

  async getCachedFileId(assetKey: string): Promise<string | null> {
    return this.data.mediaCache[assetKey] ?? null;
  }

  async setCachedFileId(assetKey: string, fileId: string): Promise<void> {
    this.data.mediaCache[assetKey] = fileId;
    this.persist();
  }
}
