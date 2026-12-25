CREATE TABLE settings (
  id INTEGER PRIMARY KEY,
  collaborator_access TEXT NOT NULL DEFAULT 'full',
  updated_at INTEGER
);
