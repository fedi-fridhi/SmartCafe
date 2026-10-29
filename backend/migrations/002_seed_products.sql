-- Seed 002 : Insertion idempotente des 7 produits
-- Ré-exécutable sans doublons grâce à INSERT ... ON DUPLICATE KEY UPDATE
-- Les images sont stockées sous forme de nom de fichier uniquement.

INSERT INTO `products` (`id`, `name`, `description`, `price`, `category`, `image`, `bestseller`, `available`)
VALUES
  ('p1', 'Espresso signature',   'Arabica d''Éthiopie, notes de cacao',     2.50, 'cafes',       'espresso.jpg',    TRUE,  TRUE),
  ('p2', 'Flat white',           'Double ristretto, lait velouté',           4.20, 'cafes',       'hero.jpg',        TRUE,  TRUE),
  ('p3', 'Cappuccino',           'Mousse de lait onctueuse',                 3.80, 'cafes',       'hero.jpg',        FALSE, TRUE),
  ('p4', 'Latte caramel glacé',  'Espresso, lait froid, caramel maison',     5.20, 'boissons',    'boisson.jpg',     TRUE,  TRUE),
  ('p5', 'Chocolat chaud',       'Cacao 70 %, crème légère',                 4.50, 'boissons',    'boisson.jpg',     FALSE, TRUE),
  ('p6', 'Croissant pur beurre', 'Feuilletage du matin',                     1.90, 'patisseries', 'patisserie.jpg',  TRUE,  TRUE),
  ('p7', 'Pain au chocolat',     'Deux barres de chocolat noir',             2.10, 'patisseries', 'patisserie.jpg',  FALSE, TRUE)
ON DUPLICATE KEY UPDATE
  `name`        = VALUES(`name`),
  `description` = VALUES(`description`),
  `price`       = VALUES(`price`),
  `category`    = VALUES(`category`),
  `image`       = VALUES(`image`),
  `bestseller`  = VALUES(`bestseller`),
  `available`   = VALUES(`available`);
