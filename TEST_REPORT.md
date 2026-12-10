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



## Correctif réservation ciblé — 2026-12-08 (archive, environnement Linux)

| Vérification | Statut | Preuve / limite |
|---|---|---|
| TypeScript backend build | PASS | `node node_modules/typescript/bin/tsc -p tsconfig.build.json --noEmit` |
| TypeScript backend tests | PASS | `node node_modules/typescript/bin/tsc -p tsconfig.spec.json --noEmit` |
| TypeScript frontend | PASS | `node node_modules/typescript/bin/tsc --noEmit` |
| Vitest frontend | PASS | 4 fichiers, 13/13 tests ; exécution avec `NAPI_RS_FORCE_WASI=true` (dépendances Windows de l'archive). 7 tests de validation et 4 tests du véritable composant React avec API simulée : nom incomplet, erreur récupérable, conflit table, preuve, client. |
| Backend direct Node | PASS | 8/8 contrôles sur le code TypeScript compilé, `node --test` : nom, rollback simulé, création/notification dans la transaction simulée, expiration/déduplication et publication post-commit simulées, clôture, suivi privé, expiration/consommation de preuve avec SQL simulé, Socket.IO local réel avec utilisateurs simulés. |
| Jest backend habituel | BLOCKED | Dépendance native `unrs-resolver` Linux absente de l'archive Windows ; le runner ne résout pas `ts-jest`. Les contrôles directs Node ne constituent pas une exécution Jest. |
| HTTP + MySQL Guest/Client/lifecycle | NOT TESTED | Suite `test/reservations-lifecycle.e2e-spec.ts` ajoutée et typecheckée, SMTP simulé, à exécuter avec MySQL dédié. |
| Concurrence MySQL, archivage avec réclamation et paiement | NOT TESTED | `test/concurrency-and-roles.e2e-spec.ts` existant et `test/business.e2e-spec.ts` enrichi (clôture, réclamation, reçu, nouveau créneau). Aucun serveur MySQL ici. |
| Migration 039 réelle | NOT TESTED | SQL additif fourni ; pas d'exécution sur la base locale ni AWS. |
| SMTP Gmail, navigateur réel, Redis, AWS, multi-instances | NOT TESTED | Pas d'accès à ces environnements. La validation JSDOM et le test Socket.IO loopback ne prouvent pas le fonctionnement end-to-end. |
| Builds de production complets | NOT TESTED | TypeScript exécuté, pas de bundle de production ni de déploiement. |

Commandes sur le poste Windows (depuis le projet) :
- `cd frontendcafe; bun run test`
- `cd backend; node --experimental-vm-modules node_modules/jest/bin/jest.js --runInBand src/reservations/reservations.service.spec.ts --detectOpenHandles`
- `cd backend; node scripts/test-isolated-mysql.mjs --runTestsByPath test/reservations-lifecycle.e2e-spec.ts test/business.e2e-spec.ts test/concurrency-and-roles.e2e-spec.ts test/http-socket.e2e-spec.ts` (depuis la racine backend ; la base temporaire est créée et protégée par le lanceur existant). Si mysqld est hors PATH, configurer MYSQLD selon l'installation. Ne pas exécuter les tests E2E sur `smartcafe_db`.

## Correctif cumulatif — tests du 2026-12-08 (cette session)
| Vérification | Résultat | Preuve / limites |
|---|---|---|
| TypeScript frontend `node node_modules/typescript/bin/tsc --noEmit --noUnusedLocals --noUnusedParameters` | PASS | Exécuté sans erreur |
| Backend `node node_modules/typescript/bin/tsc -p tsconfig.build.json --incremental false` | PASS | Compilation réelle, sans démarrer MySQL |
| Backend `node node_modules/typescript/bin/tsc --noEmit -p tsconfig.spec.json` | PASS | Sources et tests E2E compilent |
| Vitest | PASS 26/26 (5 fichiers) | Tests réservation précédents 13 + 13 tests paiement/RBAC. React/jsdom, API/routeur simulés : navigation selon rôle, header pro, RoleGuard, SessionLayout, restauration de session et retour aux pages publiques, saisie pourboire, décimales, solde, monnaie, double soumission, CASH/CARD_TPE |
| `node --test scripts/test-payment-staff.mjs` (après compilation) | PASS 11/11 | DTO réels, bcrypt réel, guards RBAC réels via métadonnées, services/transactions avec dépôts simulés, contrôle code Guest/hash, montant et idempotence simulée, génération PDF réelle (signature/flux), Socket.IO réel en loopback avec utilisateurs simulés (pas de signal de paiement ni réservation au Barista). Pas de transaction MySQL réelle dans ces tests |
| Build Vite production | BLOCKED | Dépendance native Linux `lightningcss.linux-x64-gnu.node` absente de l'archive Windows. À exécuter sur Windows avec `bun install --frozen-lockfile` puis `bun run build`. Aucun changement des dépendances pour contourner ce blocage |
| E2E MySQL (réservation + TPE/CASH + RBAC) | NOT TESTED | Aucun mysqld disponible ici. Tests préparés dans `test/reservations-lifecycle.e2e-spec.ts` et `test/tpe-payments.e2e-spec.ts` : comptes distincts, accès interdits, client TPE, idempotence concurrente, reçu/points, Guest CASH, code incorrect, conservation des données. Exécuter uniquement sur instance temporaire isolée |
| Navigation réelle Edge, cookies/login des six profils, CORS HTTP réel, SMTP Gmail réel | NOT TESTED | Nécessitent l'environnement local ; tests UI simulés ne prouvent pas la session de navigateur réelle |
| Redis multi-instances, AWS RDS/Terraform, matériel TPE | NOT TESTED | Hors environnement de cette session |

Commandes Windows depuis `backend` : `npm run build`, puis `node --test scripts/test-payment-staff.mjs`. Pour l'E2E, utiliser `node scripts/test-isolated-mysql.mjs reservations-lifecycle.e2e-spec.ts tpe-payments.e2e-spec.ts` (script démarre un nouveau MySQL temporaire ; requiert MySQL 8 et le schéma Terraform existant). Ne jamais modifier DB_DATABASE pour cibler la base métier ; le test TPE refuse un schéma différent de smartcafe_e2e. Depuis `frontendcafe` : `bun run test`, `bun run build`. Ne pas considérer les E2E comme validés avant exécution réelle. Les données SQL de l'utilisateur n'ont pas été importées ni modifiées.

## Suivi réservation et noms Barista — résultats réels (08/12/2026)
| Validation | Résultat |
|---|---|
| Reproduction avec reservation.tsx du correctif précédent, test `same-slot refresh` | FAIL attendu : bouton disabled malgré preuve et table valides |
| Même test après correction | PASS |
| Vitest complet, 7 fichiers | 31/31 PASS (jsdom, API simulée) |
| TypeScript frontend strict et noUnusedLocals/noUnusedParameters | PASS |
| Compilation backend TypeScript (tsconfig.build.json) | PASS |
| node --test scripts/test-payment-staff.mjs | 12/12 PASS (transactions/dépôts simulés ; PDF réel et socket loopback réel) |
| Projection kitchen SQL sur MySQL réel, rollback OTP sur conflit, réservations concurrentes | NOT TESTED : assertions ajoutées aux suites E2E existantes, mysqld absent |
| Navigation de bout en bout avec NestJS + MySQL + SMTP réel | NOT TESTED |
| Build frontend production | NOT TESTED pour cette intervention ; dépendance native Linux manquante lors du précédent correctif |
| Redis multi-instance, AWS | NOT TESTED |

Tests ajoutés : rafraîchissement lent et répété sans désactivation du bouton ; récupération d'une erreur de disponibilités avec preuve intacte ; réponse de preuve malformée ; affichage des noms sur les quatre étapes du Barista et disparition d'une commande servie (API simulée) ; alertes disponibles malgré une erreur des réclamations ; vérification de la projection minimale et du nombre de requêtes (SQL simulé). Les suites MySQL isolées vérifient désormais aussi le rollback de la preuve Guest en cas de conflit, les demandes concurrentes et la projection kitchen sur des lignes réelles. Elles doivent être exécutées avant validation finale.

## 2026-12-08 — Validation ciblée e-mails / notifications / consommation
- PASS: Vitest 32/32, 7 fichiers, React/API simulée, notamment confirmation Guest dynamique et non-régression des formulaires.
- PASS: Node test direct 20/20 (test-payment-staff.mjs + test-reservation-live-consumption.mjs). SMTP simulé, chiffrement, retries, règles de consommation, autorisations, véritable Socket.IO local avec code privé correct/incorrect et isolation de deux réservations.
- PASS: TypeScript frontend/backend et compilation backend.
- NOT TESTED: envoi Gmail réel, navigateur réel avec NestJS/MySQL, migrations MySQL réelles et comportement SQL concurrent, Redis multi-instance, AWS, build Vite production de cette version. Environnement sans serveur MySQL; dépendances natives Windows dans l'archive.
- Les tests directs utilisant des dépôts simulés ne valident pas les contraintes SQL. Les suites E2E fournies restent à lancer avec scripts/test-isolated-mysql.mjs (MySQL 8 temporaire, SMTP désactivé). SMTP ne garantit pas exactement une livraison en cas de réponse réseau ambiguë. Une cloche Guest présente le dernier état autorisé, pas un historique exhaustif serveur.

## 2026-12-08 — Correctif UX/notifications
| Vérification | Résultat |
|---|---|
| TypeScript frontend --noEmit --noUnusedLocals --noUnusedParameters | PASS |
| Vitest, 8 fichiers, 37 tests | PASS 37/37 (jsdom, API/routing simulés) |
| Backend TypeScript build et tsconfig.spec | PASS |
| node --test scripts/test-payment-staff.mjs scripts/test-reservation-live-consumption.mjs scripts/test-notification-ux.mjs | PASS 25/25 (contrôles directs, mocks et Socket.IO local) |
| Production Vite | BLOCKED: module natif lightningcss Linux manquant |
| Navigateur avec vrai backend/MySQL, Gmail, Redis multi-instances, AWS | NOT TESTED |

Les nouveaux tests vérifient notamment le clic et le marquage lu, le ciblage, le contexte Guest pendant la navigation, les réclamations autorisées, les reçus d'une commande Guest et le refus d'un reçu d'une autre commande. Aucune base réelle modifiée. Les résultats précédents ne constituent pas une preuve d'intégration complète.

## V29 — Sécurité et facturation : résultats de cette intervention
- PASS: TypeScript frontend (`node node_modules/typescript/bin/tsc --noEmit`) et compilation backend (`node node_modules/typescript/bin/tsc -p tsconfig.build.json`).
- PASS: 39/39 Vitest sur 8 fichiers (API/DOM simulés); restauration et sortie du suivi Guest, états terminal, saisie de pourboire et précédents tests réservation, RBAC et navigation.
- PASS: 35/35 Node test: `node --test scripts/test-payment-staff.mjs scripts/test-reservation-live-consumption.mjs scripts/test-notification-ux.mjs scripts/test-order-security.mjs` après build. Couverture ciblée: quantités, produits répétés, HMAC replay, e-mail personnel, sessions chiffrées, révocation, rate limit local, code table incorrect, limites d'occupation, replay et PDF multi-pages. Dépôts simulés, avec tests Socket.IO loopback réels déjà inclus.
- PASS: génération par le service PDFKit d'un reçu A4 exemple, rendu visuel inspecté.
- BLOCKED: build Vite (`node node_modules/vite/bin/vite.js build`) : module natif lightningcss.linux-x64-gnu.node manquant dans l'archive de dépendances Windows.
- NOT TESTED: MySQL 8 réel, migrations 042, concurrence réelle, Redis distribué, SMTP Gmail, navigateur complet, script PowerShell Windows et AWS. Les suites E2E ont été adaptées au code de table et la suite TPE comporte des assertions anti-spam/replay; elles doivent être exécutées dans le serveur jetable `smartcafe_e2e`, jamais dans smartcafe_db. `node scripts/test-isolated-mysql.mjs tpe-payments.e2e-spec.ts` depuis backend. Aucun test sur la base réelle. Aucun résultat d'intégration inventé.

## V29 — Demandes exceptionnelles 043
- PASS: 41/41 tests Vitest (API simulée), 44/44 contrôles Node backend dont 9 nouveaux; compilation TypeScript frontend/backend et configuration spec backend. Les contrôles portent sur seuils, agrégation du solde, plafonds absolus, absence de stock/vente avant décision, idempotence, refus, expiration, stock modifié, quotas et accès. Socket.IO loopback existant: isolation réservations Guest; nouvelles notifications de validation testées par simulation.
- Suite `backend/test/order-approvals.e2e-spec.ts` ajoutée et compilée, mais NOT TESTED sur MySQL réel : serveur absent. `node scripts/test-isolated-mysql.mjs order-approvals.e2e-spec.ts` sur poste disposant de MySQL; uniquement base temporaire. Redis distribué, navigateur réel et AWS NOT TESTED.
- Build production Vite BLOCKED : module natif Linux lightningcss absent de l'archive Windows. Ne pas confondre typecheck et build. Installateur Windows non exécuté ici (PowerShell absent); compatibilité vérifiée par hashes et application du patch sur copie.

## V30 ciblée 044 — résultats exécutés
- Backend : compilation `node node_modules/typescript/bin/tsc -p tsconfig.build.json` réussie. `node --test scripts/test-{payment-staff,reservation-live-consumption,notification-ux,order-security,order-approvals}.mjs` : 50/50, dépôts SQL simulés et Socket.IO loopback réel. Tests de seuil, demande sans stock, délivrance, code incorrect et expiré, propriétaire, préflight, quota réclamations et cookie HttpOnly.
- Frontend : `node node_modules/typescript/bin/tsc --noEmit` réussi, `node node_modules/vitest/vitest.mjs run` : 42/42 (9 suites), y compris champ de code et statut autorisé. API simulées, pas navigateur complet.
- Build Vite tenté : bloqué sur `lightningcss.linux-x64-gnu.node` (archive Windows).
- Suite `backend/test/order-approvals.e2e-spec.ts` adaptée au flux à deux validations, non exécutée faute de mysqld. Commande Windows backend : `node scripts/test-isolated-mysql.mjs order-approvals.e2e-spec.ts`; définir MYSQLD si nécessaire. Les migrations, concurrence réelle, Redis multi-instance, navigateur, Gmail et AWS ne sont pas certifiés. Pas de capture réelle. Les tests n'ont touché aucune base réelle.

## V30 — OTP table (045)
Exécutés dans la copie Linux : compilation backend TypeScript, vérification frontend TypeScript, 57/57 contrôles backend (`test-payment-staff`, `test-reservation-live-consumption`, `test-notification-ux`, `test-order-security`, `test-order-approvals`, `test-table-email-access`) et 42/42 tests frontend Vitest. Les sept nouveaux tests backend utilisent un dépôt et un service OTP simulés : normalisation, invitation, refus staff/client, code invalide, preuve consommée, activation du Client authentifié, contrôle des rôles et rejet du token fourni dans le corps de la commande. Les anciens tests de parcours MySQL et Edge ont été adaptés aux cookies ; ils n'ont pas été exécutés (mysqld absent, pas de navigateur/SMTP réel). Aucun déploiement. Les précédents tests frontend n'incluent pas un parcours OTP complet au navigateur. Vérifier sur PC : adresse Guest autorisée, réception Gmail, code invalide puis valide, commande normale 3,50 DT, réessai après rafraîchissement, adresse staff refusée, adresse client redirigée vers connexion, client activé sans OTP, départ puis rejet du cookie précédent, commande exceptionnelle avec code du serveur. Ne pas considérer les tests simulés comme des tests réels MySQL/Gmail.

## V30 — 046 demandes de présence
- Exécuté : TypeScript backend complet (tests compris), émission JavaScript backend, TypeScript frontend, 64 contrôles node:test ciblés (dont 7 nouveaux scénarios présence), 46 tests Vitest/10 fichiers (dont 4 nouveaux contrôles interface). Tous réussis. Les dépôts/transactions SQL et UI sont simulés dans ces tests ; les suites HTTP/MySQL ont été adaptées, non exécutées. Pas de mysqld, SMTP réel, Redis distribué, navigateur complet, AWS ou PowerShell Windows disponible. Build Vite production non revalidé (ancien blocage natif lightningcss). Aucune certification E2E.
- Cas à vérifier sur PC : nettoyage Workbench validé, deux connexions distinctes, 12 tables libres visibles via API, demande Guest et notification sur les deux dashboards, décision unique, OTP réel, activation Client connecté, refus/expiration, départ et code exceptionnel. Test isolé : node scripts/test-isolated-mysql.mjs business.e2e-spec.ts order-approvals.e2e-spec.ts tpe-payments.e2e-spec.ts full-journeys.e2e-spec.ts (mysqld local requis).

## V30 — Migration 047, résultats réellement exécutés
- Compilation backend : `node node_modules/typescript/bin/tsc -p tsconfig.build.json --pretty false` : PASS.
- Frontend : `node node_modules/typescript/bin/tsc --noEmit --pretty false` : PASS.
- Backend : `node --test scripts/test-payment-staff.mjs scripts/test-reservation-live-consumption.mjs scripts/test-notification-ux.mjs scripts/test-order-security.mjs scripts/test-order-approvals.mjs scripts/test-table-email-access.mjs scripts/test-table-presence.mjs scripts/test-staff-history.mjs` : 70/70 (dont 6 nouveaux contrôles SQL paramétré/permissions simulés, monnaie, e-mail chiffré et Guest). Le test des reçus attend maintenant les nouvelles informations publiques, et le test des notifications utilise les nouvelles méthodes individuelles. Pas de MySQL réel dans l'environnement.
- Frontend : `node node_modules/vitest/vitest.mjs run` : 47/47, 10 fichiers (DOM et API simulée, nouveau test de suppression individuelle et groupée).
- Build Vite : BLOCKED, dépendance native Linux lightningcss manquante dans l'archive Windows. Ne pas présenter comme un build de production validé.
- MySQL, Gmail réel, Redis distribué, tests navigateur E2E, AWS/RDS et PowerShell Windows non exécutés. Les tests SQL inspectent les requêtes et paramètres via mocks, ils ne démontrent pas le comportement des transactions sur un moteur réel. Migration 047 additive non exécutée sur un serveur MySQL.

### Validation locale après sauvegarde et migration 047
1. Deux Serveurs : créer un événement commun; lecture puis suppression par A; B doit garder l'événement et son propre compteur. Réessayer après reconnexion. Supprimer toutes les lues puis toutes, vérifier la commande/demande toujours visible au dashboard. Tester un identifiant d'un autre compte.
2. Guest : suivre une commande avec nom/code privé, supprimer une note de statut/reçu, quitter puis retrouver la commande; cette même note ne doit pas revenir. Une nouvelle note doit apparaître. Les anciennes transitions non générées par le suivi ne sont pas reconstituées.
3. Commander 40 DT; Serveur A reçoit 15 + 2 de pourboire, Serveur B 25 + 3. Vérifier 40 de consommation, 5 de pourboire, 45 au total. Tester paiement carte, billet de 50 pour 28, monnaie de 22, et remboursement. Vérifier le nom dans le reçu et l'isolation du rapport Serveur. Un remboursement par un autre employé reste attribué à l'exécutant.
4. Relever commandes/paiements et sommes avant/après archivage. Barista ne peut archiver une préparation; Serveur ne peut archiver une commande impayée ou avec demande en attente. Archiver une terminée, vérifier Gérant et autre employé; restaurer. Vérifier stocks, occupation, fidélité, reçus inchangés.
5. Guest et Client vérifié : créer commande normale, puis exceptionnelle; aucun e-mail de confirmation avant code final. Vérifier `email_outbox` par `order_id` sans afficher le contenu chiffré. En cas de panne SMTP, vérifier que la commande est enregistrée, les tentatives et leur reprise. Fermer le navigateur, reprendre nom/code depuis Gmail et retrouver une commande terminée, archivée et table réoccupée, sans autorisation de commander sur l'ancienne occupation.

## 049 — résultats de cette intervention
- Backend : compilation TypeScript avec émission dist réussie. 79 contrôles ciblés existants réussis, 4 nouveaux tests Node réussis (arômes, limites, monnaie et connexion WebSocket publique réelle locale avec DB simulée).
- Le lancement global des scripts a rencontré 1 échec d'environnement : `test-edge-roles.mjs` nécessite le harnais isolé et MySQL; ne pas le lancer directement. Aucun test MySQL réel exécuté.
- Frontend : TypeScript sans erreur; 5 scénarios du calcul `reviewPayment` exécutés avec Node sur le module TypeScript compilé. Nouveau fichier Vitest inclus mais suite complète bloquée par lightningcss natif manquant sur Linux (dépendances Windows extraites). `vite build` également bloqué. Tests graphiques/mobile/Playwright non exécutés.
- Terraform, Bun, MySQL, Redis, PowerShell absents dans le conteneur; aucun plan, apply, destroy, import AWS ou test Gmail. Aucun coût validé.
- Limites : expiration automatique des demandes TPE non ajoutée; vérification du terminal reste manuelle. Les coûts historiques des nouvelles variantes aromatisées ne sont pas fabriqués : marge incomplète si coût inconnu. Pas de gestion de stock dédiée des arômes. Le passage aux règles SG standalone demande une transition contrôlée de l'état et des règles orphelines. HTTPS public exige certificat ACM, domaine et SSM autorisé.
