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
