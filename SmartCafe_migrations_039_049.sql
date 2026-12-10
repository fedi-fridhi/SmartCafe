USE smartcafe_db;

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


-- Autorisation distincte de la création effective ; approved + order_id NULL = autorisée, non finalisée.
SET @sc_ddl := IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='order_approvals' AND COLUMN_NAME='code_hash'), 'SELECT 1', 'ALTER TABLE order_approvals ADD COLUMN code_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL');
PREPARE sc_stmt FROM @sc_ddl;
EXECUTE sc_stmt;
DEALLOCATE PREPARE sc_stmt;
SET @sc_ddl := IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='order_approvals' AND COLUMN_NAME='code_expires_at'), 'SELECT 1', 'ALTER TABLE order_approvals ADD COLUMN code_expires_at DATETIME(3) NULL');
PREPARE sc_stmt FROM @sc_ddl;
EXECUTE sc_stmt;
DEALLOCATE PREPARE sc_stmt;
SET @sc_ddl := IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='order_approvals' AND COLUMN_NAME='code_attempts'), 'SELECT 1', 'ALTER TABLE order_approvals ADD COLUMN code_attempts TINYINT UNSIGNED NOT NULL DEFAULT 0');
PREPARE sc_stmt FROM @sc_ddl;
EXECUTE sc_stmt;
DEALLOCATE PREPARE sc_stmt;
SET @sc_ddl := IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='order_approvals' AND COLUMN_NAME='code_issues'), 'SELECT 1', 'ALTER TABLE order_approvals ADD COLUMN code_issues TINYINT UNSIGNED NOT NULL DEFAULT 0');
PREPARE sc_stmt FROM @sc_ddl;
EXECUTE sc_stmt;
DEALLOCATE PREPARE sc_stmt;
SET @sc_ddl := IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='order_approvals' AND COLUMN_NAME='code_issued_by'), 'SELECT 1', 'ALTER TABLE order_approvals ADD COLUMN code_issued_by INT UNSIGNED NULL');
PREPARE sc_stmt FROM @sc_ddl;
EXECUTE sc_stmt;
DEALLOCATE PREPARE sc_stmt;
SET @sc_ddl := IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='complaints' AND COLUMN_NAME='reason'), 'SELECT 1', 'ALTER TABLE complaints ADD COLUMN reason VARCHAR(20) NULL');
PREPARE sc_stmt FROM @sc_ddl;
EXECUTE sc_stmt;
DEALLOCATE PREPARE sc_stmt;
SET @sc_ddl := IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='complaint_replies' AND COLUMN_NAME='author_kind'), 'SELECT 1', 'ALTER TABLE complaint_replies ADD COLUMN author_kind ENUM(''manager'',''customer'') NOT NULL DEFAULT ''manager''');
PREPARE sc_stmt FROM @sc_ddl;
EXECUTE sc_stmt;
DEALLOCATE PREPARE sc_stmt;
SET @sc_ddl := IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='complaints' AND COLUMN_NAME='status' AND COLUMN_TYPE LIKE '%REJECTED%'), 'SELECT 1', 'ALTER TABLE complaints MODIFY status ENUM(''OPEN'',''IN_PROGRESS'',''RESOLVED'',''CLOSED'',''REJECTED'') NOT NULL DEFAULT ''OPEN''');
PREPARE sc_stmt FROM @sc_ddl;
EXECUTE sc_stmt;
DEALLOCATE PREPARE sc_stmt;


-- Additive. Staff authorizes an address for one table occupation; browser token is hashed.
CREATE TABLE IF NOT EXISTS table_email_access (
 table_id INT UNSIGNED NOT NULL,
 email VARCHAR(255) NOT NULL,
 occupation_started_at DATETIME(3) NOT NULL,
 token_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL,
 client_id INT UNSIGNED NULL,
 expires_at DATETIME(3) NOT NULL,
 issued_by INT UNSIGNED NOT NULL,
 PRIMARY KEY (table_id,email),
 UNIQUE KEY uq_table_email_token (token_hash),
 KEY ix_table_email_expiry (expires_at)
) ENGINE=InnoDB;


-- Additive: request by customer, decision by staff. No historical data deleted.
CREATE TABLE IF NOT EXISTS table_access_requests (
 id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
 request_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 table_id INT UNSIGNED NOT NULL,
 email VARCHAR(255) NOT NULL,
 customer_name VARCHAR(100) NOT NULL,
 client_id INT UNSIGNED NULL,
 occupation_started_at DATETIME(3) NULL,
 status ENUM('pending','approved','refused','expired') NOT NULL DEFAULT 'pending',
 created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 expires_at DATETIME(3) NOT NULL,
 decided_by INT UNSIGNED NULL,
 decided_at DATETIME(3) NULL,
 UNIQUE KEY uq_table_request_hash (request_hash),
 KEY ix_table_request_pending (table_id,status,expires_at),
 KEY ix_table_request_email (email,created_at)
) ENGINE=InnoDB;


