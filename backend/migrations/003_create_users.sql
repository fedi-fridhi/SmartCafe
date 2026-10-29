-- Migration 003 : Création de la table users
-- Exécuter via : node scripts/migrate-and-seed.mjs
-- Ne modifie aucune table existante (products reste intact).

CREATE TABLE IF NOT EXISTS `users` (
  `id`            INT UNSIGNED    NOT NULL AUTO_INCREMENT,
  `email`         VARCHAR(255)    NOT NULL,
  `name`          VARCHAR(100)    NOT NULL,
  `password_hash` VARCHAR(255)    NOT NULL,
  `role`          ENUM('gerant','serveur') NOT NULL DEFAULT 'serveur',
  `active`        BOOLEAN         NOT NULL DEFAULT TRUE,
  `created_at`    TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_users_email` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
