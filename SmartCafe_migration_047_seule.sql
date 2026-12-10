USE smartcafe_db;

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
