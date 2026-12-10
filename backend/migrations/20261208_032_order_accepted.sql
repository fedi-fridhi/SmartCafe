ALTER TABLE orders MODIFY COLUMN status ENUM('en_attente','en_preparation','prete','servie','payee','annulee','acceptee') NOT NULL DEFAULT 'en_attente';
