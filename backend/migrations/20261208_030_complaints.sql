CREATE TABLE IF NOT EXISTS complaints (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  client_id INT UNSIGNED NULL,
  reservation_id INT UNSIGNED NULL,
  order_id INT UNSIGNED NULL,
  subject VARCHAR(120) NOT NULL,
  description TEXT NOT NULL,
  status ENUM('OPEN','IN_PROGRESS','RESOLVED','CLOSED') NOT NULL DEFAULT 'OPEN',
  response TEXT NULL,
  responded_at DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX ix_complaints_client (client_id,id),
  INDEX ix_complaints_booking (reservation_id,id),
  FOREIGN KEY (client_id) REFERENCES users(id),
  FOREIGN KEY (reservation_id) REFERENCES reservations(id),
  FOREIGN KEY (order_id) REFERENCES orders(id)
) ENGINE=InnoDB;
