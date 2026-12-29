CREATE TABLE `cities` (
	`id` text PRIMARY KEY,
	`country_id` text NOT NULL,
	`slug` text NOT NULL,
	`name_en` text NOT NULL,
	`name_zh` text,
	`latitude` real NOT NULL,
	`longitude` real NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`created_at` text DEFAULT (CURRENT_TIMESTAMP) NOT NULL,
	`updated_at` text DEFAULT (CURRENT_TIMESTAMP) NOT NULL,
	CONSTRAINT `fk_cities_country_id_countries_id_fk` FOREIGN KEY (`country_id`) REFERENCES `countries`(`id`)
);
--> statement-breakpoint
CREATE TABLE `countries` (
	`id` text PRIMARY KEY,
	`slug` text NOT NULL UNIQUE,
	`iso_code` text,
	`name_en` text NOT NULL,
	`name_zh` text,
	`description` text,
	`latitude` real NOT NULL,
	`longitude` real NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`created_at` text DEFAULT (CURRENT_TIMESTAMP) NOT NULL,
	`updated_at` text DEFAULT (CURRENT_TIMESTAMP) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `locations` (
	`id` text PRIMARY KEY,
	`city_id` text NOT NULL,
	`slug` text NOT NULL,
	`name_en` text NOT NULL,
	`name_zh` text,
	`latitude` real NOT NULL,
	`longitude` real NOT NULL,
	`description` text,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`created_at` text DEFAULT (CURRENT_TIMESTAMP) NOT NULL,
	`updated_at` text DEFAULT (CURRENT_TIMESTAMP) NOT NULL,
	CONSTRAINT `fk_locations_city_id_cities_id_fk` FOREIGN KEY (`city_id`) REFERENCES `cities`(`id`)
);
--> statement-breakpoint
CREATE TABLE `media` (
	`id` text PRIMARY KEY,
	`kind` text NOT NULL,
	`content_hash` text NOT NULL,
	`original_path` text,
	`original_name` text,
	`title` text,
	`trip_id` text,
	`location_id` text,
	`taken_at` text,
	`taken_at_offset` text,
	`year` integer,
	`month` integer,
	`gps_lat` real,
	`gps_lng` real,
	`width` integer,
	`height` integer,
	`aspect_ratio` real,
	`orientation` text,
	`camera_make` text,
	`camera_model` text,
	`lens` text,
	`focal_length` real,
	`aperture` real,
	`shutter_speed` text,
	`iso` integer,
	`duration_ms` integer,
	`has_poster` integer DEFAULT 0 NOT NULL,
	`preview_ready` integer DEFAULT 0 NOT NULL,
	`is_favorite` integer DEFAULT 0 NOT NULL,
	`rating` integer,
	`caption` text,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`raw_exif` text,
	`created_at` text DEFAULT (CURRENT_TIMESTAMP) NOT NULL,
	`updated_at` text DEFAULT (CURRENT_TIMESTAMP) NOT NULL,
	CONSTRAINT `fk_media_trip_id_trips_id_fk` FOREIGN KEY (`trip_id`) REFERENCES `trips`(`id`),
	CONSTRAINT `fk_media_location_id_locations_id_fk` FOREIGN KEY (`location_id`) REFERENCES `locations`(`id`),
	CONSTRAINT "media_kind_check" CHECK("kind" in ('photo', 'video'))
);
--> statement-breakpoint
CREATE TABLE `trip_cities` (
	`trip_id` text NOT NULL,
	`city_id` text NOT NULL,
	`seq` integer NOT NULL,
	`arrived_on` text,
	`departed_on` text,
	CONSTRAINT `trip_cities_pk` PRIMARY KEY(`trip_id`, `city_id`),
	CONSTRAINT `fk_trip_cities_trip_id_trips_id_fk` FOREIGN KEY (`trip_id`) REFERENCES `trips`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_trip_cities_city_id_cities_id_fk` FOREIGN KEY (`city_id`) REFERENCES `cities`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `trips` (
	`id` text PRIMARY KEY,
	`slug` text NOT NULL UNIQUE,
	`title` text NOT NULL,
	`subtitle` text,
	`start_date` text NOT NULL,
	`end_date` text NOT NULL,
	`description` text,
	`created_at` text DEFAULT (CURRENT_TIMESTAMP) NOT NULL,
	`updated_at` text DEFAULT (CURRENT_TIMESTAMP) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `cities_country_slug_idx` ON `cities` (`country_id`,`slug`);--> statement-breakpoint
CREATE UNIQUE INDEX `locations_city_slug_idx` ON `locations` (`city_id`,`slug`);--> statement-breakpoint
CREATE INDEX `media_trip_sort_idx` ON `media` (`trip_id`,`sort_order`);--> statement-breakpoint
CREATE INDEX `media_location_id_idx` ON `media` (`location_id`);--> statement-breakpoint
CREATE INDEX `media_taken_at_idx` ON `media` (`taken_at`);--> statement-breakpoint
CREATE INDEX `media_content_hash_idx` ON `media` (`content_hash`);--> statement-breakpoint
CREATE INDEX `trip_cities_city_id_idx` ON `trip_cities` (`city_id`);