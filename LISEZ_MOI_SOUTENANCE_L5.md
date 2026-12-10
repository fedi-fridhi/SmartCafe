# SmartCafé V20 + préparation soutenance AWS L5

## Livrables dans ce ZIP

- `frontendcafe/` + `backend/` : application existante V20, avec intégration S3 facultative ajoutée au module produits.
- `terraform-l5/` : infrastructure AWS L5 Terraform et scripts PowerShell.
- `terraform-l5/app_artifacts/smartcafe-app.zip` : archive pour le bootstrap EC2, sans identifiants.
- `docs/Soutenance_L5/01_SCRUM_BACKLOG.md` : backlog Scrum proposé, rôles et état des sprints à valider.
- `docs/Soutenance_L5/02_DIAGRAMMES_UML.md`, `*.puml`, `*.png` : UML éditable et images.
- `docs/Soutenance_L5/03_DEMO_15_MIN.md` : déroulé minute par minute et preuves nécessaires.
- `docs/Soutenance_L5/SmartCafe_L5_Soutenance_15_minutes.pptx` : présentation modifiable.

## Ce qui est réellement fait

- Terraform L5 écrit pour : VPC segmenté, ALB public, EC2 applicative privée, NAT instance, RDS privé Single-AZ, backups activés, S3 privé.
- Code NestJS adapté pour uploader des images dans S3 lorsque `S3_PRODUCT_IMAGES_BUCKET` est configuré, et lire via API privée.
- Artefact du projet à déployer créé localement. Les scripts de snapshot et de restauration AWS CLI sont présents.
- Slides, Scrum et diagrammes UML fournis.
- Contrôle syntaxique des fichiers TS/TSX exécuté ; PowerPoint inspecté (14 diapositives).

## Ce qui n'est pas encore prouvé

Aucun accès au compte AWS Academy, donc pas d'`aws sts get-caller-identity`, `terraform init/validate/plan/apply` exécuté sur cette infrastructure, ni test RDS/S3/restore. Les builds complets React/NestJS et les tests d'interface/rôles MySQL ne sont pas exécutés ici. L'appli en EC2 est un prototype HTTP restreint par IP utilisant Vite en mode dev. Le code peut nécessiter des ajustements aux restrictions IAM/AWS Academy et aux versions Node/Bun.

## Ordre de travail

1. Installer et lancer SmartCafé V20 en local, vérifier réservations/commandes/CRUD.
2. Renseigner les rôles Scrum exacts et les vrais sprints (ne pas inventer).
3. Vérifier Terraform/AWS Academy, KeyPair, LabInstanceProfile, crédits.
4. `terraform-l5/scripts/02-package-app.ps1` puis `terraform init/validate/plan/apply`.
5. Vérifier application, RDS privé, photo uploadée S3.
6. Snapshot RDS, restauration distincte et requête SQL.
7. Sauvegarde/export, destruction contrôlée, reconstruction et réimport des données de test.
8. Ajouter les vraies preuves de votre compte AWS dans `terraform-l5/preuves`.
9. Répéter la présentation en 15 min. Chaque membre doit parler.

Ne jamais publier `.env`, `*.tfstate`, `*.tfvars` ou la clé privée `.pem`. Terraform state et user-data contiennent ici les secrets DB/JWT : usage de laboratoire uniquement.
