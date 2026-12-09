-- SmartCafe V29 : migrations existantes 039, 040, 041.
-- Sauvegarder la base avant execution. Executer dans la meme session.
USE `smartcafe_db`;

-- Index for bounded expiry scans, additive and idempotent. No historical rows deleted.
SET @sc_reservation_expiry_idx := (
  SELECT COUNT(*) FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'reservations'
    AND INDEX_NAME = 'ix_reservations_status_start'
);
SET @sc_reservation_expiry_sql := IF(@sc_reservation_expiry_idx = 0,
  'CREATE INDEX ix_reservations_status_start ON reservations (status, starts_at, id)', 'SELECT 1');
PREPARE sc_reservation_expiry_stmt FROM @sc_reservation_expiry_sql;
EXECUTE sc_reservation_expiry_stmt;
DEALLOCATE PREPARE sc_reservation_expiry_stmt;


-- Existing outbox rows are legacy confirmation events. No data deleted.
SET @sc_exists := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='email_outbox' AND COLUMN_NAME='event_type');
SET @sc_ddl := IF(@sc_exists = 0, 'ALTER TABLE email_outbox ADD COLUMN event_type VARCHAR(20) NOT NULL DEFAULT ''confirmee''', 'SELECT 1');
PREPARE sc_stmt FROM @sc_ddl;
EXECUTE sc_stmt;
DEALLOCATE PREPARE sc_stmt;
SET @sc_exists := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='email_outbox' AND COLUMN_NAME='encrypted_payload');
SET @sc_ddl := IF(@sc_exists = 0, 'ALTER TABLE email_outbox ADD COLUMN encrypted_payload TEXT NULL', 'SELECT 1');
PREPARE sc_stmt FROM @sc_ddl;
EXECUTE sc_stmt;
DEALLOCATE PREPARE sc_stmt;
SET @sc_exists := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='email_outbox' AND COLUMN_NAME='next_attempt_at');
SET @sc_ddl := IF(@sc_exists = 0, 'ALTER TABLE email_outbox ADD COLUMN next_attempt_at DATETIME(3) NULL', 'SELECT 1');
PREPARE sc_stmt FROM @sc_ddl;
EXECUTE sc_stmt;
DEALLOCATE PREPARE sc_stmt;
SET @sc_exists := (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='email_outbox' AND INDEX_NAME='uq_email_outbox_event');
SET @sc_ddl := IF(@sc_exists = 0, 'ALTER TABLE email_outbox ADD UNIQUE KEY uq_email_outbox_event (reservation_id,event_type)', 'SELECT 1');
PREPARE sc_stmt FROM @sc_ddl;
EXECUTE sc_stmt;
DEALLOCATE PREPARE sc_stmt;
SET @sc_exists := (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='email_outbox' AND INDEX_NAME='uq_email_outbox_reservation');
SET @sc_ddl := IF(@sc_exists > 0, 'ALTER TABLE email_outbox DROP INDEX uq_email_outbox_reservation', 'SELECT 1');
PREPARE sc_stmt FROM @sc_ddl;
EXECUTE sc_stmt;
DEALLOCATE PREPARE sc_stmt;
SET @sc_exists := (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='email_outbox' AND INDEX_NAME='ix_email_outbox_retry');
SET @sc_ddl := IF(@sc_exists = 0, 'ALTER TABLE email_outbox ADD KEY ix_email_outbox_retry (status,next_attempt_at)', 'SELECT 1');
PREPARE sc_stmt FROM @sc_ddl;
EXECUTE sc_stmt;
DEALLOCATE PREPARE sc_stmt;


-- No fabricated historical timestamps. No data deleted.
SET @sc_exists := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='orders' AND COLUMN_NAME='occupancy_started_at');
SET @sc_ddl := IF(@sc_exists = 0, 'ALTER TABLE orders ADD COLUMN occupancy_started_at DATETIME(3) NULL', 'SELECT 1');
PREPARE sc_stmt FROM @sc_ddl;
EXECUTE sc_stmt;
DEALLOCATE PREPARE sc_stmt;
SET @sc_exists := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='orders' AND COLUMN_NAME='served_at');
SET @sc_ddl := IF(@sc_exists = 0, 'ALTER TABLE orders ADD COLUMN served_at DATETIME(3) NULL', 'SELECT 1');
PREPARE sc_stmt FROM @sc_ddl;
EXECUTE sc_stmt;
DEALLOCATE PREPARE sc_stmt;
SET @sc_exists := (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='orders' AND INDEX_NAME='ix_orders_consumption_session');
SET @sc_ddl := IF(@sc_exists = 0, 'ALTER TABLE orders ADD KEY ix_orders_consumption_session (table_id,occupancy_started_at,served_at)', 'SELECT 1');
PREPARE sc_stmt FROM @sc_ddl;
EXECUTE sc_stmt;
DEALLOCATE PREPARE sc_stmt;


