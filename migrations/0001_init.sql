CREATE TABLE articles (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  category TEXT NOT NULL,
  tag TEXT,
  media_url TEXT,
  media_type TEXT,
  likes INTEGER DEFAULT 0,
  dislikes INTEGER DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE comments (
  id TEXT PRIMARY KEY,
  article_id TEXT NOT NULL,
  parent_id TEXT,
  name TEXT,
  instagram TEXT,
  content TEXT NOT NULL,
  likes INTEGER DEFAULT 0,
  dislikes INTEGER DEFAULT 0,
  author_token TEXT,
  is_admin INTEGER DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (article_id) REFERENCES articles(id) ON DELETE CASCADE
);
CREATE INDEX comments_article ON comments(article_id, created_at);

-- One row per visitor and target, so a visitor can't vote twice
CREATE TABLE votes (
  target_id TEXT NOT NULL,
  voter TEXT NOT NULL,
  type TEXT NOT NULL,
  PRIMARY KEY (target_id, voter)
);

CREATE TABLE settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE sessions (
  token TEXT PRIMARY KEY,
  expires_at INTEGER NOT NULL
);
