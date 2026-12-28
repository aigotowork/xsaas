-- Custom SQL migration file, put your code below! --
--> statement-breakpoint
-- Drizzle snapshots do not represent FTS5; the database generator includes this canonical schema.
CREATE VIRTUAL TABLE `cms_entry_search` USING fts5(
	`entryId` UNINDEXED,
	`collection` UNINDEXED,
	`slug`,
	`title`,
	`seoDescription`,
	`body`,
	tokenize = 'unicode61 remove_diacritics 2'
);
