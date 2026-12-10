# Recette fonctionnelle de SmartCafé — ne pas confondre code et test réussi

## Installation locale préalable
1. MySQL 8 et sauvegarde de `smartcafe_db` ; migration SQL adaptée à la version en cours.
2. `cd backend ; npm ci ; npm run start:dev` puis `cd frontendcafe ; bun install ; bun run dev --host 0.0.0.0`.
3. Tester les routes en navigateur. Utiliser les comptes du projet, pas des mots de passe inclus dans les slides.

## Cas de test à exécuter
| Cas | Action | Résultat attendu |
|---|---|---|
| C01 Menu | Ouvrir l'accueil et fiche produit | Produits et images visibles |
| C02 Réservation visiteur | Créer une réservation avec nom complet | Code privé fourni, statut retrouvé avec nom + code |
| C03 Commande visiteur | Commander un produit | Code court et suivi commande disponibles |
| C04 Barista | Passer en préparation puis prête | Statut visible sur le suivi client |
| C05 Serveur | Marquer servie et payer | Montant encaissé, monnaie correcte |
| C06 Gérant | Modifier un produit et une réservation | Base et UI synchronisées |
| C07 Fidélité | Paiement complet / points client | Points cohérents avec transactions |
| C08 Mobile | Tester depuis téléphone sur même réseau / ALB | Pas d'URL `localhost` inaccessible |
| C09 S3 | Uploader une image produit côté Gérant sur AWS | Objet S3 et URL produit affichée |

**Ne jamais annoncer que ces tests ont réussi sans résultat réel.**
