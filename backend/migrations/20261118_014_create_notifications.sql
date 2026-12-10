-- EXÉCUTER APRÈS SAUVEGARDE. Migration non destructive, exécution répétable.
-- Aucun contact personnel n'est stocké dans le texte de notification.
CREATE TABLE IF NOT EXISTS notifications (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  event_key VARCHAR(100) NOT NULL,
  kind VARCHAR(35) NOT NULL,
  title VARCHAR(180) NOT NULL,
  message TEXT NOT NULL,
  resource_id INT UNSIGNED NULL,
  read_at DATETIME NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  UNIQUE KEY uq_notifications_event_key (event_key),
  INDEX idx_notifications_created_at (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
