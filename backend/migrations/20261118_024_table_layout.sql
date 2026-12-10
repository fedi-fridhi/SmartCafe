-- Plan de salle configurable sans perte des anciennes tables.
USE smartcafe_db;
DELIMITER $$
DROP PROCEDURE IF EXISTS smartcafe_add_table_layout$$
CREATE PROCEDURE smartcafe_add_table_layout()
BEGIN
 IF NOT EXISTS (SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='cafe_tables' AND COLUMN_NAME='layout_x') THEN
  ALTER TABLE cafe_tables ADD layout_x INT UNSIGNED NULL;
 END IF;
 IF NOT EXISTS (SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='cafe_tables' AND COLUMN_NAME='layout_y') THEN
  ALTER TABLE cafe_tables ADD layout_y INT UNSIGNED NULL;
 END IF;
 IF NOT EXISTS (SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='cafe_tables' AND COLUMN_NAME='table_shape') THEN
  ALTER TABLE cafe_tables ADD table_shape ENUM('ronde','rectangulaire') NOT NULL DEFAULT 'rectangulaire';
 END IF;
END$$
DELIMITER ;
CALL smartcafe_add_table_layout();
DROP PROCEDURE smartcafe_add_table_layout;
SHOW COLUMNS FROM cafe_tables;
