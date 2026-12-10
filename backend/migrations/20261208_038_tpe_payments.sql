-- Migration additive non destructive : workflow de paiement physique TPE / Espèces.
-- Conserve les tables et données historiques (payment_records, card_checkouts).

CREATE TABLE IF NOT EXISTS tpe_payment_requests (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  reference VARCHAR(36) NOT NULL UNIQUE,
  order_id INT UNSIGNED NOT NULL,
  table_id INT UNSIGNED NOT NULL,
  requested_by_user_id INT UNSIGNED NULL,
  confirmed_by_user_id INT UNSIGNED NULL,
  method ENUM('CASH', 'CARD_TPE') NOT NULL,
  initial_amount DECIMAL(8,2) NOT NULL,
  discount_amount DECIMAL(8,2) NOT NULL DEFAULT 0.00,
  tip_amount DECIMAL(8,2) NOT NULL DEFAULT 0.00,
  total_amount DECIMAL(8,2) NOT NULL,
  tpe_reference VARCHAR(80) NULL,
  status ENUM('PENDING', 'COMPLETED', 'FAILED', 'CANCELLED', 'REFUNDED') NOT NULL DEFAULT 'PENDING',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  confirmed_at DATETIME(3) NULL,
  INDEX ix_tpe_order_status (order_id, status),
  INDEX ix_tpe_status_created (status, created_at),
  CONSTRAINT fk_tpe_order FOREIGN KEY (order_id) REFERENCES orders(id),
  CONSTRAINT fk_tpe_table FOREIGN KEY (table_id) REFERENCES cafe_tables(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

SET @col_tpe := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'payment_records' AND COLUMN_NAME = 'tpe_reference'
);
SET @sql_tpe := IF(@col_tpe = 0,
  'ALTER TABLE payment_records ADD COLUMN tpe_reference VARCHAR(80) NULL AFTER request_key',
  'SELECT 1');
PREPARE stmt_tpe FROM @sql_tpe;
EXECUTE stmt_tpe;
DEALLOCATE PREPARE stmt_tpe;
