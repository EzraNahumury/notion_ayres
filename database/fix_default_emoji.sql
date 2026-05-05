-- Update emoji default project ke versi yang punya variation selector (FE0F),
-- supaya selalu render sebagai emoji warna.
USE `retail_board`;
SET NAMES utf8mb4;
UPDATE `projects` SET `emoji` = '✂️' WHERE `id` = 'prj_default';
