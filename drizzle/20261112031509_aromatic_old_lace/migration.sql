ALTER TABLE `media_files` ADD `trip_id` text REFERENCES trips(id) ON DELETE RESTRICT;--> statement-breakpoint
UPDATE `media_files`
SET `trip_id` = (
  SELECT `media`.`trip_id`
  FROM `media`
  WHERE `media`.`id` = `media_files`.`media_id`
)
WHERE `trip_id` IS NULL AND `media_id` IS NOT NULL;--> statement-breakpoint
CREATE INDEX `media_files_trip_media_idx` ON `media_files` (`trip_id`,`media_id`);