-- Additive, resumable migration. Existing sales and notifications remain intact.
CREATE TABLE IF NOT EXISTS notification_user_state (
 notification_id INT UNSIGNED NOT NULL, user_id INT UNSIGNED NOT NULL,
 read_at DATETIME(3) NULL, deleted_at DATETIME(3) NULL,
 PRIMARY KEY(notification_id,user_id), KEY ix_notif_user(user_id,deleted_at,read_at),
 CONSTRAINT fk_nus_notification FOREIGN KEY(notification_id) REFERENCES notifications(id) ON DELETE CASCADE,
 CONSTRAINT fk_nus_user FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS order_staff_archive (
 order_id INT UNSIGNED NOT NULL, user_id INT UNSIGNED NOT NULL, role ENUM('serveur','barista') NOT NULL,
 archived_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), PRIMARY KEY(order_id,user_id,role),
 KEY ix_archive_user(user_id,role,archived_at),
 CONSTRAINT fk_osa_order FOREIGN KEY(order_id) REFERENCES orders(id) ON DELETE CASCADE,
 CONSTRAINT fk_osa_user FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;
SET @sc_ddl := IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='payment_records' AND COLUMN_NAME='recorded_by_name')=0,'ALTER TABLE payment_records ADD COLUMN recorded_by_name VARCHAR(100) NULL','SELECT 1');
PREPARE sc_stmt FROM @sc_ddl; EXECUTE sc_stmt; DEALLOCATE PREPARE sc_stmt;
SET @sc_ddl := IF((SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='payment_records' AND INDEX_NAME='ix_payment_actor_period')=0,'ALTER TABLE payment_records ADD KEY ix_payment_actor_period(recorded_by,created_at)','SELECT 1');
PREPARE sc_stmt FROM @sc_ddl; EXECUTE sc_stmt; DEALLOCATE PREPARE sc_stmt;
-- Reuse the existing encrypted SMTP queue for orders and reservations.
SET @sc_ddl := IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='email_outbox' AND COLUMN_NAME='reservation_id' AND IS_NULLABLE='NO')>0,'ALTER TABLE email_outbox MODIFY reservation_id INT UNSIGNED NULL','SELECT 1');
PREPARE sc_stmt FROM @sc_ddl; EXECUTE sc_stmt; DEALLOCATE PREPARE sc_stmt;
ALTER TABLE email_outbox MODIFY status ENUM('pending','sending','sent','failed','disabled') NOT NULL DEFAULT 'pending';
SET @sc_ddl := IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='email_outbox' AND COLUMN_NAME='order_id')=0,'ALTER TABLE email_outbox ADD COLUMN order_id INT UNSIGNED NULL','SELECT 1');
PREPARE sc_stmt FROM @sc_ddl; EXECUTE sc_stmt; DEALLOCATE PREPARE sc_stmt;
SET @sc_ddl := IF((SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='email_outbox' AND INDEX_NAME='uq_outbox_order_event')=0,'ALTER TABLE email_outbox ADD UNIQUE KEY uq_outbox_order_event(order_id,event_type)','SELECT 1');
PREPARE sc_stmt FROM @sc_ddl; EXECUTE sc_stmt; DEALLOCATE PREPARE sc_stmt;
CREATE TABLE IF NOT EXISTS guest_notification_state (
 scope_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 note_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 read_at DATETIME(3) NULL, deleted_at DATETIME(3) NULL,
 PRIMARY KEY(scope_hash,note_hash)
) ENGINE=InnoDB;
SET @sc_ddl := IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='payment_records' AND COLUMN_NAME='cash_received')=0,'ALTER TABLE payment_records ADD COLUMN cash_received DECIMAL(8,2) NULL','SELECT 1');
PREPARE sc_stmt FROM @sc_ddl; EXECUTE sc_stmt; DEALLOCATE PREPARE sc_stmt;
SET @sc_ddl := IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='payment_records' AND COLUMN_NAME='cash_change')=0,'ALTER TABLE payment_records ADD COLUMN cash_change DECIMAL(8,2) NULL','SELECT 1');
PREPARE sc_stmt FROM @sc_ddl; EXECUTE sc_stmt; DEALLOCATE PREPARE sc_stmt;


