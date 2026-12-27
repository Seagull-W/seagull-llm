CREATE TABLE IF NOT EXISTS paper_status (
  route TEXT PRIMARY KEY,
  vote TEXT CHECK (vote IS NULL OR vote IN ('like', 'dislike')),
  read_status TEXT CHECK (read_status IS NULL OR read_status IN ('ing', 'done')),
  updated_at TEXT NOT NULL
);
