CREATE TABLE `example_library_entry` (
	`id` text PRIMARY KEY,
	`workspaceId` text NOT NULL,
	`sourceKind` text NOT NULL,
	`sourceId` text NOT NULL,
	`recordId` text NOT NULL,
	`contentLocale` text NOT NULL,
	`note` text NOT NULL,
	`createdByUserId` text,
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL,
	`revision` integer NOT NULL,
	CONSTRAINT `fk_example_library_entry_workspaceId_team_id_fk` FOREIGN KEY (`workspaceId`) REFERENCES `team`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_example_library_entry_createdByUserId_user_id_fk` FOREIGN KEY (`createdByUserId`) REFERENCES `user`(`id`) ON DELETE SET NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `example_library_workspace_reference_unique` ON `example_library_entry` (`workspaceId`,`sourceKind`,`sourceId`,`recordId`,`contentLocale`);--> statement-breakpoint
CREATE INDEX `example_library_workspace_id_idx` ON `example_library_entry` (`workspaceId`,`id`);--> statement-breakpoint
CREATE INDEX `example_library_creator_idx` ON `example_library_entry` (`createdByUserId`);