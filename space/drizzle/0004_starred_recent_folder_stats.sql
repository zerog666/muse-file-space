ALTER TABLE folders ADD COLUMN starred integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE folders ADD COLUMN updated_at integer;
--> statement-breakpoint
ALTER TABLE files ADD COLUMN starred integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE files ADD COLUMN last_opened_at integer;
