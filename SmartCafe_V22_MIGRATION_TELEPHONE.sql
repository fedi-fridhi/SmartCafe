-- SmartCafe V22 : suppression du telephone obligatoire dans les reservations.
-- Cette migration conserve TOUTES les reservations existantes.
 -- Executer dans MySQL Workbench apres avoir sauvegarde smartcafe_db.
USE `smartcafe_db`;
ALTER TABLE `reservations`
  MODIFY COLUMN `phone` VARCHAR(30) NULL DEFAULT NULL;
-- Controle : la colonne phone doit avoir Null = YES.
SHOW COLUMNS FROM `reservations` LIKE 'phone';
