-- Migration 001 : Création de la table products
-- Exécuter dans MySQL Workbench ou via : mysql -u smartcafe_user -p smartcafe_db < migrations/001_create_products.sql

CREATE TABLE IF NOT EXISTS `products` (
  `id`          VARCHAR(10)   NOT NULL,
  `name`        VARCHAR(100)  NOT NULL,
  `description` VARCHAR(255)  NOT NULL,
  `price`       DECIMAL(6,2)  NOT NULL,
  `category`    ENUM('cafes','boissons','patisseries') NOT NULL,
  `image`       VARCHAR(255)  NOT NULL,
  `bestseller`  BOOLEAN       NOT NULL DEFAULT FALSE,
  `available`   BOOLEAN       NOT NULL DEFAULT TRUE,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
