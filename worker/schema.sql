-- MAGEZA D1 schema (free tier)
CREATE TABLE IF NOT EXISTS players (
  id TEXT PRIMARY KEY,
  save_json TEXT NOT NULL,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS trips (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  player_id TEXT NOT NULL,
  route_id TEXT NOT NULL,
  fare REAL NOT NULL,
  satisfaction INTEGER,
  created_at TEXT DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS transactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  player_id TEXT NOT NULL,
  kind TEXT NOT NULL, -- fare|fuel|repair|fine|purchase
  amount REAL NOT NULL,
  created_at TEXT DEFAULT (datetime('now'))
);
INSERT OR IGNORE INTO trips(player_id,route_id,fare,satisfaction) VALUES ('seed','kat-germ',95,90);
