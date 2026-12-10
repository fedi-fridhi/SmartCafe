# SmartCafé — Application de gestion de café et infrastructure AWS

Projet universitaire Cloud & DevOps, profil L5/L6. Code métier V30/049 et infrastructure de démonstration HTTP V051 avec correctifs SSM/AMI. Cette copie candidate HA/DevSecOps n'a pas été déployée sur AWS.

## Fonctionnalités

- Visiteur : catalogue, réservation, commande et suivi sécurisé, réclamation.
- Client : compte, vérification e-mail, réservations, commandes, fidélité, reçus PDF et notifications.
- Serveur : suivi du service, état/propreté des tables, autorisations, encaissement et clôture.
- Barista : préparation des commandes et notifications.
- Gérant : catalogue, arômes, tables, réservations, personnel, paiements, fidélité et réclamations.
- Administrateur : comptes et rôles du personnel.

Les montants sont en TND ; les horaires métier utilisent Africa/Tunis. Les fonctionnalités réellement disponibles doivent être vérifiées par parcours de test ; la création de récompense est raccordée à l’API existante ; le panier de saisie côté serveur reste une exigence métier à confirmer.

## Architecture

React 19 / TanStack Start / Vite / Tailwind CSS → API NestJS 12 / TypeORM / MySQL 8. Socket.IO pour le temps réel, Redis optionnel, Nodemailer pour l'e-mail, PDFKit pour les reçus. Node.js 22 et Bun sont utilisés pour les builds.

AWS us-east-1 : VPC 10.20.0.0/16, 2 AZ, 6 sous-réseaux ; ALB HTTP 80 → Nginx 8080 sur une EC2 privée t3.small → frontend SSR 5173 et API 3000 ; RDS MySQL privée 3306, EC2 NAT t3.micro, S3 externe pour les images et le ZIP, SSM SecureString et Session Manager, CloudWatch L6. Le profil actif n'est pas HA : une seule EC2 applicative, un seul NAT, RDS Single-AZ. Les profils HA-LEARNER et PRODUCTION sont désormais configurés dans terraform-l5/profiles/ mais restent à valider. Voir [guide HA/DevSecOps](docs/HA-DEVSECOPS.md) et [rapport de validation](audit/HA-REPORT.md).

## Arborescence utile

| Dossier | Rôle |
|---|---|
| `backend/` | API, migrations SQL, scripts, tests, images |
| `frontendcafe/` | UI, routes, client API, tests |
| `terraform-l5/` | Infrastructure L5/L6, cloud-init, packaging et monitoring |
| `scripts/` | Contrôles locaux et outils de test |
| `docs/`, `rapport-latex/` | Livrables et soutenance |
| `documentation/`, `historique-L3/` | Historique fusionné, livrables L3 conservés |
| `audit/` | Rapport, guide de déploiement et changelog de cette copie |

Les anciens correctifs et installateurs ont été retirés. Les documents historiques ne sont pas des instructions actuelles. L6 est déjà intégré. Voir `audit/NETTOYAGE_FINAL.md` pour les décisions et tests de cette version.

## Démarrage local (environnement isolé)

Prérequis : Node.js 22 (au moins 22.12), npm, Bun, MySQL 8. Redis est optionnel. Docker Compose fournit MySQL/Redis locaux avec ports liés à 127.0.0.1 ; ses identifiants de développement ne sont pas destinés à AWS.

1. Créer `backend/.env` à partir de `backend/.env.example` et `frontendcafe/.env` à partir de `frontendcafe/.env.example`. Générer de vrais secrets locaux, ne pas les commiter. SMTP est désactivé dans l'exemple ; l'inscription avec vérification nécessite une configuration SMTP de test ou un scénario isolé approprié.
2. Préparer une base de test compatible avec le schéma 049. Les scripts `migrate-and-seed.mjs` (001/002) et `migrate-verification.mjs` (028–049 avec prérequis) ne constituent pas à eux seuls une migration complète depuis une base vide. Ne jamais lancer une migration sur la base AWS de soutenance.
3. Dans deux terminaux distincts depuis la racine :

```powershell
cd backend
npm ci
npm run build
npm run start:dev
```

```powershell
cd frontendcafe
bun install --frozen-lockfile
bun run dev
```

Frontend : http://localhost:5173 (ou port Vite affiché) ; API : http://localhost:3000/api ; santé : `/api/healthz`. En production, Nginx utilise `/api` sur la même origine que le frontend. La confirmation e-mail et les notifications sont persistées dans la base/outbox ; configurer SMTP avant de tester l'envoi réel.

## Tests locaux

```powershell
# Racine
node --experimental-strip-types --test scripts/test-security-policy.mjs
node --experimental-strip-types scripts/test-order-options.mjs
node scripts/check-static.cjs
```

```powershell
# backend (après npm ci)
npm run build
npm run lint
npm test -- --runInBand
```

```powershell
# frontendcafe (après bun install --frozen-lockfile)
bun run lint
bun run test
bun run build
```

Les tests E2E exigent une base MySQL isolée ; ne jamais pointer les tests sur RDS de production. Voir `audit/RAPPORT_AUDIT.md` pour les résultats réels et blocages.

## AWS : déploiement et restauration

Consulter `audit/GUIDE_DEPLOIEMENT_RESTAURATION.md` avant toute opération. Le ZIP applicatif est régénéré par `terraform-l5/scripts/02-package-app.ps1`. Le compte AWS doit déjà disposer des deux buckets S3 privés, du profil IAM, de la paire de clés, d'un snapshot RDS compatible et du paramètre SSM SecureString. Les secrets ne sont pas dans user_data.

**Soutenance : ne pas lancer plan, apply, destroy, migration ou ancien installateur.** L'archive d'audit ne remplace pas le dossier Terraform existant ni son état. Après soutenance, comparer les modifications sur une branche/copie, conserver l'état privé, valider le plan et obtenir l'autorisation avant apply.

Le profil HTTP actuel ouvre une exception publique dans `zz-demo.auto.tfvars.json`. C'est un mode pédagogique, pas un service de production sécurisé : ne pas utiliser de données réelles ; prévoir HTTPS/ACM et restriction des CIDR après la démonstration.

## Sécurité et documentation

Ne pas partager `.env`, `.tfvars`, `.tfstate`, `.tfplan`, clés privées ou historique Git sans audit. Voir le rapport pour les risques et limites. Les documents de soutenance restent dans `docs/Soutenance_L5/` ; le rapport LaTeX reste dans `rapport-latex/`. Le guide de cette copie prévaut sur les instructions historiques incompatibles avec le profil HTTP V051.
