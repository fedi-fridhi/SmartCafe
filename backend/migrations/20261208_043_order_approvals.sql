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
