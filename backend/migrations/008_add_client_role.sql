-- Migration 008 : ajoute le rôle Client sans modifier les comptes existants.

ALTER TABLE `users`
  MODIFY COLUMN `role`
    ENUM('gerant', 'serveur', 'client')
    NOT NULL DEFAULT 'serveur';