-- Migration 048
-- Quotas distribués, indépendants de l'instance NestJS et de la disponibilité de Redis.
-- Aucun compte, aucune commande et aucune information financière modifiés.
CREATE TABLE IF NOT EXISTS guest_rate_windows (
    key_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
    attempts INT UNSIGNED NOT NULL DEFAULT 1,
    expires_at DATETIME(3) NOT NULL,
    KEY ix_guest_rate_expiry (expires_at)
) ENGINE=InnoDB;

-- Invalidate older JWTs whenever security-relevant account fields change through the app.
SET @sc_ddl := IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='users' AND COLUMN_NAME='session_version')=0,'ALTER TABLE users ADD COLUMN session_version INT UNSIGNED NOT NULL DEFAULT 0','SELECT 1');
PREPARE sc_stmt FROM @sc_ddl; EXECUTE sc_stmt; DEALLOCATE PREPARE sc_stmt;


-- 049
-- Additive. Keep legacy historical order labels/prices unchanged.
CREATE TABLE IF NOT EXISTS coffee_flavors (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(40) NOT NULL,
    price DECIMAL(6,2) NOT NULL,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    legacy_key VARCHAR(20) CHARACTER SET ascii COLLATE ascii_bin NULL,
    legacy_seed_complete BOOLEAN NOT NULL DEFAULT TRUE,
    UNIQUE KEY uq_coffee_flavor_legacy (legacy_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS coffee_flavor_products (
    flavor_id INT UNSIGNED NOT NULL,
    product_id VARCHAR(10) NOT NULL,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    PRIMARY KEY (flavor_id,product_id),
    KEY ix_coffee_flavor_product (product_id,active),
    CONSTRAINT fk_coffee_flavor FOREIGN KEY (flavor_id) REFERENCES coffee_flavors(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- A logical product reference is checked on every write and every order, avoiding
-- a collation-sensitive FK on previously imported products tables.
-- Migrate only the existing V30 hard-coded customizations and their actual prices.
-- The seed marker prevents re-enabling associations or overriding edited prices on rerun.
START TRANSACTION;
INSERT IGNORE INTO coffee_flavors(name,price,legacy_key,legacy_seed_complete)
VALUES ('Caramel',0.70,'caramel',FALSE),('Chocolat',0.90,'chocolat',FALSE),
       ('Lait d’avoine',0.80,'lait_avoine',FALSE);
INSERT IGNORE INTO coffee_flavor_products(flavor_id,product_id,active)
SELECT f.id,p.id,TRUE FROM coffee_flavors f CROSS JOIN products p
WHERE f.legacy_key IS NOT NULL AND f.legacy_seed_complete=FALSE AND p.category='cafes' AND p.archived=FALSE;
UPDATE coffee_flavors SET legacy_seed_complete=TRUE WHERE id>0 AND legacy_seed_complete=FALSE;
COMMIT;

SET @sc_ddl := IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='order_items' AND COLUMN_NAME='flavor_name')=0,
'ALTER TABLE order_items ADD COLUMN flavor_name VARCHAR(40) NULL','SELECT 1');
PREPARE sc_stmt FROM @sc_ddl; EXECUTE sc_stmt; DEALLOCATE PREPARE sc_stmt;
SET @sc_ddl := IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='order_items' AND COLUMN_NAME='flavor_price')=0,
'ALTER TABLE order_items ADD COLUMN flavor_price DECIMAL(6,2) NULL','SELECT 1');
PREPARE sc_stmt FROM @sc_ddl; EXECUTE sc_stmt; DEALLOCATE PREPARE sc_stmt;

-- Repair an incomplete 042/043 installation if necessary.
CREATE TABLE IF NOT EXISTS guest_tracking_sessions (
 token_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
 scope_kind ENUM('booking','order','approval') NOT NULL,
 encrypted_scope TEXT NOT NULL,
 expires_at DATETIME(3) NOT NULL,
 KEY ix_guest_tracking_expiry (expires_at)
) ENGINE=InnoDB;
SET @sc_ddl := IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='guest_tracking_sessions' AND COLUMN_NAME='scope_kind' AND COLUMN_TYPE LIKE '%approval%')=0,
'ALTER TABLE guest_tracking_sessions MODIFY scope_kind ENUM(''booking'',''order'',''approval'') NOT NULL','SELECT 1');
PREPARE sc_stmt FROM @sc_ddl; EXECUTE sc_stmt; DEALLOCATE PREPARE sc_stmt;
