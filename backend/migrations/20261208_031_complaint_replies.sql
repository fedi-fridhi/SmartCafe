CREATE TABLE IF NOT EXISTS complaint_replies (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  complaint_id INT UNSIGNED NOT NULL,
  response TEXT NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX ix_replies_complaint (complaint_id,id),
  FOREIGN KEY (complaint_id) REFERENCES complaints(id)
) ENGINE=InnoDB;
