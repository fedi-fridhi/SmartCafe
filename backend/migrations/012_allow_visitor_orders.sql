-- Migration 012 : les visiteurs peuvent créer une commande identifiée par table.

ALTER TABLE `orders`
  MODIFY COLUMN `server_id` INT UNSIGNED NULL;
