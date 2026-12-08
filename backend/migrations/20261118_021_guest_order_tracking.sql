-- SmartCafé : suivi des commandes visiteurs, sans compte. Non destructif.
-- Exécuter APRÈS les migrations V8 et une sauvegarde MySQL Workbench.
USE smartcafe_db;
DELIMITER $$
DROP PROCEDURE IF EXISTS smartcafe_add_guest_tracking$$
CREATE PROCEDURE smartcafe_add_guest_tracking()
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'orders' AND COLUMN_NAME = 'guest_tracking_hash'
  ) THEN
    ALTER TABLE orders ADD COLUMN guest_tracking_hash CHAR(64) NULL;
  END IF;
END$$
DELIMITER ;
CALL smartcafe_add_guest_tracking();
DROP PROCEDURE smartcafe_add_guest_tracking;
SHOW COLUMNS FROM orders LIKE 'guest_tracking_hash';
