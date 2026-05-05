-- =======================================================
-- Migration v3: workflow config per project (dynamic).
-- Jalankan SEKALI di DB v2 (yang sudah ada projects).
-- =======================================================

USE `retail_board`;
SET NAMES utf8mb4;

-- 1) projects: tambah kolom workflow refs + label.
ALTER TABLE `projects`
  ADD COLUMN `trigger_group_id`   VARCHAR(36) NULL AFTER `color`,
  ADD COLUMN `branching_group_id` VARCHAR(36) NULL AFTER `trigger_group_id`,
  ADD COLUMN `merge_group_id`     VARCHAR(36) NULL AFTER `branching_group_id`,
  ADD COLUMN `done_group_id`      VARCHAR(36) NULL AFTER `merge_group_id`,
  ADD COLUMN `trigger_label`      VARCHAR(120) NOT NULL DEFAULT 'Selesai Approval'
    AFTER `done_group_id`;

-- 2) Backfill: untuk tiap project, set group_id berdasarkan nama default
--    (Approval / Branching / Marketplace & Sales / Done).
UPDATE `projects` p
LEFT JOIN `board_groups` g_app
       ON g_app.project_id = p.id   AND g_app.name = 'Approval'
LEFT JOIN `board_groups` g_branch
       ON g_branch.project_id = p.id AND g_branch.name = 'Branching'
LEFT JOIN `board_groups` g_merge
       ON g_merge.project_id = p.id  AND g_merge.name = 'Marketplace & Sales'
LEFT JOIN `board_groups` g_done
       ON g_done.project_id = p.id   AND g_done.name = 'Done'
SET p.trigger_group_id   = g_app.id,
    p.branching_group_id = g_branch.id,
    p.merge_group_id     = g_merge.id,
    p.done_group_id      = g_done.id;

-- 3) FK ke board_groups (ON DELETE SET NULL agar group bisa dihapus
--    tanpa menumbangkan project — UI akan minta user re-config).
ALTER TABLE `projects`
  ADD CONSTRAINT `fk_projects_trigger_group`
    FOREIGN KEY (`trigger_group_id`)   REFERENCES `board_groups` (`id`) ON DELETE SET NULL,
  ADD CONSTRAINT `fk_projects_branching_group`
    FOREIGN KEY (`branching_group_id`) REFERENCES `board_groups` (`id`) ON DELETE SET NULL,
  ADD CONSTRAINT `fk_projects_merge_group`
    FOREIGN KEY (`merge_group_id`)     REFERENCES `board_groups` (`id`) ON DELETE SET NULL,
  ADD CONSTRAINT `fk_projects_done_group`
    FOREIGN KEY (`done_group_id`)      REFERENCES `board_groups` (`id`) ON DELETE SET NULL;

-- 4) Tabel workflow_branches: per project, daftar slot branch yang
--    di-spawn saat trigger ditekan.
CREATE TABLE `workflow_branches` (
  `id`              VARCHAR(36)  NOT NULL,
  `project_id`      VARCHAR(36)  NOT NULL,
  `label`           VARCHAR(120) NOT NULL,
  `title_prefix`    VARCHAR(120) NOT NULL,
  `target_group_id` VARCHAR(36)  NOT NULL,
  `sort_order`      INT          NOT NULL DEFAULT 0,
  `created_at`      TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at`      TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
                                ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_wb_project_sort` (`project_id`, `sort_order`),
  CONSTRAINT `fk_wb_project`
    FOREIGN KEY (`project_id`)      REFERENCES `projects` (`id`)     ON DELETE CASCADE,
  CONSTRAINT `fk_wb_target_group`
    FOREIGN KEY (`target_group_id`) REFERENCES `board_groups` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5) Backfill workflow_branches: tiap project dapat 2 default branch
--    (Produksi + Take Media) selama group-nya ada.
INSERT INTO `workflow_branches`
  (`id`, `project_id`, `label`, `title_prefix`, `target_group_id`, `sort_order`)
SELECT CONCAT('wb_prod_', p.id), p.id, 'Produksi', 'PRODUKSI - ', g.id, 10
  FROM `projects` p
  JOIN `board_groups` g
    ON g.project_id = p.id AND g.name = 'Produksi'
  LEFT JOIN `workflow_branches` w
    ON w.project_id = p.id AND w.label = 'Produksi'
 WHERE w.id IS NULL;

INSERT INTO `workflow_branches`
  (`id`, `project_id`, `label`, `title_prefix`, `target_group_id`, `sort_order`)
SELECT CONCAT('wb_media_', p.id), p.id, 'Take Media', 'TAKE MEDIA - ', g.id, 20
  FROM `projects` p
  JOIN `board_groups` g
    ON g.project_id = p.id AND g.name = 'Take Media'
  LEFT JOIN `workflow_branches` w
    ON w.project_id = p.id AND w.label = 'Take Media'
 WHERE w.id IS NULL;

-- 6) tasks.branch_type ENUM(production,media) → VARCHAR(64).
--    Lebih fleksibel; nilai = label dari workflow_branches saat dibuat.
ALTER TABLE `tasks` MODIFY COLUMN `branch_type` VARCHAR(64) NULL;
