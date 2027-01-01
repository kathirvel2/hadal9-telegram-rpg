import fs from 'node:fs';
import path from 'node:path';
import { CONFIG } from './config.js';

function createFreshUser(identity, startingBalance = CONFIG.startingBalance) {
  const now = Date.now();
  return {
    id: identity.id,
    telegramId: identity.telegramId ?? null,
    name: identity.name || 'Trader',
    username: identity.username || '',
    cash: startingBalance,
    startingBalance,
    realizedPnl: 0,
    totalFees: 0,
    wins: 0,
    losses: 0,
    tradesCount: 0,
    resets: 0,
    positions: {},
    orders: [],
    history: [],
    equityCurve: [{ at: now, equity: startingBalance }],
    createdAt: now,
    updatedAt: now,
  };
}

export class PaperStore {
  constructor(filePath = CONFIG.dataFile) {
    this.filePath = filePath;
    this.saveTimer = null;
    this.data = {
      version: 2,
      nextOrderId: 1,
      nextTradeId: 1,
      users: {},
      createdAt: Date.now(),
    };
    this.load();
  }

  load() {
    try {
      if (!fs.existsSync(this.filePath)) return;
      const raw = fs.readFileSync(this.filePath, 'utf8');
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && parsed.users) {
        this.data = {
          version: 2,
          nextOrderId: Number(parsed.nextOrderId || 1),
          nextTradeId: Number(parsed.nextTradeId || 1),
          users: parsed.users,
          createdAt: Number(parsed.createdAt || Date.now()),
        };
      }
    } catch (err) {
      console.error('[STORE] Failed to load state file, starting fresh:', err.message);
    }
  }

  scheduleSave() {
    if (this.saveTimer) return;
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      this.flush();
    }, 150);
  }

  flush() {
    try {
      const dir = path.dirname(this.filePath);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      const tmp = `${this.filePath}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2), 'utf8');
      fs.renameSync(tmp, this.filePath);
    } catch (err) {
      console.error('[STORE] Failed to save state file:', err.message);
    }
  }

  getOrCreateUser(identity) {
    let user = this.data.users[identity.id];
    if (!user) {
      user = createFreshUser(identity, CONFIG.startingBalance);
      this.data.users[identity.id] = user;
      this.scheduleSave();
    } else {
      let changed = false;
      if (!Array.isArray(user.equityCurve)) {
        user.equityCurve = [{ at: user.createdAt || Date.now(), equity: user.startingBalance || CONFIG.startingBalance }];
        changed = true;
      }
      if (identity.name && user.name !== identity.name) {
        user.name = identity.name;
        changed = true;
      }
      if (identity.username !== undefined && user.username !== identity.username) {
        user.username = identity.username;
        changed = true;
      }
      if (identity.telegramId && user.telegramId !== identity.telegramId) {
        user.telegramId = identity.telegramId;
        changed = true;
      }
      if (changed) this.scheduleSave();
    }
    return user;
  }

  getAllUsers() {
    return Object.values(this.data.users);
  }

  nextOrderId() {
    return `ORD-${this.data.nextOrderId++}`;
  }

  nextTradeId() {
    return `TRD-${this.data.nextTradeId++}`;
  }

  resetUser(identity) {
    const existing = this.data.users[identity.id];
    const resets = existing ? Number(existing.resets || 0) + 1 : 0;
    const fresh = createFreshUser(identity, CONFIG.startingBalance);
    fresh.resets = resets;
    this.data.users[identity.id] = fresh;
    this.scheduleSave();
    return fresh;
  }
}
