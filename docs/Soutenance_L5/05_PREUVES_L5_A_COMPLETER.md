# Grille des preuves L5 — ne cocher qu'après test réel

| Critère | Commande / écran à montrer | Statut | Date et preuve |
|---|---|---|---|
| Terraform init/validate/plan | PowerShell, erreurs = 0 | À vérifier | |
| Réseau segmenté | AWS VPC routes, SG et 6 subnets | À vérifier | |
| RDS privé | RDS Connectivity, Publicly accessible: No, SG 3306 | À vérifier | |
| Backup RDS | RDS Automated backups, rétention >=1 jour | À vérifier | |
| Snapshot | Identifiant et état available | À vérifier | |
| Instance restaurée | Nouveau RDS + SELECT COUNT(*) sur les produits | À vérifier | |
| S3 réellement intégré | Upload photo via Gérant, objet `products/..` dans bucket | À vérifier | |
| Reconstruction depuis zéro | Deux plans/apply datés, URL ALB fonctionnelle | À vérifier | |
| Test téléphone | App via adresse ALB et fonctions client | À vérifier | |

**Définition de réussite :** une commande qui affiche `0 errors` ne suffit pas ; le backend doit démarrer, le site charger, MySQL répondre et une photo S3 être récupérable via l'API.

**Risque :** la suppression Terraform peut détruire une base de données et entraîner un snapshot final facturé. Sauvegarder, protéger les données, vérifier les frais et autorisations. Ne pas exécuter de suppression automatique sans accord explicite.
