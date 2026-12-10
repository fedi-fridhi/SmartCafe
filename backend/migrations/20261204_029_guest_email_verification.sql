CREATE TABLE IF NOT EXISTS guest_email_verifications (
  email VARCHAR(255) NOT NULL PRIMARY KEY,
  code_hash CHAR(64) NULL,
  code_expires_at DATETIME(3) NULL,
  sent_at DATETIME(3) NULL,
  window_started_at DATETIME(3) NULL,
  send_count INT UNSIGNED NOT NULL DEFAULT 0,
  failed_attempts INT UNSIGNED NOT NULL DEFAULT 0,
  proof_hash CHAR(64) NULL,
  proof_expires_at DATETIME(3) NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
