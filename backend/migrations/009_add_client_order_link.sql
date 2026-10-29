-- Migration 009 : rattache facultativement une commande à un Client.
-- Les commandes existantes restent inchangées.

ALTER TABLE `orders`
  ADD COLUMN `client_id` INT UNSIGNED NULL AFTER `server_id`,
  ADD KEY `ix_orders_client` (`client_id`),
  ADD CONSTRAINT `fk_orders_client` FOREIGN KEY (`client_id`) REFERENCES `users` (`id`);