-- Verifications
SHOW COLUMNS FROM orders WHERE Field IN ('served_at','occupancy_started_at');
SHOW COLUMNS FROM email_outbox WHERE Field IN ('event_type','encrypted_payload','next_attempt_at');
SHOW INDEX FROM orders WHERE Key_name='ix_orders_consumption_session';
SHOW INDEX FROM email_outbox WHERE Key_name='uq_email_outbox_event';
SHOW INDEX FROM reservations WHERE Key_name='ix_reservations_status_start';
-- Additive; existing orders and financial data are untouched.
CREATE TABLE IF NOT EXISTS table_order_access (
 table_id INT UNSIGNED NOT NULL PRIMARY KEY,
 occupation_started_at DATETIME(3) NOT NULL,
 token_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 expires_at DATETIME(3) NOT NULL,
 issued_by INT UNSIGNED NOT NULL,
 issued_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS order_submissions (
 request_key VARCHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
 scope_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 request_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 table_id INT UNSIGNED NOT NULL,
 occupation_started_at DATETIME(3) NOT NULL,
 client_id INT UNSIGNED NULL,
 order_id INT UNSIGNED NOT NULL,
 staff_id INT UNSIGNED NULL,
 exception_reason VARCHAR(200) NULL,
 created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 UNIQUE KEY uq_order_submissions_order (order_id),
 KEY ix_order_submissions_table (table_id, occupation_started_at, created_at),
 KEY ix_order_submissions_client (client_id, created_at)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS guest_tracking_sessions (
 token_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
 scope_kind ENUM('booking','order') NOT NULL,
 encrypted_scope TEXT NOT NULL,
 expires_at DATETIME(3) NOT NULL,
 KEY ix_guest_tracking_expiry (expires_at)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS revoked_auth_sessions (
 token_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
 expires_at DATETIME(3) NOT NULL,
 KEY ix_revoked_auth_expiry (expires_at)
) ENGINE=InnoDB;

-- Vérification de la migration 042
SELECT TABLE_NAME FROM information_schema.TABLES
WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN
('table_order_access','order_submissions','guest_tracking_sessions','revoked_auth_sessions');


-- Demandes distinctes des ventes. Aucune réservation de stock avant autorisation.
CREATE TABLE IF NOT EXISTS order_approvals (
 id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
 request_key VARCHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 scope_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 request_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 table_id INT UNSIGNED NOT NULL,
 occupation_started_at DATETIME(3) NOT NULL,
 access_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL,
 client_id INT UNSIGNED NULL,
 staff_id INT UNSIGNED NULL,
 customer_name VARCHAR(100) NOT NULL,
 guest_name VARCHAR(100) NULL,
 items_json JSON NOT NULL,
 preview_json JSON NOT NULL,
 amount DECIMAL(8,2) NOT NULL,
 balance DECIMAL(8,2) NOT NULL,
 reason VARCHAR(200) NOT NULL,
 status ENUM('pending','approved','refused','expired') NOT NULL DEFAULT 'pending',
 expires_at DATETIME(3) NOT NULL,
 decided_by INT UNSIGNED NULL,
 decided_at DATETIME(3) NULL,
 decision_reason VARCHAR(200) NULL,
 order_id INT UNSIGNED NULL,
 created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 UNIQUE KEY uq_approval_request (request_key),
 UNIQUE KEY uq_approval_order (order_id),
 KEY ix_approval_table (table_id, occupation_started_at, status, expires_at),
 KEY ix_approval_client (client_id, created_at),
 KEY ix_approval_table_rate (table_id, occupation_started_at, created_at),
 KEY ix_approval_expiry (status, expires_at)
) ENGINE=InnoDB;
-- Extension additive du stockage de sessions Guest; les deux anciennes valeurs restent valides.
SET @sc_has_approval := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='guest_tracking_sessions' AND COLUMN_NAME='scope_kind' AND COLUMN_TYPE LIKE '%approval%');
SET @sc_ddl := IF(@sc_has_approval=0, 'ALTER TABLE guest_tracking_sessions MODIFY scope_kind ENUM(''booking'',''order'',''approval'') NOT NULL', 'SELECT 1');
PREPARE sc_stmt FROM @sc_ddl;
EXECUTE sc_stmt;
DEALLOCATE PREPARE sc_stmt;
