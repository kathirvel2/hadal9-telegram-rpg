-- HADAL-9: The Sunken Signal — Cloudflare D1 Schema

CREATE TABLE IF NOT EXISTS players (
  chat_id TEXT PRIMARY KEY,
  username TEXT,
  node_id TEXT NOT NULL,
  oxygen INTEGER NOT NULL DEFAULT 100,
  hull INTEGER NOT NULL DEFAULT 100,
  clarity INTEGER NOT NULL DEFAULT 100,
  flags_json TEXT NOT NULL DEFAULT '[]',
  items_json TEXT NOT NULL DEFAULT '[]',
  visited_json TEXT NOT NULL DEFAULT '[]',
  wing_count INTEGER NOT NULL DEFAULT 0,
  last_combat_json TEXT,
  active_buttons_json TEXT,
  run_count INTEGER NOT NULL DEFAULT 1,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS unlocks (
  chat_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('ending', 'monster', 'relic')),
  item_id TEXT NOT NULL,
  unlocked_at INTEGER NOT NULL,
  PRIMARY KEY (chat_id, kind, item_id)
);

CREATE TABLE IF NOT EXISTS media_cache (
  asset_key TEXT PRIMARY KEY,
  telegram_file_id TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_unlocks_chat ON unlocks (chat_id, kind);
