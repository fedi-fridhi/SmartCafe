-- SmartCafé: nouvelles spécialités (facultatif, données de catalogue à valider avec le gérant).
-- Ne modifie pas les produits existants. Exécuter APRÈS les migrations structurelles.
USE smartcafe_db;
INSERT IGNORE INTO products (id,name,description,price,category,image,bestseller,available,archived) VALUES
  ('p8','Americano','Espresso allongé à l’eau chaude',3.20,'cafes','espresso.jpg',0,1,0),
  ('p9','Double espresso','Deux shots de café Arabica',3.90,'cafes','espresso.jpg',0,1,0),
  ('p10','Macchiato','Espresso et touche de mousse de lait',3.50,'cafes','hero.jpg',0,1,0),
  ('p11','Mocha','Espresso, chocolat et lait chaud',5.40,'cafes','hero.jpg',0,1,0),
  ('p12','Café filtre','Café doux préparé lentement',3.00,'cafes','espresso.jpg',0,1,0),
  ('p13','Iced latte','Espresso, lait et glaçons',5.00,'boissons','boisson.jpg',0,1,0),
  ('p14','Thé à la menthe','Thé vert infusé à la menthe',2.80,'boissons','boisson.jpg',0,1,0),
  ('p15','Thé glacé citron','Thé froid et citron frais',4.50,'boissons','boisson.jpg',0,1,0),
  ('p16','Citronnade maison','Citron pressé et eau fraîche',4.00,'boissons','boisson.jpg',0,1,0),
  ('p17','Jus d’orange frais','Oranges fraîchement pressées',5.50,'boissons','boisson.jpg',0,1,0),
  ('p18','Smoothie fraise','Fraises et yaourt',6.00,'boissons','boisson.jpg',0,1,0),
  ('p19','Cookie chocolat','Cookie artisanal aux pépites',2.90,'patisseries','patisserie.jpg',0,1,0),
  ('p20','Brownie','Brownie fondant au chocolat',4.20,'patisseries','patisserie.jpg',0,1,0),
  ('p21','Cheesecake','Cheesecake crémeux',5.50,'patisseries','patisserie.jpg',0,1,0),
  ('p22','Muffin myrtille','Muffin moelleux aux myrtilles',3.70,'patisseries','patisserie.jpg',0,1,0),
  ('p23','Tarte au citron','Tarte citron et meringue',4.90,'patisseries','patisserie.jpg',0,1,0),
  ('p24','Croissant pur beurre','Croissant frais et feuilleté',2.20,'patisseries','patisserie.jpg',0,1,0);
