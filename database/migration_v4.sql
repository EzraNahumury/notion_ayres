-- =======================================================
-- Migration v4: comments per task.
-- =======================================================

USE `retail_board`;
SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS `task_comments` (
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
