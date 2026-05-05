-- =======================================================
-- Migration ke schema v2 (multi-project) untuk DB lama.
-- Jalankan SEKALI di DB yang sudah ada datanya.
-- Kalau pakai schema.sql baru, file ini tidak perlu.
-- =======================================================

USE `retail_board`;

-- 1) Buat tabel projects.
CREATE TABLE IF NOT EXISTS `projects` (
  `id`         VARCHAR(36)  NOT NULL,
  `name`       VARCHAR(120) NOT NULL,
  `emoji`      VARCHAR(8)   NULL,
  `color`      VARCHAR(20)  NOT NULL DEFAULT '#6366F1',
  `created_at` TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
                              ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2) Pasang default project untuk meng-host data lama.
INSERT INTO `projects` (`id`, `name`, `emoji`, `color`)
SELECT 'prj_default', 'Project Retail', '✂', '#6366F1'
WHERE NOT EXISTS (SELECT 1 FROM `projects` WHERE `id` = 'prj_default');

-- 3) Tambah kolom project_id (boleh NULL dulu, baru di-backfill).
ALTER TABLE `board_groups` ADD COLUMN `project_id` VARCHAR(36) NULL AFTER `id`;
ALTER TABLE `tasks`        ADD COLUMN `project_id` VARCHAR(36) NULL AFTER `id`;

-- 4) Backfill data lama ke default project.
UPDATE `board_groups` SET `project_id` = 'prj_default' WHERE `project_id` IS NULL;
UPDATE `tasks`        SET `project_id` = 'prj_default' WHERE `project_id` IS NULL;

-- 5) NOT NULL.
ALTER TABLE `board_groups` MODIFY `project_id` VARCHAR(36) NOT NULL;
ALTER TABLE `tasks`        MODIFY `project_id` VARCHAR(36) NOT NULL;

-- 6) Ganti unique key (board_groups.name → unik per project).
ALTER TABLE `board_groups` DROP INDEX `uniq_board_groups_name`;
ALTER TABLE `board_groups`
  ADD UNIQUE KEY `uniq_board_groups_project_name` (`project_id`, `name`);

-- 7) FK ke projects.
ALTER TABLE `board_groups`
  ADD CONSTRAINT `fk_board_groups_project`
  FOREIGN KEY (`project_id`) REFERENCES `projects` (`id`) ON DELETE CASCADE;

ALTER TABLE `tasks`
  ADD CONSTRAINT `fk_tasks_project`
  FOREIGN KEY (`project_id`) REFERENCES `projects` (`id`) ON DELETE CASCADE;

-- 8) Index baru untuk query board.
ALTER TABLE `board_groups`
  ADD KEY `idx_board_groups_project_sort` (`project_id`, `sort_order`);

ALTER TABLE `tasks`
  ADD KEY `idx_tasks_project_status` (`project_id`, `status`);

-- 9) (Opsional) drop index lama yang sudah tidak optimal.
ALTER TABLE `board_groups` DROP INDEX `idx_board_groups_sort_order`;
ALTER TABLE `tasks`        DROP INDEX `idx_tasks_status`;
