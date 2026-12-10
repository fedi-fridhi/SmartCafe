-- Sauvegarder smartcafe_db et exécuter UNE seule fois, après les migrations précédentes.
ALTER TABLE cafe_tables ADD COLUMN cleanliness ENUM('propre','a_nettoyer','nettoyage_en_cours') NOT NULL DEFAULT 'propre';
-- Existing legacy cleanup states move to the new independent cleanliness field.
UPDATE cafe_tables SET cleanliness = 'nettoyage_en_cours', status = 'libre' WHERE status = 'en_nettoyage';
