-- =======================================================
-- Migration v5: branches → multi-step pipelines.
-- Tiap workflow_branches punya list step groups (urutan).
-- =======================================================

USE `retail_board`;
SET NAMES utf8mb4;

-- 1) Tabel steps per branch.
CREATE TABLE IF NOT EXISTS `workflow_branch_steps` (
  `id`         VARCHAR(36) NOT NULL,
  `branch_id`  VARCHAR(36) NOT NULL,
  `group_id`   VARCHAR(36) NOT NULL,
  `sort_order` INT         NOT NULL DEFAULT 0,
  `created_at` TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_wbs_branch_sort` (`branch_id`, `sort_order`),
  UNIQUE KEY `uniq_wbs_branch_group` (`branch_id`, `group_id`),
  CONSTRAINT `fk_wbs_branch`
    FOREIGN KEY (`branch_id`) REFERENCES `workflow_branches` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_wbs_group`
    FOREIGN KEY (`group_id`)  REFERENCES `board_groups` (`id`)      ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2) Backfill: tiap branch existing dapat 1 step (= target_group_id lama).
INSERT INTO `workflow_branch_steps` (`id`, `branch_id`, `group_id`, `sort_order`)
SELECT CONCAT('wbs_', wb.id), wb.id, wb.target_group_id, 10
  FROM `workflow_branches` wb
  LEFT JOIN `workflow_branch_steps` s ON s.branch_id = wb.id
 WHERE s.id IS NULL;

-- 3) Drop target_group_id dari workflow_branches (sudah dipindah ke steps).
ALTER TABLE `workflow_branches` DROP FOREIGN KEY `fk_wb_target_group`;
ALTER TABLE `workflow_branches` DROP COLUMN `target_group_id`;

-- 4) tasks.branch_id — referensi ke workflow_branches yang melahirkan task itu.
ALTER TABLE `tasks`
  ADD COLUMN `branch_id` VARCHAR(36) NULL AFTER `branch_type`;

-- 5) Backfill: match tasks branch lama berdasarkan branch_type (label).
UPDATE `tasks` t
  JOIN `workflow_branches` wb
    ON wb.project_id = t.project_id AND wb.label = t.branch_type
   SET t.branch_id = wb.id
 WHERE t.type = 'branch' AND t.branch_id IS NULL;

-- 6) FK + index.
ALTER TABLE `tasks`
  ADD KEY `idx_tasks_branch_id` (`branch_id`),
  ADD CONSTRAINT `fk_tasks_branch_config`
    FOREIGN KEY (`branch_id`) REFERENCES `workflow_branches` (`id`) ON DELETE SET NULL;
