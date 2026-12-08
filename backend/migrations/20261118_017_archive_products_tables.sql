-- V5 — Exécuter UNE SEULE FOIS après sauvegarde de smartcafe_db.
-- Historique conservé; les éléments archivés ne figurent plus dans les listes actives.
ALTER TABLE products ADD COLUMN archived BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE cafe_tables ADD COLUMN archived BOOLEAN NOT NULL DEFAULT FALSE;
CREATE INDEX ix_products_archived ON products (archived);
CREATE INDEX ix_tables_archived ON cafe_tables (archived);
