-- SmartCafé : sécuriser les reprises réseau des encaissements.
-- Vérifiez les migrations précédentes et exportez votre base AVANT l'exécution.
USE smartcafe_db;

DELIMITER $$
DROP PROCEDURE IF EXISTS smartcafe_add_payment_request_key$$
CREATE PROCEDURE smartcafe_add_payment_request_key()
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'payment_records' AND COLUMN_NAME = 'request_key') THEN
    ALTER TABLE payment_records ADD COLUMN request_key VARCHAR(36) NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'payment_records' AND INDEX_NAME = 'uq_payment_request_key') THEN
    ALTER TABLE payment_records ADD UNIQUE KEY uq_payment_request_key (request_key);
  END IF;
END$$
DELIMITER ;
CALL smartcafe_add_payment_request_key();
DROP PROCEDURE smartcafe_add_payment_request_key;
SELECT COLUMN_NAME, COLUMN_TYPE FROM information_schema.COLUMNS
WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'payment_records' AND COLUMN_NAME = 'request_key';
