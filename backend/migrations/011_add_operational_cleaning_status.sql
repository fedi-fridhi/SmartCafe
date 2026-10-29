-- Migration 011 : état opérationnel de nettoyage, distinct des réservations.

ALTER TABLE `cafe_tables`
  MODIFY COLUMN `status`
    ENUM('libre', 'occupee', 'en_nettoyage', 'reservee', 'indisponible')
    NOT NULL DEFAULT 'libre';
