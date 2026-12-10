USE smartcafe_db;

-- Additive. Keep legacy historical order labels/prices unchanged.
CREATE TABLE IF NOT EXISTS coffee_flavors (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(40) NOT NULL,
    price DECIMAL(6,2) NOT NULL,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    legacy_key VARCHAR(20) CHARACTER SET ascii COLLATE ascii_bin NULL,
    legacy_seed_complete BOOLEAN NOT NULL DEFAULT TRUE,
    UNIQUE KEY uq_coffee_flavor_legacy (legacy_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS coffee_flavor_products (
    flavor_id INT UNSIGNED NOT NULL,
    product_id VARCHAR(10) NOT NULL,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    PRIMARY KEY (flavor_id,product_id),
    KEY ix_coffee_flavor_product (product_id,active),
    CONSTRAINT fk_coffee_flavor FOREIGN KEY (flavor_id) REFERENCES coffee_flavors(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- A logical product reference is checked on every write and every order, avoiding
-- a collation-sensitive FK on previously imported products tables.
-- Migrate only the existing V30 hard-coded customizations and their actual prices.
-- The seed marker prevents re-enabling associations or overriding edited prices on rerun.
START TRANSACTION;
INSERT IGNORE INTO coffee_flavors(name,price,legacy_key,legacy_seed_complete)
VALUES ('Caramel',0.70,'caramel',FALSE),('Chocolat',0.90,'chocolat',FALSE),
       ('Lait d’avoine',0.80,'lait_avoine',FALSE);
INSERT IGNORE INTO coffee_flavor_products(flavor_id,product_id,active)
SELECT f.id,p.id,TRUE FROM coffee_flavors f CROSS JOIN products p
WHERE f.legacy_key IS NOT NULL AND f.legacy_seed_complete=FALSE AND p.category='cafes' AND p.archived=FALSE;
UPDATE coffee_flavors SET legacy_seed_complete=TRUE WHERE id>0 AND legacy_seed_complete=FALSE;
COMMIT;

SET @sc_ddl := IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='order_items' AND COLUMN_NAME='flavor_name')=0,
'ALTER TABLE order_items ADD COLUMN flavor_name VARCHAR(40) NULL','SELECT 1');
PREPARE sc_stmt FROM @sc_ddl; EXECUTE sc_stmt; DEALLOCATE PREPARE sc_stmt;
SET @sc_ddl := IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='order_items' AND COLUMN_NAME='flavor_price')=0,
'ALTER TABLE order_items ADD COLUMN flavor_price DECIMAL(6,2) NULL','SELECT 1');
PREPARE sc_stmt FROM @sc_ddl; EXECUTE sc_stmt; DEALLOCATE PREPARE sc_stmt;

-- Repair an incomplete 042/043 installation if necessary.
CREATE TABLE IF NOT EXISTS guest_tracking_sessions (
 token_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
 scope_kind ENUM('booking','order','approval') NOT NULL,
 encrypted_scope TEXT NOT NULL,
 expires_at DATETIME(3) NOT NULL,
 KEY ix_guest_tracking_expiry (expires_at)
) ENGINE=InnoDB;
SET @sc_ddl := IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='guest_tracking_sessions' AND COLUMN_NAME='scope_kind' AND COLUMN_TYPE LIKE '%approval%')=0,
'ALTER TABLE guest_tracking_sessions MODIFY scope_kind ENUM(''booking'',''order'',''approval'') NOT NULL','SELECT 1');
PREPARE sc_stmt FROM @sc_ddl; EXECUTE sc_stmt; DEALLOCATE PREPARE sc_stmt;
