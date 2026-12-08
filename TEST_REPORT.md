# Rapport de tests — SmartCafé

Date : 08/12/2026  
Environnement : Windows, Node.js v22.17.1, MySQL 8.0 (`127.0.0.1:3306`, base `smartcafe_db`).

## 1. Résumé des suites exécutées

| Suite | Commande | Résultat | Statut |
|---|---|---|---|
| Lint Backend (`oxlint`) | `cd backend; npm run lint` | 0 warning, 0 erreur (110 fichiers) | **PASS** |
| Build Backend (`nest build`) | `cd backend; npm run build` | Compilation TypeScript sans erreur | **PASS** |
| Tests unitaires Backend (`jest`) | `cd backend; npm test` | 11 suites passées / 11, 36 tests passés / 36 | **PASS** |
| Tests E2E Backend + MySQL réel | `node ...jest.js --config ./test/jest-e2e.json --runInBand --detectOpenHandles --verbose --testTimeout=30000` | 6 suites passées / 6, 8 tests passés / 8 (`29.8 s`, exit `0`, aucun handle ouvert) | **PASS** |
| Typecheck Frontend (`tsc --noEmit`) | `cd frontendcafe; node node_modules/typescript/bin/tsc --noEmit` | 0 erreur (après nettoyage du code mort) | **PASS** |
| Build Frontend (`vite build`) | `cd frontendcafe; npm run build` | Bundle client + SSR Nitro générés | **PASS** |
| Tests Frontend (`vitest`) | `cd frontendcafe; npm test` | 2 fichiers passés / 2, 2 tests passés / 2 | **PASS** |
| Vérification live HTTP | Backend `:3000` + Frontend `:5173` (8080 occupé par Oracle `TNSLSNR`) | `/api`, `/api/products`, `/api/tables`, `/api/reservations/config` = 200 ; `/api/orders` = 401 unauth | **PASS** |
| Validation navigateur réelle | Edge headless + CDP (Playwright/Chrome absents) | 5 pages visiteur + 4 rôles connectés, 0 erreur console/HTTP, panier OK | **PASS** |
| Redis serveur live (`docker compose`) | `wsl -l -v`, `docker --version`, services/binaries Redis | WSL non installé, Docker absent, aucun service `redis`/`memurai`, port 6379 libre | **BLOCKED** |
| Terraform CLI (`fmt/validate/plan`) | `where.exe terraform`, PATH, dossiers usuels, `winget`/`choco` | Binaire `terraform` absent ; installation non autorisée | **BLOCKED** |

## 2. Détail par fonctionnalité

