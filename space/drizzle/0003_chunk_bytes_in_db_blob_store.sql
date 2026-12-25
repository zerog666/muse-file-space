CREATE TABLE blob_store (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  data BLOB NOT NULL,
  size INTEGER NOT NULL,
  sha256 TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX blob_store_sha_size ON blob_store (sha256, size);
--> statement-breakpoint
DROP TABLE chunks;
--> statement-breakpoint
CREATE TABLE chunks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  file_id INTEGER NOT NULL,
  idx INTEGER NOT NULL,
  blob_id INTEGER NOT NULL,
  size INTEGER NOT NULL,
  sha256 TEXT NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX chunks_file_idx ON chunks (file_id, idx);
