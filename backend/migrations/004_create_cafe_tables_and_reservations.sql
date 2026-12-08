-- Migration 004 : tables du café et réservations persistantes.
-- Ne modifie ni products ni users.

CREATE TABLE IF NOT EXISTS `cafe_tables` (
  `id`            INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `table_number`  INT UNSIGNED NOT NULL,
  `capacity`      INT UNSIGNED NOT NULL,
  `zone`          VARCHAR(100) NOT NULL,
  `status`        ENUM('libre', 'occupee', 'reservee', 'indisponible') NOT NULL DEFAULT 'libre',
  `created_at`    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at`    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_cafe_tables_number` (`table_number`),
  CONSTRAINT `chk_cafe_tables_capacity` CHECK (`capacity` > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `reservations` (
  `id`              INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `reference`       VARCHAR(32) NOT NULL,
  `visitor_name`    VARCHAR(100) NOT NULL,
  `email`           VARCHAR(255) NOT NULL,
  `phone`           VARCHAR(30) NULL DEFAULT NULL,
  `starts_at`       DATETIME NOT NULL,
  `duration_minutes` SMALLINT UNSIGNED NOT NULL DEFAULT 90,
  `party_size`      SMALLINT UNSIGNED NOT NULL,
  `table_id`        INT UNSIGNED NOT NULL,
  `status`          ENUM('en_attente', 'confirmee', 'refusee', 'annulee', 'terminee') NOT NULL DEFAULT 'en_attente',
  `client_id`       INT UNSIGNED NULL,
  `created_at`      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at`      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_reservations_reference` (`reference`),
  KEY `ix_reservations_table_time` (`table_id`, `starts_at`, `status`),
  CONSTRAINT `fk_reservations_table`
    FOREIGN KEY (`table_id`) REFERENCES `cafe_tables` (`id`),
  CONSTRAINT `fk_reservations_client`
    FOREIGN KEY (`client_id`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `chk_reservations_duration` CHECK (`duration_minutes` > 0),
  CONSTRAINT `chk_reservations_party_size` CHECK (`party_size` > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Seed initial idempotent : INSERT IGNORE conserve les modifications ultérieures.
INSERT IGNORE INTO `cafe_tables` (`table_number`, `capacity`, `zone`, `status`) VALUES
  (1, 2, 'Terrasse', 'libre'),
  (2, 2, 'Terrasse', 'occupee'),
  (3, 4, 'Terrasse', 'libre'),
  (4, 4, 'Terrasse', 'reservee'),
  (5, 2, 'Salle', 'libre'),
  (6, 6, 'Salle', 'occupee'),
  (7, 4, 'Salle', 'libre'),
  (8, 2, 'Salle', 'reservee'),
  (9, 4, 'Salon', 'libre'),
  (10, 8, 'Salon', 'libre');
