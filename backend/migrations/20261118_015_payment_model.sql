-- Sauvegarder smartcafe_db avant d'exécuter cette migration UNE fois.
-- Sépare préparation de commande et règlement; conserve le statut historique 'payee'.
ALTER TABLE orders ADD COLUMN payment_status ENUM('non_paye','partiel','paye','rembourse') NOT NULL DEFAULT 'non_paye';
UPDATE orders SET payment_status = 'paye' WHERE status = 'payee';
CREATE TABLE IF NOT EXISTS payment_records (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  order_id INT UNSIGNED NOT NULL,
  amount DECIMAL(8,2) NOT NULL,
  method VARCHAR(20) NOT NULL,
  recorded_by INT UNSIGNED NOT NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  UNIQUE KEY uq_payment_order (order_id),
  CONSTRAINT fk_payment_order FOREIGN KEY (order_id) REFERENCES orders(id),
  CONSTRAINT fk_payment_actor FOREIGN KEY (recorded_by) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
-- Historical orders previously marked 'payee' remain paid, but no retroactive receipts are fabricated.
