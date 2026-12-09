USE smartcafe_db;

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
