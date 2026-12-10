-- No fabricated historical timestamps. No data deleted.
SET @sc_exists := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='orders' AND COLUMN_NAME='occupancy_started_at');
SET @sc_ddl := IF(@sc_exists = 0, 'ALTER TABLE orders ADD COLUMN occupancy_started_at DATETIME(3) NULL', 'SELECT 1');
PREPARE sc_stmt FROM @sc_ddl;
EXECUTE sc_stmt;
DEALLOCATE PREPARE sc_stmt;
SET @sc_exists := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='orders' AND COLUMN_NAME='served_at');
SET @sc_ddl := IF(@sc_exists = 0, 'ALTER TABLE orders ADD COLUMN served_at DATETIME(3) NULL', 'SELECT 1');
PREPARE sc_stmt FROM @sc_ddl;
EXECUTE sc_stmt;
DEALLOCATE PREPARE sc_stmt;
SET @sc_exists := (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='orders' AND INDEX_NAME='ix_orders_consumption_session');
SET @sc_ddl := IF(@sc_exists = 0, 'ALTER TABLE orders ADD KEY ix_orders_consumption_session (table_id,occupancy_started_at,served_at)', 'SELECT 1');
PREPARE sc_stmt FROM @sc_ddl;
EXECUTE sc_stmt;
DEALLOCATE PREPARE sc_stmt;
