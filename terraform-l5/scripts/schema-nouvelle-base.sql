-- SMARTCAFE V18 - SCHEMA COMPLET, INSTALLATION NEUVE UNIQUEMENT
-- MySQL 8.0.36+ / MySQL Workbench
-- Compare aux 13 entites TypeORM de SmartCafe V18.
-- N'IMPORTE PAS les comptes/mots de passe, ventes, points ni photos de votre ancienne base.
-- IMPORTANT: Pour une base deja remplie, utiliser SmartCafe_V18_MISE_A_JOUR_EXISTANTE.sql.
-- Pas de DROP TABLE, DELETE, TRUNCATE.
CREATE DATABASE IF NOT EXISTS `smartcafe_db` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE `smartcafe_db`;

CREATE TABLE IF NOT EXISTS `products` (
  `id` VARCHAR(10) NOT NULL,
  `name` VARCHAR(100) NOT NULL,
  `description` VARCHAR(255) NOT NULL,
  `price` DECIMAL(6,2) NOT NULL,
  `category` ENUM('cafes','boissons','patisseries') NOT NULL,
  `image` VARCHAR(255) NOT NULL,
  `bestseller` TINYINT(1) NOT NULL DEFAULT 0,
  `available` TINYINT(1) NOT NULL DEFAULT 1,
  `stock_quantity` INT UNSIGNED NULL DEFAULT NULL,
  `archived` TINYINT(1) NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  KEY `ix_products_archived` (`archived`),
  CONSTRAINT `chk_products_price` CHECK (`price` >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `users` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `email` VARCHAR(255) NOT NULL,
  `name` VARCHAR(100) NOT NULL,
  `password_hash` VARCHAR(255) NOT NULL,
  `role` ENUM('gerant','serveur','client') NOT NULL DEFAULT 'serveur',
  `active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_users_email` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `cafe_tables` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `table_number` INT UNSIGNED NOT NULL,
  `capacity` INT UNSIGNED NOT NULL,
  `zone` VARCHAR(100) NOT NULL,
  `status` ENUM('libre','occupee','en_nettoyage','reservee','indisponible') NOT NULL DEFAULT 'libre',
  `cleanliness` ENUM('propre','a_nettoyer','nettoyage_en_cours') NOT NULL DEFAULT 'propre',
  `layout_x` INT UNSIGNED NULL,
  `layout_y` INT UNSIGNED NULL,
  `table_shape` ENUM('ronde','rectangulaire') NOT NULL DEFAULT 'rectangulaire',
  `archived` TINYINT(1) NOT NULL DEFAULT 0,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_cafe_tables_number` (`table_number`),
  KEY `ix_tables_archived` (`archived`),
  CONSTRAINT `chk_cafe_tables_capacity` CHECK (`capacity` > 0),
  CONSTRAINT `chk_cafe_tables_position` CHECK ((`layout_x` IS NULL OR `layout_x` <= 100) AND (`layout_y` IS NULL OR `layout_y` <= 100))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `reservations` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `reference` VARCHAR(32) NOT NULL,
  `visitor_name` VARCHAR(100) NOT NULL,
  `email` VARCHAR(255) NOT NULL,
  `phone` VARCHAR(30) NULL DEFAULT NULL,
  `starts_at` DATETIME NOT NULL,
  `duration_minutes` SMALLINT UNSIGNED NOT NULL DEFAULT 90,
  `party_size` SMALLINT UNSIGNED NOT NULL,
  `table_id` INT UNSIGNED NOT NULL,
  `status` ENUM('en_attente','confirmee','refusee','annulee','terminee') NOT NULL DEFAULT 'en_attente',
  `guest_claim_hash` CHAR(64) NULL,
  `client_id` INT UNSIGNED NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_reservations_reference` (`reference`),
  KEY `ix_reservations_table_time` (`table_id`,`starts_at`,`status`),
  KEY `fk_reservations_client` (`client_id`),
  CONSTRAINT `fk_reservations_table` FOREIGN KEY (`table_id`) REFERENCES `cafe_tables` (`id`),
  CONSTRAINT `fk_reservations_client` FOREIGN KEY (`client_id`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `chk_reservations_duration` CHECK (`duration_minutes` > 0),
  CONSTRAINT `chk_reservations_party_size` CHECK (`party_size` > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `email_outbox` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `reservation_id` INT UNSIGNED NOT NULL,
  `recipient` VARCHAR(255) NOT NULL,
  `status` ENUM('pending','sending','sent','failed','disabled') NOT NULL DEFAULT 'pending',
  `attempts` SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  `provider_message_id` VARCHAR(255) NULL,
  `last_error` TEXT NULL,
  `sent_at` DATETIME NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_email_outbox_reservation` (`reservation_id`),
  KEY `ix_email_outbox_status` (`status`),
  CONSTRAINT `fk_email_outbox_reservation` FOREIGN KEY (`reservation_id`) REFERENCES `reservations` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `orders` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `reference` VARCHAR(32) NOT NULL,
  `table_id` INT UNSIGNED NOT NULL,
  `server_id` INT UNSIGNED NULL,
  `client_id` INT UNSIGNED NULL,
  `status` ENUM('en_attente','en_preparation','prete','servie','payee','annulee') NOT NULL DEFAULT 'en_attente',
  `total` DECIMAL(8,2) NOT NULL DEFAULT 0.00,
  `guest_name` VARCHAR(100) NULL,
  `guest_tracking_hash` CHAR(64) NULL,
  `payment_status` ENUM('non_paye','partiel','paye','rembourse') NOT NULL DEFAULT 'non_paye',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_orders_reference` (`reference`),
  KEY `ix_orders_table_status` (`table_id`,`status`),
  KEY `ix_orders_client` (`client_id`),
  KEY `fk_orders_server` (`server_id`),
  CONSTRAINT `fk_orders_table` FOREIGN KEY (`table_id`) REFERENCES `cafe_tables` (`id`),
  CONSTRAINT `fk_orders_server` FOREIGN KEY (`server_id`) REFERENCES `users` (`id`),
  CONSTRAINT `fk_orders_client` FOREIGN KEY (`client_id`) REFERENCES `users` (`id`),
  CONSTRAINT `chk_orders_total` CHECK (`total` >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `order_items` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `order_id` INT UNSIGNED NOT NULL,
  `product_id` VARCHAR(10) NOT NULL,
  `product_name` VARCHAR(100) NOT NULL,
  `unit_price` DECIMAL(6,2) NOT NULL,
  `quantity` INT UNSIGNED NOT NULL,
  `line_total` DECIMAL(8,2) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `ix_order_items_order` (`order_id`),
  CONSTRAINT `fk_order_items_order` FOREIGN KEY (`order_id`) REFERENCES `orders` (`id`) ON DELETE CASCADE,
  CONSTRAINT `chk_order_items_quantity` CHECK (`quantity` > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `payment_records` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `order_id` INT UNSIGNED NOT NULL,
  `amount` DECIMAL(8,2) NOT NULL,
  `kind` ENUM('payment','refund') NOT NULL DEFAULT 'payment',
  `method` VARCHAR(20) NOT NULL,
  `recorded_by` INT UNSIGNED NOT NULL,
  `request_key` VARCHAR(36) NULL,
  `created_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`id`),
  KEY `ix_payment_order` (`order_id`),
  UNIQUE KEY `uq_payment_request_key` (`request_key`),
  CONSTRAINT `fk_payment_order` FOREIGN KEY (`order_id`) REFERENCES `orders` (`id`),
  CONSTRAINT `fk_payment_actor` FOREIGN KEY (`recorded_by`) REFERENCES `users` (`id`),
  CONSTRAINT `chk_payment_amount` CHECK (`amount` > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `notifications` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `event_key` VARCHAR(100) NOT NULL,
  `kind` VARCHAR(35) NOT NULL,
  `title` VARCHAR(180) NOT NULL,
  `message` TEXT NOT NULL,
  `recipient_user_id` INT UNSIGNED NULL,
  `resource_id` INT UNSIGNED NULL,
  `read_at` DATETIME NULL,
  `created_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_notifications_event_key` (`event_key`),
  KEY `idx_notifications_created_at` (`created_at`),
  KEY `ix_notification_recipient` (`recipient_user_id`,`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `loyalty_accounts` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `client_id` INT UNSIGNED NOT NULL,
  `balance` INT UNSIGNED NOT NULL DEFAULT 0,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_loyalty_account_client` (`client_id`),
  CONSTRAINT `fk_loyalty_account_client` FOREIGN KEY (`client_id`) REFERENCES `users` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `loyalty_transactions` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `client_id` INT UNSIGNED NOT NULL,
  `points_delta` INT NOT NULL,
  `reason` VARCHAR(100) NOT NULL,
  `order_id` INT UNSIGNED NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_loyalty_transaction_order` (`order_id`),
  KEY `ix_loyalty_transactions_client` (`client_id`),
  CONSTRAINT `fk_loyalty_transaction_client` FOREIGN KEY (`client_id`) REFERENCES `users` (`id`),
  CONSTRAINT `fk_loyalty_transaction_order` FOREIGN KEY (`order_id`) REFERENCES `orders` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `loyalty_rewards` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(100) NOT NULL,
  `description` VARCHAR(500) NOT NULL DEFAULT '',
  `points_cost` INT UNSIGNED NOT NULL,
  `active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `loyalty_settings` (
  `id` TINYINT UNSIGNED NOT NULL,
  `points_per_dt` DECIMAL(8,2) NOT NULL DEFAULT 1.00,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `loyalty_settings` (`id`, `points_per_dt`) VALUES (1, 1.00)
ON DUPLICATE KEY UPDATE `id` = `id`;

-- Tables initiales de demonstration (sans faux comptes, ventes ni points).
-- INSERT IGNORE evite les doublons si execute plusieurs fois sur la meme nouvelle base.
INSERT IGNORE INTO `cafe_tables` (`table_number`,`capacity`,`zone`,`status`) VALUES
(1,2,'Terrasse','libre'),(2,2,'Terrasse','libre'),
(3,4,'Terrasse','libre'),(4,4,'Terrasse','libre'),
(5,2,'Salle','libre'),(6,6,'Salle','libre'),
(7,4,'Salle','libre'),(8,2,'Salle','libre'),
(9,4,'Salon','libre'),(10,8,'Salon','libre');

-- Controle des 13 tables
SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() ORDER BY TABLE_NAME;
SELECT COUNT(*) AS nombre_tables FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE();
