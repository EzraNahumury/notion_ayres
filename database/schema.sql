-- =======================================================
-- Retail Production Task Board - Schema v3
-- (multi-project + dynamic workflow config)
-- Database : retail_board (MySQL XAMPP)
--
-- IMPORTANT: file ini DROP semua tabel sebelum CREATE.
-- Untuk DB yang sudah ada datanya, pakai migration_v2.sql lalu migration_v3.sql.
-- =======================================================

CREATE DATABASE IF NOT EXISTS `retail_board`
  DEFAULT CHARACTER SET utf8mb4
  DEFAULT COLLATE utf8mb4_unicode_ci;

USE `retail_board`;

DROP TABLE IF EXISTS `workflow_branch_steps`;
DROP TABLE IF EXISTS `workflow_branches`;
DROP TABLE IF EXISTS `task_comments`;
DROP TABLE IF EXISTS `tasks`;
DROP TABLE IF EXISTS `board_groups`;
DROP TABLE IF EXISTS `projects`;

-- -------------------------------------------------------
-- projects: workspace + workflow config refs.
-- 4 kolom *_group_id menunjuk ke board_groups (nullable
-- supaya group bisa dihapus tanpa menjatuhkan project).
-- -------------------------------------------------------
CREATE TABLE `projects` (
  `id`                  VARCHAR(36)  NOT NULL,
  `name`                VARCHAR(120) NOT NULL,
  `emoji`               VARCHAR(16)  NULL,
  `color`               VARCHAR(20)  NOT NULL DEFAULT '#6366F1',
  `trigger_group_id`    VARCHAR(36)  NULL,
  `branching_group_id`  VARCHAR(36)  NULL,
  `merge_group_id`      VARCHAR(36)  NULL,
  `done_group_id`       VARCHAR(36)  NULL,
  `trigger_label`       VARCHAR(120) NOT NULL DEFAULT 'Selesai Approval',
  `created_at`          TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at`          TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
                                      ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -------------------------------------------------------
-- board_groups: kolom board, di-scope per project.
-- -------------------------------------------------------
CREATE TABLE `board_groups` (
  `id`         VARCHAR(36)  NOT NULL,
  `project_id` VARCHAR(36)  NOT NULL,
  `name`       VARCHAR(64)  NOT NULL,
  `color`      VARCHAR(20)  NOT NULL DEFAULT '#71717a',
  `sort_order` INT          NOT NULL DEFAULT 0,
  `hidden`     TINYINT(1)   NOT NULL DEFAULT 0,
  `created_at` TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
                              ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uniq_board_groups_project_name` (`project_id`, `name`),
  KEY `idx_board_groups_project_sort` (`project_id`, `sort_order`),
  CONSTRAINT `fk_board_groups_project`
    FOREIGN KEY (`project_id`) REFERENCES `projects` (`id`)
    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- FK projects → board_groups dipasang AFTER board_groups dibuat
-- (circular FK).
ALTER TABLE `projects`
  ADD CONSTRAINT `fk_projects_trigger_group`
    FOREIGN KEY (`trigger_group_id`)   REFERENCES `board_groups` (`id`) ON DELETE SET NULL,
  ADD CONSTRAINT `fk_projects_branching_group`
    FOREIGN KEY (`branching_group_id`) REFERENCES `board_groups` (`id`) ON DELETE SET NULL,
  ADD CONSTRAINT `fk_projects_merge_group`
    FOREIGN KEY (`merge_group_id`)     REFERENCES `board_groups` (`id`) ON DELETE SET NULL,
  ADD CONSTRAINT `fk_projects_done_group`
    FOREIGN KEY (`done_group_id`)      REFERENCES `board_groups` (`id`) ON DELETE SET NULL;

-- -------------------------------------------------------
-- workflow_branches: daftar slot branch yang di-spawn saat
-- trigger ditekan. Tiap branch punya step list di workflow_branch_steps.
-- -------------------------------------------------------
CREATE TABLE `workflow_branches` (
  `id`           VARCHAR(36)  NOT NULL,
  `project_id`   VARCHAR(36)  NOT NULL,
  `label`        VARCHAR(120) NOT NULL,
  `title_prefix` VARCHAR(120) NOT NULL,
  `sort_order`   INT          NOT NULL DEFAULT 0,
  `created_at`   TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at`   TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
                              ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_wb_project_sort` (`project_id`, `sort_order`),
  CONSTRAINT `fk_wb_project`
    FOREIGN KEY (`project_id`) REFERENCES `projects` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -------------------------------------------------------
-- workflow_branch_steps: urutan group yang dilewati branch task.
-- -------------------------------------------------------
CREATE TABLE `workflow_branch_steps` (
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

-- -------------------------------------------------------
-- tasks: parent + branch dalam 1 tabel.
-- branch_id = id workflow_branches yang melahirkan task itu.
-- -------------------------------------------------------
CREATE TABLE `tasks` (
  `id`          VARCHAR(36)                          NOT NULL,
  `project_id`  VARCHAR(36)                          NOT NULL,
  `title`       VARCHAR(255)                         NOT NULL,
  `status`      VARCHAR(64)                          NOT NULL,
  `type`        ENUM('parent','branch')              NOT NULL DEFAULT 'parent',
  `branch_type` VARCHAR(64)                          NULL,
  `branch_id`   VARCHAR(36)                          NULL,
  `parent_id`   VARCHAR(36)                          NULL,
  `pic`         VARCHAR(120)                         NULL,
  `deadline`    DATE                                 NULL,
  `category`    VARCHAR(120)                         NULL,
  `notes`       TEXT                                 NULL,
  `created_at`  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at`  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
                          ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_tasks_project_status` (`project_id`, `status`),
  KEY `idx_tasks_parent_id`      (`parent_id`),
  KEY `idx_tasks_branch_id`      (`branch_id`),
  KEY `idx_tasks_type`           (`type`),
  CONSTRAINT `fk_tasks_project`
    FOREIGN KEY (`project_id`) REFERENCES `projects` (`id`)
    ON DELETE CASCADE,
  CONSTRAINT `fk_tasks_parent`
    FOREIGN KEY (`parent_id`) REFERENCES `tasks` (`id`)
    ON DELETE CASCADE,
  CONSTRAINT `fk_tasks_branch_config`
    FOREIGN KEY (`branch_id`) REFERENCES `workflow_branches` (`id`)
    ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -------------------------------------------------------
-- task_comments: komentar per task.
-- -------------------------------------------------------
CREATE TABLE `task_comments` (
  `id`         VARCHAR(36)  NOT NULL,
  `task_id`    VARCHAR(36)  NOT NULL,
  `author`     VARCHAR(120) NOT NULL,
  `body`       TEXT         NOT NULL,
  `created_at` TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_task_comments_task` (`task_id`, `created_at`),
  CONSTRAINT `fk_task_comments_task`
    FOREIGN KEY (`task_id`) REFERENCES `tasks` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

