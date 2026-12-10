# SmartCafé V30 — état de la livraison 048 (09/12/2026)

Cette section remplace les conclusions historiques ci-dessous pour la version actuelle.
Base de travail : copie cumulative 047 ; branche smartcafe-final. Aucune modification de la base réelle, aucun push, aucun apply/destroy. La livraison est partielle au sens de la validation de production.

- Sécurité : session_version, revalidation Socket.IO toutes les 15 secondes, contrôle Origin/CSRF, quotas Guest atomiques partagés MySQL (Redis commandes maintenu).
- Paiements : contrôle de la photographie du solde dans la fenêtre Serveur ; incident initial non reproduit en navigateur réel. Rentabilité : ventes reconnues au règlement complet et coûts historiques sur la même période ; encaissements et remboursements séparés, marge brute et non bénéfice net.
- Migration 048 : guest_rate_windows et users.session_version. Appliquer après 047, après sauvegarde, avant démarrage. Aucun changement obligatoire du .env local ; vérifier les origines CORS et conserver les secrets.
- Tests de cette intervention : 78 contrôles Node groupés + 1 nouveau test healthz ciblé = 79 contrôles distincts réussis ; 48 Vitest réussis ; TypeScript des deux côtés sans erreur. Socket.IO loopback réel avec base simulée. MySQL isolé bloqué (mysqld absent), Vite bloqué (lightningcss natif Linux absent), Jest standard bloqué (résolveur natif absent), npm registry inaccessible (DNS). Aucun test Gmail, SMS, Redis réel, navigateur E2E ou AWS réalisé. Les résultats historiques ci-dessous ne certifient pas 048.
- Reste : véritable OTP SMS (fournisseur), inventaire Admin avant retrait, idempotence réservation complète, historique Guest exhaustif, validation des transactions/paiements et de la rentabilité en MySQL réel, TLS RDS, observabilité/logs, revue Terraform et déploiement autorisé. Pas de suppression de code métier ni changement de dépendances dans cette intervention.
- Consulter documentation/audit/AUDIT_REPORT.md et TEST_REPORT.md pour la matrice et les tests. Les diagrammes 048 sont conceptuels et non rendus/testés.

## Validation locale de la version 048

Depuis le projet Windows, arrêter les processus, sauvegarder MySQL, appliquer la migration 048 après 047. Vérifier `SHOW COLUMNS FROM guest_rate_windows;` et `SHOW COLUMNS FROM users LIKE 'session_version';`. Puis dans deux terminaux `cd backend; npm run start:dev` et `cd frontendcafe; bun run dev` (chacun depuis la racine). Vérifier `GET /api/healthz` puis les parcours Guest, Client, Serveur, Gérant et Barista. Tester paiement partiel, paiement complet, archivage, notifications indépendantes, refus de table, approbation exceptionnelle et récupération du suivi par Gmail.

Pour les tests : `npm ci` dans backend et `bun install --frozen-lockfile` dans frontendcafe seulement si les dépendances sont incompatibles. Backend `npm run build`, `npm test -- --runInBand --detectOpenHandles`, `node --test scripts/test-payment-staff.mjs scripts/test-reservation-live-consumption.mjs scripts/test-notification-ux.mjs scripts/test-order-security.mjs scripts/test-order-approvals.mjs scripts/test-table-email-access.mjs scripts/test-table-presence.mjs scripts/test-staff-history.mjs scripts/test-final-hardening.mjs scripts/test-live-revocation.mjs`. Frontend `bun run build`, `bun run test` (ou `node node_modules/vitest/vitest.mjs run`). Pour MySQL isolé : `node scripts/test-isolated-mysql.mjs order-approvals.e2e-spec.ts` ; installer le serveur MySQL de test et vérifier le script pour le chemin MYSQLD. Ne jamais pointer les tests vers smartcafe_db réelle.

---

# Historique antérieur à 048 (non revalidé)

# ☕ SmartCafé — Gestion intelligente d'un café

Application web universitaire complète de gestion d'un café (réservations, tables, commandes en temps réel, paiements, pourboires, reçus PDF, fidélité, réclamations et rentabilité), déployable sur **AWS** avec **Terraform**.

> **Documents de suivi** : [PROJECT_STATUS.md](PROJECT_STATUS.md) · [TEST_REPORT.md](TEST_REPORT.md) · [CLEANUP_REPORT.md](CLEANUP_REPORT.md) · [HANDOVER.md](HANDOVER.md) · [Décisions AWS](docs/evolution-20261204/AWS_DECISIONS.md)

---

## 1. Rôles et fonctionnalités

