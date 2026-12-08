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
| Vérification live HTTP | Backend `:3000` + Frontend `:8080` | `/`, `/api/products`, `/api/tables`, `/api/reservations/config`, `/api/reservations/availability`, `/api/orders` (401 unauth) | **PASS** |
| Tests navigateur Chrome DevTools | Sous-agent `browser` | `DevToolsActivePort` absent (remote debugging Chrome non activé sur le poste) | **BLOCKED** |
| Redis serveur live (`docker compose`) | `docker compose up -d` | Docker Desktop et Redis Server absents de ce poste Windows | **BLOCKED** |
| Terraform CLI (`fmt/validate/plan`) | `terraform validate` | Binaire `terraform` absent du `PATH` sur ce poste | **BLOCKED** |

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
- `GET http://localhost:8080/` (Frontend Vite) : **73 ms** (HTTP 200)
- `GET http://127.0.0.1:3000/api/products` (19 produits) : **14 ms** (HTTP 200)
- `GET http://127.0.0.1:3000/api/tables` (10 tables) : **10 ms** (HTTP 200)
- `GET http://127.0.0.1:3000/api/reservations/config` : **8 ms** (HTTP 200)
- `GET http://127.0.0.1:3000/api/reservations/availability` : **13 ms** (HTTP 200)
## 4. Résolution du blocage Jest / E2E
- `GET http://127.0.0.1:3000/api/orders` (non authentifié) : **HTTP 401**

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

