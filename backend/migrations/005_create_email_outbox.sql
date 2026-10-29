-- Migration 005 : suivi des e-mails de confirmation de réservation.
-- Ne modifie aucune donnée existante.

CREATE TABLE IF NOT EXISTS `email_outbox` (
  `id`                  INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `reservation_id`      INT UNSIGNED NOT NULL,
  `recipient`           VARCHAR(255) NOT NULL,
  `status`              ENUM('pending', 'sending', 'sent', 'failed') NOT NULL DEFAULT 'pending',
  `attempts`            SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  `provider_message_id`  VARCHAR(255) NULL,
  `last_error`          TEXT NULL,
  `sent_at`             DATETIME NULL,
  `created_at`          TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at`          TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_email_outbox_reservation` (`reservation_id`),
  KEY `ix_email_outbox_status` (`status`),
  CONSTRAINT `fk_email_outbox_reservation`
    FOREIGN KEY (`reservation_id`) REFERENCES `reservations` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