| Rôle | Fonctionnalités principales |
|---|---|
| **Administrateur (`admin`)** | Création des comptes staff (`admin`, `gerant`, `barista`, `serveur`), attribution des rôles, activation/désactivation. |
| **Gérant (`gerant`)** | Catalogue produits et coûts (`cost_price`), gestion des tables et serveurs, acceptation/refus des réservations, paiements/remboursements, pourboires, fidélité, réclamations, tableau de bord de rentabilité par table. |
| **Barista (`barista`)** | Réception temps réel des commandes, cycle `en_attente → acceptee → en_preparation → prete`, notifications dédiées. |
| **Serveur (`serveur`)** | État opérationnel et propreté des tables, service des commandes (`prete → servie`), encaissement espèces/carte, clôture de session et libération de table. |
| **Client (`client`)** | Inscription avec unicité e-mail globale et vérification HMAC, réservations (`SC-...`), commandes, suivi temps réel, paiement carte/espèces + pourboires, reçus PDF, fidélité, réclamations, notifications. |
| **Visiteur (`guest`)** | Consultation du menu, réservation sans compte (nom, prénom, e-mail vérifié, téléphone), suivi sécurisé par référence + code privé, annulation, commande invité, réclamation. |

Prix exprimés en **dinars tunisiens (TND / DT)** · Fuseau horaire métier : **`Africa/Tunis`**.

---

## 2. Stack technique

- **Frontend (`frontendcafe/`)** : React `19.2`, TypeScript `5.8`, TanStack Router/Start, Vite `8.1`, Tailwind CSS `4.2`, Socket.IO Client `4.8`, Vitest `4.1`.
- **Backend (`backend/`)** : NestJS `12`, TypeORM `1.1`, **MySQL 8** (`mysql2`, Amazon RDS MySQL), JWT en cookie `HttpOnly`, Socket.IO `4.8` + `@socket.io/redis-adapter`, Redis `6` (Cache-Aside + fallback MySQL), PDFKit, Nodemailer, Jest `30`.
- **Infrastructure (`terraform-l5/`)** : VPC `10.20.0.0/16` à **6 subnets** (2 publics, 2 privés `app`, 2 privés `data`) sur 2 AZ, ALB public `:80`, NAT Instance `t3.micro`, EC2 privée `t3.small` (Nginx `:8080` + React + NestJS `:3000` + SSM Agent), RDS MySQL `db.t3.micro`, buckets S3 externes, Amazon ElastiCache Redis optionnel (`enable_elasticache`).

---

## 3. Installation et démarrage local

### Prérequis
- **Node.js** `v22+` et **npm** (ou **Bun** `1.4+`)
- **MySQL 8.0** démarré sur `127.0.0.1:3306`
- **Redis** optionnel sur `127.0.0.1:6379` (via Docker Compose ou serveur local ; fallback MySQL automatique si absent)

### Configuration & Migrations
1. Configurer `backend/.env` (`DB_HOST`, `DB_PORT`, `DB_USERNAME`, `DB_PASSWORD`, `DB_DATABASE=smartcafe_db`, `JWT_SECRET`, `CORS_ORIGIN=http://localhost:8080`, et optionnellement `REDIS_URL=redis://127.0.0.1:6379`, `EMAIL_VERIFICATION_REQUIRED=true`, `SMTP_ENABLED=true`).
2. Vérifier la connexion et appliquer les migrations :
   ```powershell
   cd backend
   npm ci
   node scripts/check-mysql.mjs
   node scripts/migrate-verification.mjs
   ```

### Démarrage des serveurs
```powershell
# Terminal 1 — Backend NestJS (port 3000, préfixe /api)
cd backend
npm run build
npm run start:dev

# Terminal 2 — Frontend React (port 8080)
cd frontendcafe
npm install
npm run dev
```

---

## 4. Tests

```powershell
# Backend : lint, build, tests unitaires et tests E2E (MySQL + Socket.IO)
cd backend
npm run lint
npm run build
node --experimental-vm-modules node_modules/jest/bin/jest.js --runInBand
# PowerShell si mysqld.exe est installé hors PATH
$env:MYSQLD='C:\Program Files\MySQL\MySQL Server 8.0\bin\mysqld.exe'
node scripts/test-isolated-mysql.mjs
# Après compilation du backend, avec les dépendances du frontend installées
node scripts/test-isolated-mysql.mjs --edge

# Frontend : build et tests unitaires
cd frontendcafe
npm run build
npm test
```

---

## 5. Principaux endpoints API (`/api`)

