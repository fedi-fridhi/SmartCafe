-- V8 additional changes. Execute AFTER V7 reconciliation and backup. MySQL 8.0 / Workbench.
USE smartcafe_db;
DELIMITER $$
DROP PROCEDURE IF EXISTS smartcafe_v8_schema$$
CREATE PROCEDURE smartcafe_v8_schema()
BEGIN
 DECLARE n INT DEFAULT 0;
 SELECT COUNT(*) INTO n FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='notifications' AND COLUMN_NAME='recipient_user_id';
 IF n=0 THEN ALTER TABLE notifications ADD COLUMN recipient_user_id INT UNSIGNED NULL DEFAULT NULL; END IF;
 SELECT COUNT(*) INTO n FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='notifications' AND INDEX_NAME='ix_notification_recipient';
 IF n=0 THEN CREATE INDEX ix_notification_recipient ON notifications (recipient_user_id, created_at); END IF;
 SELECT COUNT(*) INTO n FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='payment_records' AND COLUMN_NAME='kind';
 IF n=0 THEN ALTER TABLE payment_records ADD COLUMN kind ENUM('payment','refund') NOT NULL DEFAULT 'payment'; END IF;
 SELECT COUNT(*) INTO n FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='payment_records' AND INDEX_NAME='ix_payment_order';
 IF n=0 THEN CREATE INDEX ix_payment_order ON payment_records (order_id); END IF;
 -- Keep an alternate FK-supporting index before dropping the old UNIQUE index.
 SELECT COUNT(*) INTO n FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='payment_records' AND INDEX_NAME='uq_payment_order';
 IF n>0 THEN ALTER TABLE payment_records DROP INDEX uq_payment_order; END IF;
END$$
DELIMITER ;
CALL smartcafe_v8_schema();
DROP PROCEDURE smartcafe_v8_schema;
SHOW COLUMNS FROM notifications LIKE 'recipient_user_id';
SHOW COLUMNS FROM payment_records LIKE 'kind';
SHOW INDEX FROM payment_records WHERE Column_name='order_id';
