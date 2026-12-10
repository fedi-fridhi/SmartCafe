-- Index for bounded expiry scans, additive and idempotent. No historical rows deleted.
SET @sc_reservation_expiry_idx := (
  SELECT COUNT(*) FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'reservations'
    AND INDEX_NAME = 'ix_reservations_status_start'
);
SET @sc_reservation_expiry_sql := IF(@sc_reservation_expiry_idx = 0,
  'CREATE INDEX ix_reservations_status_start ON reservations (status, starts_at, id)', 'SELECT 1');
PREPARE sc_reservation_expiry_stmt FROM @sc_reservation_expiry_sql;
EXECUTE sc_reservation_expiry_stmt;
DEALLOCATE PREPARE sc_reservation_expiry_stmt;