- **Auth** : `POST /auth/register`, `POST /auth/login`, `POST /auth/logout`, `GET /auth/me`, `POST /auth/email/request`, `POST /auth/email/verify`.
- **Admin** : `GET /admin/users`, `POST /admin/users`, `PATCH /admin/users/:id`.
- **Catalogue & Tables** : `GET /products`, `POST/PATCH/DELETE /products`, `GET /tables`, `POST /tables/:id/departure`, `PATCH /tables/:id/cleanliness`.
- **Réservations** : `GET /reservations/config`, `GET /reservations/availability`, `POST /reservations`, `POST /reservations/guest/email/request`, `POST /reservations/guest/email/verify`, `POST /reservations/guest/reference`, `POST /reservations/guest/cancel`, `GET /client/reservations/:reference`, `PATCH /reservations/:id/confirm`, `PATCH /reservations/:id/refuse`.
- **Commandes, Paiements TPE & Reçus** : `POST /orders`, `POST /orders/guest`, `POST /orders/guest/track`, `GET /orders/kitchen`, `PATCH /orders/:id/status`, `POST /orders/:id/payments`, `POST /orders/:id/refund`, `GET /orders/:id/receipt`, `GET /orders/:id/receipts/:paymentId/pdf`, `POST /payments/request`, `GET /payments/pending`, `GET /payments/order/:orderId`, `POST /payments/:id/confirm`, `POST /payments/:id/fail`, `GET /orders/table-performance`.
- **Notifications & Réclamations & Fidélité** : `GET /notifications`, `GET /barista/notifications`, `GET /client/notifications` (`unread-count`, `read-all`, `:id/read`), `GET/POST/PATCH /complaints`, `GET /loyalty/me`, `POST /loyalty/me/rewards/:id/redeem`.

## 6. Événements Socket.IO (`/api/socket.io`)

Authentification par cookie JWT `smartcafe_token` ; rooms isolées `user:<id>` et `role:<role>` (synchronisation multi-instances via `@socket.io/redis-adapter` si `REDIS_URL` est défini) :
- `reservation.created`, `reservation.accepted`, `reservation.rejected`, `reservation.cancelled`, `reservation.updated`
- `order.created`, `order.updated`, `order.ready`
- `payment.completed`, `payment.failed`, `payment.refunded`, `receipt.created`
- `table.status.updated`, `product.updated`
- `complaint.created`, `complaint.replied`
- `notification.created`

---

## 7. Infrastructure AWS & Terraform (`terraform-l5/`)

- **Architecture** : 6 subnets (2 publics ALB/NAT, 2 privés EC2, 2 privés RDS), `LabInstanceProfile`, S3 externes (`s3_photos_bucket`, `s3_deploy_bucket`), SSM Session Manager activé dans `cloud-init-app.sh.tftpl` (`enable_ssh_recovery` pour couper SSH après validation SSM), ElastiCache optionnel (`enable_elasticache = false` par défaut).
- **2e Load Balancer** : non ajouté car non justifié sur l'architecture monolithique V25 (Nginx sépare déjà `/` et `/api` sur l'EC2).
- **Diagrammes** : sources PlantUML/Mermaid dans [docs/evolution-20261204/uml/](docs/evolution-20261204/uml/) et diagramme Draw.io dans [smartcafe-aws-architecture.drawio](docs/evolution-20261204/smartcafe-aws-architecture.drawio).

```powershell
cd terraform-l5
powershell -ExecutionPolicy Bypass -File .\scripts\01-preflight.ps1
powershell -ExecutionPolicy Bypass -File .\scripts\02-package-app.ps1
terraform fmt -recursive
terraform init
terraform validate
terraform plan
```

---

## 8. Limitations connues
- **OTP SMS** : aucun fournisseur SMS configuré (validation du format téléphonique uniquement).
- **SMTP** : nécessite des clés/identifiants externes dans `.env` pour un envoi réel (Konnect a été supprimé du code ; mention historique conservée dans les rapports).
- **Redis** demande un serveur pour les essais réseau. Le mode local utilise MySQL quand Redis est indisponible. Terraform 1.9.8 a été validé localement avec les versions de providers verrouillées.

## Version 049 — corrections ciblées

Disponibilité publique Socket.IO sans données privées, encaissement explicite principal/pourboire/espèces, scroll indépendant et arômes configurables pour les cafés. Migration additive 049, aucune suppression métier. Voir `terraform-l5/GUIDE_HEBERGEMENT_049.md` et `terraform-l5/SECURITY_GROUP_TRANSITION.md` pour les prérequis AWS et la transition des règles existantes. La validation réelle MySQL, navigateur, Gmail et AWS reste à faire.