| Fonctionnalité | Scénario exécuté | Résultat attendu | Résultat obtenu | Statut |
|---|---|---|---|---|
| **Authentification & unicité e-mail** | `auth.service.spec.ts` : inscription avec e-mail `gerant` et `admin` (casse différente) + `ER_DUP_ENTRY` | Rejet `ConflictException` sans fuite | Rejet confirmé (36/36 tests OK) | **PASS** |
| **Vérification e-mail** | `email-verification.service.spec.ts` : code HMAC, expiration, blocage avant vérif | Validation stricte + quotas | Validé en unitaire (SMTP live non configuré) | **PASS** (SMTP live **BLOCKED**) |
| **Guest OTP SMS & pièce d'identité** | Vérification téléphone validée par regex ; aucun fournisseur SMS configuré | Pas de simulation d'envoi SMS | Aucun fournisseur SMS disponible | **BLOCKED** |
| **Réservations (passé, double, référence, expiration, concurrence)** | `reservations.service.spec.ts`, `concurrency-and-roles.e2e-spec.ts` (2 requêtes simultanées MySQL) + `business.e2e-spec.ts` | Refus passé & doublon, 1 seule réussite sur 2 requêtes concurrentes, lookup `SC-...`, expiration auto | Tous les contrôles passent sur MySQL 8.0 réel | **PASS** |
| **Commandes, paiement partiel/complet, pourboires, reçu PDF, reset table** | `business.e2e-spec.ts` (MySQL réel) : réservation -> réclamation -> commande -> service -> paiement espèces + pourboire -> refus départ si impayé -> solde carte -> PDF `%PDF-` -> checkout table -> rentabilité | Cycle complet transactionnel cohérent | Exécuté sur MySQL 8.0, assertions exactes (`[10, 1, 10]`, `%PDF-`) | **PASS** |
| **Paiement TPE physique (`CASH` & `CARD_TPE`)** | `tpe-payments.e2e-spec.ts` (MySQL réel) : demande `PENDING` + pourboire, refus `403` client, `FAILED`, double confirmation concurrente, reçu PDF, fidélité, libération table | Seul le serveur confirme ; 1 seul `payment_record` | Exécuté sur MySQL 8.0 réel (`tpe-payments.e2e-spec.ts` OK) ; Konnect supprimé | **PASS** |
| **Bug corrigé : migration multi-instructions** | `migrate-verification.mjs` échouait (`ER_PARSE_ERROR`) sur `20261208_036` | Application idempotente de toutes les migrations | `multipleStatements: true` ajouté, script exécuté avec succès | **PASS** |
| **Notifications Barista / Gérant / Client** | `notifications.service.spec.ts` + `http-socket.e2e-spec.ts` | Compteurs séparés par rôle et routage par room | Validé en unitaire et E2E Socket.IO | **PASS** |
| **Socket.IO multi-clients** | `http-socket.e2e-spec.ts` : 4 clients (`gerant`, `barista`, `client1`, `client2`) + 1 anonyme | Rejet anonyme, isolation des rooms, `receipt.created` | 2/2 tests passés sur serveur HTTP/WS réel | **PASS** |
| **Cache Redis (`CatalogCache`)** | `catalog-cache.spec.ts` : MISS -> HIT -> invalidation -> fallback | Fallback MySQL si Redis indisponible | 2/2 tests passés (stub Redis ; serveur Redis live absent) | **PASS** (Redis live **BLOCKED**) |

## 3. Temps de réponse mesurés en direct (MySQL 8.0 actif)
- `GET http://127.0.0.1:5173/` (Frontend Vite) : HTTP 200
- `GET http://127.0.0.1:3000/api/products` (21 produits) : HTTP 200
- `GET http://127.0.0.1:3000/api/tables` (12 tables) : HTTP 200
- `GET http://127.0.0.1:3000/api/reservations/config` : HTTP 200
- `GET http://127.0.0.1:3000/api/orders` (non authentifié) : **HTTP 401**

## 4. Résolution du blocage Jest / E2E

### Diagnostic et corrections appliquées
- **Cause exacte identifiée** : lors des premiers essais de `full-journeys.e2e-spec.ts`, une erreur SQL dans le bloc `afterAll` (ordre de suppression des clés étrangères `loyalty_transactions` / `complaints` avant `orders`) interrompait `afterAll` avant l'appel à `app.close()`, laissant le pool de connexions TypeORM/MySQL ouvert (`Jest did not exit one second after the test run has completed`).
- **Corrections appliquées** :
  - Encapsulation du nettoyage `afterAll` dans `try { ... } finally { if (app) await app.close(); }` dans `full-journeys.e2e-spec.ts` et `tpe-payments.e2e-spec.ts`.
  - Suivi explicite et déconnexion forcée de toutes les instances `socket.io-client` (`activeSockets`) dans `http-socket.e2e-spec.ts` avant `socketService.onApplicationShutdown()` et `httpServer.close()`.
- **Temps réels mesurés** (total `11.847 s`, exit `0`) : `http-socket.e2e-spec.ts`, `business.e2e-spec.ts` (`7.802 s`), `concurrency-and-roles.e2e-spec.ts` (`7.941 s`), `app.e2e-spec.ts` (`8.01 s`), `tpe-payments.e2e-spec.ts` (`9.876 s`), `full-journeys.e2e-spec.ts` (`11.006 s`).

