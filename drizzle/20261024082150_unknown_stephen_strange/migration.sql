CREATE TABLE `media_files` (
	`id` text PRIMARY KEY,
	`media_id` text,
	`original_path` text NOT NULL,
	`kind` text NOT NULL,
	`size_bytes` integer NOT NULL,
	`mtime_ms` integer NOT NULL,
	`status` text NOT NULL,
	`observed_hash` text,
	`first_seen_at` text NOT NULL,
	`last_seen_at` text NOT NULL,
	`first_seen_run_id` text NOT NULL,
	`last_seen_run_id` text NOT NULL,
	`last_attempt_run_id` text,
	`hash_verified_at` text,
	`hash_verified_run_id` text,
	`metadata_verified_at` text,
	`metadata_verified_run_id` text,
	`missing_at` text,
	`missing_run_id` text,
	`last_error` text,
	`last_error_at` text,
	`last_error_run_id` text,
	`created_at` text DEFAULT (CURRENT_TIMESTAMP) NOT NULL,
	`updated_at` text DEFAULT (CURRENT_TIMESTAMP) NOT NULL,
	CONSTRAINT `fk_media_files_media_id_media_id_fk` FOREIGN KEY (`media_id`) REFERENCES `media`(`id`) ON DELETE RESTRICT,
	CONSTRAINT `fk_media_files_first_seen_run_id_scan_runs_id_fk` FOREIGN KEY (`first_seen_run_id`) REFERENCES `scan_runs`(`id`) ON DELETE RESTRICT,
	CONSTRAINT `fk_media_files_last_seen_run_id_scan_runs_id_fk` FOREIGN KEY (`last_seen_run_id`) REFERENCES `scan_runs`(`id`) ON DELETE RESTRICT,
	CONSTRAINT `fk_media_files_last_attempt_run_id_scan_runs_id_fk` FOREIGN KEY (`last_attempt_run_id`) REFERENCES `scan_runs`(`id`) ON DELETE RESTRICT,
	CONSTRAINT `fk_media_files_hash_verified_run_id_scan_runs_id_fk` FOREIGN KEY (`hash_verified_run_id`) REFERENCES `scan_runs`(`id`) ON DELETE RESTRICT,
	CONSTRAINT `fk_media_files_metadata_verified_run_id_scan_runs_id_fk` FOREIGN KEY (`metadata_verified_run_id`) REFERENCES `scan_runs`(`id`) ON DELETE RESTRICT,
	CONSTRAINT `fk_media_files_missing_run_id_scan_runs_id_fk` FOREIGN KEY (`missing_run_id`) REFERENCES `scan_runs`(`id`) ON DELETE RESTRICT,
	CONSTRAINT `fk_media_files_last_error_run_id_scan_runs_id_fk` FOREIGN KEY (`last_error_run_id`) REFERENCES `scan_runs`(`id`) ON DELETE RESTRICT,
	CONSTRAINT "media_files_kind_check" CHECK("kind" in ('photo', 'video')),
	CONSTRAINT "media_files_status_check" CHECK("status" in ('new', 'indexed', 'metadata_failed', 'changed', 'hash_failed', 'missing')),
	CONSTRAINT "media_files_observed_hash_check" CHECK("observed_hash" is null or (length("observed_hash") = 64 and "observed_hash" not glob '*[^0-9a-f]*')),
	CONSTRAINT "media_files_new_check" CHECK("status" <> 'new' or ("media_id" is null and "observed_hash" is null and "hash_verified_at" is null and "metadata_verified_at" is null)),
	CONSTRAINT "media_files_identity_check" CHECK("status" not in ('indexed', 'metadata_failed', 'changed') or ("media_id" is not null and "observed_hash" is not null and "hash_verified_at" is not null)),
	CONSTRAINT "media_files_indexed_metadata_check" CHECK("status" <> 'indexed' or "metadata_verified_at" is not null),
	CONSTRAINT "media_files_error_check" CHECK("status" not in ('hash_failed', 'metadata_failed') or "last_error" is not null),
	CONSTRAINT "media_files_attempt_check" CHECK("status" not in ('hash_failed', 'metadata_failed') or "last_attempt_run_id" is not null),
	CONSTRAINT "media_files_missing_pair_check" CHECK(("status" = 'missing' and "missing_at" is not null and "missing_run_id" is not null) or ("status" <> 'missing' and "missing_at" is null and "missing_run_id" is null)),
	CONSTRAINT "media_files_missing_run_check" CHECK("status" <> 'missing' or "last_seen_run_id" <> "missing_run_id")
);
--> statement-breakpoint
CREATE TABLE `scan_run_directories` (
	`run_id` text NOT NULL,
	`relative_path` text NOT NULL,
	`status` text NOT NULL,
	`entries_seen` integer DEFAULT 0 NOT NULL,
	`skip_reason` text,
	`error` text,
	CONSTRAINT `scan_run_directories_pk` PRIMARY KEY(`run_id`, `relative_path`),
	CONSTRAINT `fk_scan_run_directories_run_id_scan_runs_id_fk` FOREIGN KEY (`run_id`) REFERENCES `scan_runs`(`id`) ON DELETE RESTRICT,
	CONSTRAINT "scan_run_directories_status_check" CHECK("status" in ('ok', 'error', 'skipped')),
	CONSTRAINT "scan_run_directories_error_check" CHECK("status" <> 'error' or "error" is not null),
	CONSTRAINT "scan_run_directories_skip_check" CHECK("status" <> 'skipped' or "skip_reason" is not null)
);
--> statement-breakpoint
CREATE TABLE `scan_run_entries` (
	`run_id` text NOT NULL,
	`relative_path` text NOT NULL,
	`kind` text NOT NULL,
	`message` text,
	`extension` text,
	`size_bytes` integer,
	CONSTRAINT `scan_run_entries_pk` PRIMARY KEY(`run_id`, `relative_path`, `kind`),
	CONSTRAINT `fk_scan_run_entries_run_id_scan_runs_id_fk` FOREIGN KEY (`run_id`) REFERENCES `scan_runs`(`id`) ON DELETE RESTRICT,
	CONSTRAINT "scan_run_entries_kind_check" CHECK("kind" in ('symlink', 'lstat_error', 'unsupported', 'ignored'))
);
--> statement-breakpoint
CREATE TABLE `scan_runs` (
	`id` text PRIMARY KEY,
	`archive_root` text NOT NULL,
	`root` text NOT NULL,
	`mode` text NOT NULL,
	`status` text NOT NULL,
	`lock_scope` text DEFAULT 'media-index' NOT NULL,
	`clean` integer DEFAULT 0 NOT NULL,
	`coverage_complete` integer DEFAULT 0 NOT NULL,
	`scanner_version` text NOT NULL,
	`started_at` text NOT NULL,
	`finished_at` text,
	`files_seen` integer DEFAULT 0 NOT NULL,
	`supported_seen` integer DEFAULT 0 NOT NULL,
	`unsupported_seen` integer DEFAULT 0 NOT NULL,
	`symlinks_skipped` integer DEFAULT 0 NOT NULL,
	`directories_seen` integer DEFAULT 0 NOT NULL,
	`errors` integer DEFAULT 0 NOT NULL,
	`missing_candidates` integer DEFAULT 0 NOT NULL,
	`missing_marked` integer DEFAULT 0 NOT NULL,
	`diagnostics_json` text,
	`resumed_from_run_id` text,
	`missing_reconciled_at` text,
	`created_at` text DEFAULT (CURRENT_TIMESTAMP) NOT NULL,
	`updated_at` text DEFAULT (CURRENT_TIMESTAMP) NOT NULL,
	CONSTRAINT `fk_scan_runs_resumed_from_run_id_scan_runs_id_fk` FOREIGN KEY (`resumed_from_run_id`) REFERENCES `scan_runs`(`id`) ON DELETE RESTRICT,
	CONSTRAINT "scan_runs_mode_check" CHECK("mode" in ('full', 'inventory')),
	CONSTRAINT "scan_runs_status_check" CHECK("status" in ('running', 'completed', 'failed', 'interrupted')),
	CONSTRAINT "scan_runs_clean_values_check" CHECK("clean" in (0, 1) and "coverage_complete" in (0, 1)),
	CONSTRAINT "scan_runs_finished_check" CHECK("status" = 'running' or "finished_at" is not null),
	CONSTRAINT "scan_runs_coverage_running_check" CHECK("coverage_complete" = 0 or "status" <> 'running'),
	CONSTRAINT "scan_runs_clean_check" CHECK("clean" = 0 or ("status" = 'completed' and "coverage_complete" = 1 and "errors" = 0))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `media_files_original_path_idx` ON `media_files` (`original_path`);--> statement-breakpoint
CREATE INDEX `media_files_media_id_idx` ON `media_files` (`media_id`);--> statement-breakpoint
CREATE INDEX `media_files_status_idx` ON `media_files` (`status`);--> statement-breakpoint
CREATE INDEX `media_files_last_seen_run_idx` ON `media_files` (`last_seen_run_id`);--> statement-breakpoint
CREATE INDEX `media_files_status_last_seen_idx` ON `media_files` (`status`,`last_seen_run_id`);--> statement-breakpoint
CREATE INDEX `media_files_missing_run_idx` ON `media_files` (`missing_run_id`);--> statement-breakpoint
CREATE INDEX `scan_run_directories_status_idx` ON `scan_run_directories` (`run_id`,`status`);--> statement-breakpoint
CREATE INDEX `scan_run_entries_kind_idx` ON `scan_run_entries` (`run_id`,`kind`);--> statement-breakpoint
CREATE INDEX `scan_run_entries_path_idx` ON `scan_run_entries` (`relative_path`);--> statement-breakpoint
CREATE INDEX `scan_runs_root_idx` ON `scan_runs` (`root`);--> statement-breakpoint
CREATE INDEX `scan_runs_status_idx` ON `scan_runs` (`status`);--> statement-breakpoint
CREATE INDEX `scan_runs_started_at_idx` ON `scan_runs` (`started_at`);--> statement-breakpoint
CREATE UNIQUE INDEX `scan_runs_one_running_idx` ON `scan_runs` (`lock_scope`) WHERE "scan_runs"."status" = 'running';