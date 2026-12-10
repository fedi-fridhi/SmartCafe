-- Illustrations distinctes pour 8 produits de démonstration SmartCafé.
-- Facultatif. Ne remplace pas les photos déjà importées par le gérant.
USE smartcafe_db;
UPDATE products SET image = 'espresso-smartcafe.jpg' WHERE id = 'p1' AND image = 'hero.jpg';
UPDATE products SET image = 'cappuccino-smartcafe.jpg' WHERE id = 'p3' AND image = 'hero.jpg';
UPDATE products SET image = 'macchiato-smartcafe.jpg' WHERE id = 'p10' AND image = 'hero.jpg';
UPDATE products SET image = 'mocha-smartcafe.jpg' WHERE id = 'p11' AND image = 'hero.jpg';
UPDATE products SET image = 'iced-latte-smartcafe.jpg' WHERE id = 'p13' AND image = 'boisson.jpg';
UPDATE products SET image = 'the-menthe-smartcafe.jpg' WHERE id = 'p14' AND image = 'boisson.jpg';
UPDATE products SET image = 'brownie-smartcafe.jpg' WHERE id = 'p20' AND image = 'patisserie.jpg';
UPDATE products SET image = 'cheesecake-smartcafe.jpg' WHERE id = 'p21' AND image = 'patisserie.jpg';
