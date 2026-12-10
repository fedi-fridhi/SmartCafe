-- SmartCafe V19 - Ajout non destructif du nom pour les nouvelles commandes visiteurs.
-- Sauvegarder smartcafe_db avant toute migration. Ne pas reimporter un ancien dump DROP TABLE.
USE smartcafe_db;
DELIMITER $$
DROP PROCEDURE IF EXISTS smartcafe_add_guest_name $$
CREATE PROCEDURE smartcafe_add_guest_name()
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'orders' AND COLUMN_NAME = 'guest_name'
  ) THEN
    ALTER TABLE orders ADD COLUMN guest_name VARCHAR(100) NULL DEFAULT NULL;
  END IF;
END $$
CALL smartcafe_add_guest_name() $$
DROP PROCEDURE IF EXISTS smartcafe_add_guest_name $$
DELIMITER ;
SHOW COLUMNS FROM orders LIKE 'guest_name';
