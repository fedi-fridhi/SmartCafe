-- Execute ONCE after a backup of smartcafe_db, before running the new backend.
-- synchronize:false in TypeORM, so the database enum needs an explicit migration.
ALTER TABLE orders MODIFY COLUMN status ENUM('en_attente','en_preparation','prete','servie','payee','annulee') NOT NULL DEFAULT 'en_attente';
