USE smartcafe_db;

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

SHOW COLUMNS FROM table_email_access;
