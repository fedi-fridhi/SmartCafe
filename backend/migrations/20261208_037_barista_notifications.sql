-- Migration additive non destructive : notifications ciblées par rôle (barista / gérant).
SET @col_exists := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'notifications' AND COLUMN_NAME = 'recipient_role'
);
SET @sql := IF(@col_exists = 0,
  'ALTER TABLE notifications ADD COLUMN recipient_role VARCHAR(20) NULL DEFAULT NULL AFTER recipient_user_id',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @idx_exists := (
  SELECT COUNT(*) FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'notifications' AND INDEX_NAME = 'ix_notification_role'
);
SET @sql_idx := IF(@idx_exists = 0,
  'CREATE INDEX ix_notification_role ON notifications (recipient_role, created_at)',
  'SELECT 1');
PREPARE stmt_idx FROM @sql_idx;
EXECUTE stmt_idx;
DEALLOCATE PREPARE stmt_idx;
