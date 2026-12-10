-- SmartCafé V18 : code de vérification des réservations sans compte.
-- Sauvegarder smartcafe_db avant application. Rejouable en MySQL 8.0.
USE smartcafe_db;
DELIMITER $$
DROP PROCEDURE IF EXISTS smartcafe_add_guest_reservation_code$$
CREATE PROCEDURE smartcafe_add_guest_reservation_code()
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='reservations' AND COLUMN_NAME='guest_claim_hash'
  ) THEN
    ALTER TABLE reservations ADD COLUMN guest_claim_hash CHAR(64) NULL DEFAULT NULL;
  END IF;
END$$
CALL smartcafe_add_guest_reservation_code()$$
DROP PROCEDURE IF EXISTS smartcafe_add_guest_reservation_code$$
DELIMITER ;
SHOW COLUMNS FROM reservations LIKE 'guest_claim_hash';
