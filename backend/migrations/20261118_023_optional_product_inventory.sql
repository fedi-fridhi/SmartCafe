-- SmartCafé : suivi facultatif du stock (NULL = illimité).
-- Exécuter une seule fois dans MySQL Workbench après une sauvegarde.
USE smartcafe_db;
DROP PROCEDURE IF EXISTS smartcafe_add_inventory;
DELIMITER $$
CREATE PROCEDURE smartcafe_add_inventory()
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'products' AND COLUMN_NAME = 'stock_quantity'
  ) THEN
    ALTER TABLE products ADD COLUMN stock_quantity INT UNSIGNED NULL DEFAULT NULL;
  END IF;
END $$
DELIMITER ;
CALL smartcafe_add_inventory();
DROP PROCEDURE IF EXISTS smartcafe_add_inventory;
SHOW COLUMNS FROM products LIKE 'stock_quantity';
