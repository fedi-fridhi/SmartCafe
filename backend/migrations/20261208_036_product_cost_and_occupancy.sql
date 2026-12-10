ALTER TABLE products
  ADD COLUMN cost_price DECIMAL(6,2) NULL AFTER price;
ALTER TABLE order_items
  ADD COLUMN unit_cost DECIMAL(6,2) NULL AFTER unit_price;
ALTER TABLE cafe_tables
  ADD COLUMN occupied_since DATETIME(3) NULL AFTER cleanliness;
CREATE TABLE IF NOT EXISTS table_occupancy_sessions (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  table_id INT UNSIGNED NOT NULL,
  started_at DATETIME(3) NOT NULL,
  ended_at DATETIME(3) NOT NULL,
  duration_minutes INT UNSIGNED NOT NULL,
  INDEX ix_occupancy_table_ended (table_id, ended_at),
  FOREIGN KEY (table_id) REFERENCES cafe_tables(id)
) ENGINE=InnoDB;
