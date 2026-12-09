USE smartcafe_db;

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
