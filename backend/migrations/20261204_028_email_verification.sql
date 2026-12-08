-- Idempotent, additive MySQL migration; no user is falsely marked verified.
CREATE TABLE IF NOT EXISTS user_email_verifications (
  user_id INT UNSIGNED NOT NULL PRIMARY KEY,
  email VARCHAR(255) NOT NULL,
  verified_at DATETIME(3) NULL,
  code_hash CHAR(64) NULL,
  expires_at DATETIME(3) NULL,
  sent_at DATETIME(3) NULL,
  window_started_at DATETIME(3) NULL,
  send_count INT UNSIGNED NOT NULL DEFAULT 0,
  failed_attempts INT UNSIGNED NOT NULL DEFAULT 0,
  CONSTRAINT fk_user_email_verification_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
