-- SmartCafé V7: safe-update compatible reconciliation (use INSTEAD of 018 on fresh V6 installations).
-- Can also repair a partial previous execution; no user data removal. Backup first.
-- SmartCafe: reconciliation of the ACTUAL 2026-11-18 MySQL 8.0 dump with the V5 TypeORM models.
-- BACK UP smartcafe_db BEFORE running this script in MySQL Workbench.
-- Run against the SAME schema the NestJS backend connects to.
-- Non-destructive: no DROP TABLE, DELETE, or TRUNCATE. Repeatable on MySQL 8.0.
-- This replaces running 20261118_add_order_ready_status and 014-017 separately on the supplied dump.
USE smartcafe_db;

DELIMITER $$
DROP PROCEDURE IF EXISTS smartcafe_reconcile_schema$$
CREATE PROCEDURE smartcafe_reconcile_schema()
BEGIN
    DECLARE col_count INT DEFAULT 0;
    DECLARE index_count INT DEFAULT 0;
    DECLARE enum_definition TEXT;

    SELECT COUNT(*) INTO col_count FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'products' AND COLUMN_NAME = 'archived';
    IF col_count = 0 THEN
      ALTER TABLE products ADD COLUMN archived TINYINT(1) NOT NULL DEFAULT 0;
    END IF;

    SELECT COUNT(*) INTO col_count FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'cafe_tables' AND COLUMN_NAME = 'archived';
    IF col_count = 0 THEN
      ALTER TABLE cafe_tables ADD COLUMN archived TINYINT(1) NOT NULL DEFAULT 0;
    END IF;

    SELECT COUNT(*) INTO col_count FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'cafe_tables' AND COLUMN_NAME = 'cleanliness';
    IF col_count = 0 THEN
      ALTER TABLE cafe_tables ADD COLUMN cleanliness ENUM('propre','a_nettoyer','nettoyage_en_cours') NOT NULL DEFAULT 'propre';
      -- Backfill occurs below to support an earlier partially failed migration.
    END IF;

    SELECT COUNT(*) INTO col_count FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'orders' AND COLUMN_NAME = 'payment_status';
    IF col_count = 0 THEN
      ALTER TABLE orders ADD COLUMN payment_status ENUM('non_paye','partiel','paye','rembourse') NOT NULL DEFAULT 'non_paye';
      -- Backfill occurs below to support an earlier partially failed migration.
    END IF;

    -- Use primary-key id in WHERE: compatible with MySQL Workbench safe update mode.
    UPDATE cafe_tables SET cleanliness = 'nettoyage_en_cours', status = 'libre'
      WHERE id > 0 AND status = 'en_nettoyage';
    UPDATE orders SET payment_status = 'paye'
      WHERE id > 0 AND status = 'payee' AND payment_status = 'non_paye';

    SELECT COLUMN_TYPE INTO enum_definition FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'orders' AND COLUMN_NAME = 'status';
    IF LOCATE('''prete''', enum_definition) = 0 THEN
      ALTER TABLE orders MODIFY COLUMN status ENUM('en_attente','en_preparation','prete','servie','payee','annulee') NOT NULL DEFAULT 'en_attente';
    END IF;

    SELECT COUNT(*) INTO index_count FROM information_schema.STATISTICS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'products' AND INDEX_NAME = 'ix_products_archived';
    IF index_count = 0 THEN CREATE INDEX ix_products_archived ON products (archived); END IF;

    SELECT COUNT(*) INTO index_count FROM information_schema.STATISTICS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'cafe_tables' AND INDEX_NAME = 'ix_tables_archived';
    IF index_count = 0 THEN CREATE INDEX ix_tables_archived ON cafe_tables (archived); END IF;
END$$
DELIMITER ;

CALL smartcafe_reconcile_schema();
DROP PROCEDURE smartcafe_reconcile_schema;

-- Persistent notifications, separate from optional SMTP delivery.
CREATE TABLE IF NOT EXISTS notifications (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  event_key VARCHAR(100) NOT NULL,
  kind VARCHAR(35) NOT NULL,
  title VARCHAR(180) NOT NULL,
  message TEXT NOT NULL,
  resource_id INT UNSIGNED DEFAULT NULL,
  read_at DATETIME DEFAULT NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  UNIQUE KEY uq_notifications_event_key (event_key),
  INDEX idx_notifications_created_at (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Receipts for new payments. Legacy paid orders are flagged as paid, but no receipts are invented.
CREATE TABLE IF NOT EXISTS payment_records (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  order_id INT UNSIGNED NOT NULL,
  amount DECIMAL(8,2) NOT NULL,
  method VARCHAR(20) NOT NULL,
  recorded_by INT UNSIGNED NOT NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  UNIQUE KEY uq_payment_order (order_id),
  CONSTRAINT fk_payment_order FOREIGN KEY (order_id) REFERENCES orders(id),
  CONSTRAINT fk_payment_actor FOREIGN KEY (recorded_by) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Register notifications for currently pending older reservations once; no duplicate notifications.
INSERT IGNORE INTO notifications (event_key, kind, title, message, resource_id)
SELECT CONCAT('reservation.created.', id), 'reservation_created', 'Nouvelle réservation',
       CONCAT('Réservation ', reference, ' : ', party_size, ' personne(s)'), id
FROM reservations WHERE status = 'en_attente';

-- Consistency checks: each of these should return a row.
SELECT 'products.archived' AS check_name, COUNT(*) AS found FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME='products' AND COLUMN_NAME='archived'
UNION ALL
SELECT 'cafe_tables.archived', COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME='cafe_tables' AND COLUMN_NAME='archived'
UNION ALL
SELECT 'cafe_tables.cleanliness', COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME='cafe_tables' AND COLUMN_NAME='cleanliness'
UNION ALL
SELECT 'orders.payment_status', COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME='orders' AND COLUMN_NAME='payment_status';

SELECT TABLE_NAME FROM information_schema.TABLES
 WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME IN ('notifications', 'payment_records');
