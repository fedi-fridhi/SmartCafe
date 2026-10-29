-- Migration 007 : état explicite lorsque l'envoi SMTP est désactivé.
-- Ne modifie aucune réservation ni tentative existante.

ALTER TABLE `email_outbox`
  MODIFY COLUMN `status`
    ENUM('pending', 'sending', 'sent', 'failed', 'disabled')
    NOT NULL DEFAULT 'pending';
