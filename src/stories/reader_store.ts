import fs from 'node:fs';
import path from 'node:path';
import type { ReaderState } from './types.ts';

interface ReaderStoreData {
  version: number;
  readers: Record<string, ReaderState>;
}

function emptyStore(): ReaderStoreData {
  return { version: 1, readers: {} };
}

/**
 * Atomic JSON-file store for interactive story reader state.
 * Zero native dependencies — persists cleanly on Bot-Hosting.net's disk.
 */
export class ReaderStore {
  private readonly filePath: string;
  private data: ReaderStoreData;

  constructor(filePath: string) {
    this.filePath = filePath;
    this.data = this.load();
  }

  private load(): ReaderStoreData {
    try {
      if (!fs.existsSync(this.filePath)) return emptyStore();
      const parsed = JSON.parse(fs.readFileSync(this.filePath, 'utf8')) as Partial<ReaderStoreData>;
      return {
        version: 1,
        readers: parsed.readers && typeof parsed.readers === 'object' ? parsed.readers : {},
      };
    } catch {
      return emptyStore();
    }
  }

  private persist(): void {
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    const tmp = `${this.filePath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2), 'utf8');
    fs.renameSync(tmp, this.filePath);
  }

  get(chatId: string): ReaderState | null {
    const row = this.data.readers[chatId];
    return row ? structuredClone(row) : null;
  }

  getOrCreate(chatId: string, username: string | null = null): ReaderState {
    const existing = this.get(chatId);
    if (existing) return existing;
    const fresh: ReaderState = {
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

  save(state: ReaderState): void {
    state.updatedAt = Date.now();
    this.data.readers[state.chatId] = structuredClone(state);
    this.persist();
  }
}