### Fuite Redis résiduelle (corrigée le 08/12/2026)
- **Symptôme** : avec `--detectOpenHandles`, Jest signalait `bound-anonymous-fn` dans `@redis/client/lib/client/command-deadlines` et sortait en code `1`, alors que les 8 tests passaient.
- **Cause** : `redis` (et `@socket.io/redis-adapter`) était importé statiquement même sans `REDIS_URL` ; les clients Redis n'étaient détruits que si `client.isOpen`, donc un client en cours de reconnexion conservait son deadline timer.
- **Correction** : import dynamique de Redis uniquement si `REDIS_URL` est défini ; `destroy()` systématique (dans `try/catch`) au shutdown de `SocketService` et de `CatalogCache`.
- **Résultat** : `--detectOpenHandles` ne signale plus aucun handle, `JEST_EXIT=0`, 6 suites / 8 tests PASS.

## 5. Validation navigateur réelle — 08/12/2026 16:00

Outil : **Microsoft Edge headless** piloté par CDP (`--remote-debugging-port=9222`), sans Playwright ni Chrome Remote Debugging. Frontend Vite sur `:5173`, backend NestJS sur `:3000`, MySQL local.

| Parcours | Résultat observé | Statut |
|---|---|---|
| `/` (visiteur) | Titre + hero + 3 images, 0 erreur console/HTTP, 0 image cassée | **PASS** |
| `/menu` (visiteur) | **21 spécialités**, 19 images, 0 erreur console/HTTP | **PASS** |
| `/reservation` (visiteur) | Formulaire (9 champs), plan de tables, 0 erreur | **PASS** |
| `/connexion` (visiteur) | Formulaire e-mail/mot de passe, 0 erreur | **PASS** |
| `/suivi` (visiteur) | Formulaire nom + code privé, 0 erreur | **PASS** |
| Panier | Clic « Ajouter » → total `8,00 DT`, toast de confirmation | **PASS** |
| Client (`client-c-...@example.test`) | Redirection `/client`, onglets Réservations/Commandes/Fidélité, 0 erreur | **PASS** |
| Gérant (`gerant-g-...@example.test`) | Redirection `/gerant`, produits/tables/encaissements, 0 erreur console après correctif image | **PASS** |
| Barista (`barista-b-...@example.test`) | Redirection `/barista`, commandes reçues, 0 erreur | **PASS** |
| Serveur (`serveur-s-...@example.test`) | Redirection `/serveur`, compteurs service, 0 erreur | **PASS** |

- Le seul 401 observé en visiteur est `/api/auth/me` (attendu, absence de session) ; il n'est pas compté comme erreur.
- L'admin n'a pas de route propre : il est redirigé vers `/gerant` (comportement attendu, pas un bug).
- Les parcours transactionnels complets (commande → barista → serveur → CASH/TPE → PDF → clôture → réutilisation de table) sont couverts par les E2E HTTP/MySQL, pas rejoués en navigateur pour ne pas écrire de données réelles.

## 6. Isolation de la base E2E — BLOCKED

- Les suites E2E utilisent `DB_DATABASE` de `backend/.env`, soit **`smartcafe_db`** : ce n'est pas une base de test dédiée. Des comptes `*@example.test` issus des runs précédents y subsistent (aucune suppression effectuée).
- `smartcafe_user` ne peut pas créer de base : `CREATE DATABASE smartcafe_e2e` → `ER_DBACCESS_DENIED_ERROR`.
- Procédure à exécuter avec un compte MySQL administrateur :
  1. `CREATE DATABASE smartcafe_e2e CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`
  2. Appliquer `terraform-l5/scripts/schema-nouvelle-base.sql` en retirant `CREATE DATABASE`/`USE smartcafe_db`.
  3. `$env:DB_DATABASE='smartcafe_e2e'; node scripts/migrate-verification.mjs`
  4. `$env:DB_DATABASE='smartcafe_e2e'; node --experimental-vm-modules node_modules/jest/bin/jest.js --config ./test/jest-e2e.json --runInBand --detectOpenHandles --verbose --testTimeout=30000`
- Tant que ce compte n'est pas disponible : **BLOCKED** ; ne pas lancer de suite destructive sur `smartcafe_db`.


