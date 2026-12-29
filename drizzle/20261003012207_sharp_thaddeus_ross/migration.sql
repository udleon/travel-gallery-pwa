ALTER TABLE `media` ADD `exif_orientation` integer;--> statement-breakpoint
DROP INDEX IF EXISTS `media_content_hash_idx`;--> statement-breakpoint
CREATE UNIQUE INDEX `media_content_hash_unique_idx` ON `media` (`content_hash`);--> statement-breakpoint
CREATE UNIQUE INDEX `media_original_path_idx` ON `media` (`original_path`);