CREATE TABLE IF NOT EXISTS research_featured (
  route TEXT PRIMARY KEY,
  featured INTEGER NOT NULL CHECK (featured IN (0, 1)),
  updated_at TEXT NOT NULL
);
