-- =======================================================
-- Seed v3: 1 default project + 10 default board_groups
-- + workflow config + 2 default branches.
-- =======================================================

USE `retail_board`;
SET NAMES utf8mb4;

-- Project tanpa workflow refs dulu — di-update setelah groups dibuat.
INSERT INTO `projects` (`id`, `name`, `emoji`, `color`)
VALUES ('prj_default', 'Project Retail', '✂️', '#6366F1');

INSERT INTO `board_groups`
  (`id`, `project_id`, `name`, `color`, `sort_order`, `hidden`)
VALUES
  ('grp_default_design',     'prj_default', 'Design',               '#6366F1', 10, 0),
  ('grp_default_techpack',   'prj_default', 'TechPack',             '#8B5CF6', 20, 0),
  ('grp_default_sampling',   'prj_default', 'Sampling',             '#A855F7', 30, 0),
  ('grp_default_approval',   'prj_default', 'Approval',             '#F59E0B', 40, 0),
  ('grp_default_produksi',   'prj_default', 'Produksi',             '#10B981', 50, 0),
  ('grp_default_takemedia',  'prj_default', 'Take Media',           '#EC4899', 60, 0),
  ('grp_default_marketsale', 'prj_default', 'Marketplace & Sales',  '#06B6D4', 70, 0),
  ('grp_default_finishing',  'prj_default', 'Finishing',            '#14B8A6', 80, 0),
  ('grp_default_branching',  'prj_default', 'Branching',            '#F43F5E', 90, 1),
  ('grp_default_done',       'prj_default', 'Done',                 '#71717A',100, 1);

-- Pasang workflow config refs ke groups yang sudah dibuat.
UPDATE `projects` SET
  `trigger_group_id`   = 'grp_default_approval',
  `branching_group_id` = 'grp_default_branching',
  `merge_group_id`     = 'grp_default_marketsale',
  `done_group_id`      = 'grp_default_done',
  `trigger_label`      = 'Selesai Approval'
 WHERE `id` = 'prj_default';

INSERT INTO `workflow_branches`
  (`id`, `project_id`, `label`, `title_prefix`, `sort_order`)
VALUES
  ('wb_default_prod',  'prj_default', 'Produksi',   'PRODUKSI - ',   10),
  ('wb_default_media', 'prj_default', 'Take Media', 'TAKE MEDIA - ', 20);

-- 1 step per default branch (legacy single-step compat).
INSERT INTO `workflow_branch_steps`
  (`id`, `branch_id`, `group_id`, `sort_order`)
VALUES
  ('wbs_default_prod',  'wb_default_prod',  'grp_default_produksi',  10),
  ('wbs_default_media', 'wb_default_media', 'grp_default_takemedia', 10);
