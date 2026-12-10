ALTER TABLE users MODIFY role ENUM('gerant','serveur','client','admin','barista') NOT NULL DEFAULT 'serveur';
