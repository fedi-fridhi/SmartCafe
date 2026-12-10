# Historique des livraisons V29/V30 (jusqu’à 049)

Archives fusionnées : ces résultats et procédures anciens ne constituent pas une validation de la copie actuelle. Pour les instructions actives, voir le README racine et audit/GUIDE_DEPLOIEMENT_RESTAURATION.md. Les références de fichiers ci-dessous décrivent les anciennes versions. Ne pas exécuter les anciennes commandes de déploiement.


---

## Source historique : CLEANUP_REPORT.md

# SmartCafé V30 — état de la livraison 048 (09/12/2026)

Cette section remplace les conclusions historiques ci-dessous pour la version actuelle.
Base de travail : copie cumulative 047 ; branche smartcafe-final. Aucune modification de la base réelle, aucun push, aucun apply/destroy. La livraison est partielle au sens de la validation de production.

- Sécurité : session_version, revalidation Socket.IO toutes les 15 secondes, contrôle Origin/CSRF, quotas Guest atomiques partagés MySQL (Redis commandes maintenu).
- Paiements : contrôle de la photographie du solde dans la fenêtre Serveur ; incident initial non reproduit en navigateur réel. Rentabilité : ventes reconnues au règlement complet et coûts historiques sur la même période ; encaissements et remboursements séparés, marge brute et non bénéfice net.
- Migration 048 : guest_rate_windows et users.session_version. Appliquer après 047, après sauvegarde, avant démarrage. Aucun changement obligatoire du .env local ; vérifier les origines CORS et conserver les secrets.
- Tests de cette intervention : 78 contrôles Node groupés + 1 nouveau test healthz ciblé = 79 contrôles distincts réussis ; 48 Vitest réussis ; TypeScript des deux côtés sans erreur. Socket.IO loopback réel avec base simulée. MySQL isolé bloqué (mysqld absent), Vite bloqué (lightningcss natif Linux absent), Jest standard bloqué (résolveur natif absent), npm registry inaccessible (DNS). Aucun test Gmail, SMS, Redis réel, navigateur E2E ou AWS réalisé. Les résultats historiques ci-dessous ne certifient pas 048.
- Reste : véritable OTP SMS (fournisseur), inventaire Admin avant retrait, idempotence réservation complète, historique Guest exhaustif, validation des transactions/paiements et de la rentabilité en MySQL réel, TLS RDS, observabilité/logs, revue Terraform et déploiement autorisé. Pas de suppression de code métier ni changement de dépendances dans cette intervention.
- Consulter documentation/audit/AUDIT_REPORT.md et TEST_REPORT.md pour la matrice et les tests. Les diagrammes 048 sont conceptuels et non rendus/testés.

---

# Historique antérieur à 048 (non revalidé)

# Rapport de nettoyage — SmartCafé

Date : 08/12/2026

## 1. Fichiers supprimés (inutilisés confirmés)

Avant suppression, une analyse statique et une recherche globale de références dans `frontendcafe/src/` ont confirmé zéro importation pour :

1. `frontendcafe/src/components/shared/TableGrid.tsx` — ancien composant de grille de tables remplacé par le rendu intégré dans `serveur.tsx`, `reservation.tsx` et `gerant.tsx`.
2. **38 composants UI shadcn/ui inutilisés** dans `frontendcafe/src/components/ui/` :
   `accordion.tsx`, `alert-dialog.tsx`, `alert.tsx`, `aspect-ratio.tsx`, `avatar.tsx`, `badge.tsx`, `breadcrumb.tsx`, `calendar.tsx`, `card.tsx`, `carousel.tsx`, `chart.tsx`, `checkbox.tsx`, `collapsible.tsx`, `command.tsx`, `context-menu.tsx`, `drawer.tsx`, `dropdown-menu.tsx`, `form.tsx`, `hover-card.tsx`, `input-otp.tsx`, `menubar.tsx`, `navigation-menu.tsx`, `pagination.tsx`, `popover.tsx`, `progress.tsx`, `radio-group.tsx`, `resizable.tsx`, `scroll-area.tsx`, `select.tsx`, `sidebar.tsx`, `slider.tsx`, `switch.tsx`, `table.tsx`, `textarea.tsx`, `toggle-group.tsx` (ainsi que 3 primitives UI associées sans aucune référence).

> Les dossiers universitaires (`historique-L3/`, `rapport-latex/`, `SmartCafe_L3_Terraform/`, `docs/`) et les migrations SQL historiques ont été intégralement conservés.

## 2. Fichiers modifiés et ajoutés

### Backend
- `backend/src/products/products.service.ts` : suppression de l'import inutilisé `ConflictException` (0 warning `oxlint`).
- `backend/src/reservations/reservations.service.ts` : ajout de `expirePastPendingReservations()` et `findClientByReference()`.
- `backend/src/client/client.controller.ts` : ajout de `GET /api/client/reservations/:reference`.
- `backend/src/notifications/notification.entity.ts`, `notifications.service.ts`, `notifications.controller.ts`, `notifications.module.ts` : ajout du ciblage par rôle (`recipient_role`) et des endpoints `/api/barista/notifications/*`.
- `backend/src/orders/orders.service.ts` : création des notifications persistantes barista à la création et à l'annulation de commande.
- `backend/src/live/socket.service.ts` : émission de `receipt.created` lors de `payment.completed` et routage de `notification.created` vers `role:gerant`, `role:barista` et `user:<id>`.
- `backend/scripts/migrate-verification.mjs` : activation de `multipleStatements: true` pour exécuter proprement les migrations multi-instructions (ex. `20261208_036`) et ajout de la colonne `recipient_role` (`20261208_037`).
- `backend/migrations/20261208_037_barista_notifications.sql` : migration additive non destructive.

### Frontend
- `frontendcafe/src/services/api.ts` : correction du bug `checkCardPayment` (`POST /api/card/:id/check` au lieu de `GET`) et ajout des méthodes `baristaNotifications*`.
- `frontendcafe/src/routes/barista.tsx` : affichage du compteur d'alertes non lues barista et acquittement.

### Infrastructure & Documentation
- `terraform-l5/elasticache.tf`, `variables.tf`, `app.tf`, `cloud-init-app.sh.tftpl`, `outputs.tf` : intégration optionnelle d'Amazon ElastiCache Redis (`enable_elasticache = false` par défaut).
- `docs/evolution-20261204/smartcafe-aws-architecture.drawio` : diagramme AWS modifiable.
- `docs/evolution-20261204/uml/02-classes.puml`, `08-aws-actuel.mmd`, `AWS_DECISIONS.md`, `DEMARRAGE_ET_TESTS.md`.

## 3. Mesures avant / après

| Métrique | Avant | Après | Variation |
|---|---|---|---|
| Fichiers sources (`backend/src` + `frontendcafe/src`) | 189 | 150 | -39 fichiers |
| Lignes de code source | 14 872 | 11 311 | -3 561 lignes (-23,9 %) |
| Taille du code source | 1 042 395 octets | 906 698 octets | -135 697 octets (-13,0 %) |
| Bundle CSS frontend (`vite build`) | 112,88 kB | 73,12 kB | -39,76 kB (-35,2 %) |
| Warnings `oxlint` backend | 1 | 0 | -1 (0 erreur) |
| Suites / tests unitaires backend (`jest`) | 8 suites / 25 tests | 11 suites / 36 tests | +3 suites / +11 tests |
| Suites / tests E2E backend (`jest-e2e` MySQL + Socket) | 2 suites / 2 tests | 6 suites / 8 tests | +4 suites / +6 tests |
| Tests frontend (`vitest`) | 1 fichier / 1 test | 2 fichiers / 2 tests | +1 fichier / +1 test |

## 4. Dépendances supprimées (inutilisées confirmées)
- **Backend (`backend/package.json` + `package-lock.json`)** : `smtp-server`, `@types/smtp-server` (0 référence dans `src/` et `test/`).
- **Frontend (`frontendcafe/package.json` + `bun.lock`)** : 34 paquets inutilisés supprimés (`@radix-ui/react-accordion`, `@radix-ui/react-alert-dialog`, `@radix-ui/react-aspect-ratio`, `@radix-ui/react-avatar`, `@radix-ui/react-checkbox`, `@radix-ui/react-collapsible`, `@radix-ui/react-context-menu`, `@radix-ui/react-dropdown-menu`, `@radix-ui/react-hover-card`, `@radix-ui/react-menubar`, `@radix-ui/react-navigation-menu`, `@radix-ui/react-popover`, `@radix-ui/react-progress`, `@radix-ui/react-radio-group`, `@radix-ui/react-scroll-area`, `@radix-ui/react-select`, `@radix-ui/react-separator`, `@radix-ui/react-slider`, `@radix-ui/react-switch`, `@radix-ui/react-toggle`, `@radix-ui/react-toggle-group`, `@radix-ui/react-tooltip`, `cmdk`, `embla-carousel-react`, `input-otp`, `react-day-picker`, `react-resizable-panels`, `recharts`, `vaul`, `qrcode.react`, `react-hook-form`, `@hookform/resolvers`, `zod`, `date-fns`).

## 5. Risques et limitations
- `mock.ts` ne contient plus que des types TypeScript et libellés (`Role`, `Product`, `roleLabels`, etc.) ; aucune donnée mockée n'est utilisée par les vues.
- `use-live-updates.ts` conserve un Socket.IO (utilisateur) ou un SSE (visiteur) par page avec polling de secours 30 s : comportement volontaire, non refactorisé pour éviter une surarchitecture.

## 6. Nettoyage complémentaire (08/12/2026 15:27)

### Fichiers et assets supprimés (références vérifiées à zéro)
- `frontendcafe/src/components/ui/sheet.tsx`
- `frontendcafe/src/components/ui/separator.tsx`
- `frontendcafe/src/hooks/use-mobile.tsx`
- `frontendcafe/src/assets/espresso.jpg`, `patisserie.jpg`, `boisson.jpg` (`hero.jpg` conservé et utilisé par `routes/index.tsx`).

### Code mort retiré
- `frontendcafe/src/data/mock.ts` : tableaux `products`, `tables`, `reservations`, `orders`, `servers`, `loyaltyRules`, `rewards` et types `Server`, `LoyaltyRule`, `Reward` supprimés ; imports d'images retirés.
- `frontendcafe/src/lib/store.tsx` : champs de contexte morts (`setRole`, `servers`, `setServers`, `rules`, `setRules`, `points`, `setPoints`, `reloadOrders`) supprimés.
- `frontendcafe/src/services/api.ts` : 10 méthodes non appelées supprimées.
- `frontendcafe/src/routes/barista.tsx`, `gerant.tsx`, `menu.tsx` et `serveur.tsx` : imports/états/fonction morte supprimés (`OrderRecord`, `updatedAt`, `Bell`, `Check`, `notifications`, `notificationError`, `readNotification`, `PageTitle`).
- `frontendcafe/src/routes/client.tsx` : accès indexé sécurisé (4 erreurs `TS2532` supprimées).

### Optimisations backend
- `orders.service.ts` : helper `paymentTotals()` + `decorateOrders()` (fin du doublon `findAll`/`findForClient`) ; `findAll()` filtre les paiements par ids de commandes ; `decrementStocks()` met à jour les stocks en une requête `CASE`.
- `live/socket.service.ts` + `products/catalog-cache.ts` : import paresseux de Redis, destruction systématique des clients au shutdown → fuite Jest supprimée.

### Mesures actuelles
Méthode : fichiers `.ts/.tsx/.css/.js` sous `backend/src` + `frontendcafe/src`.

| Métrique | Valeur mesurée |
|---|---|
| Fichiers sources | 144 |
| Lignes | 8 024 |
| Octets | 474 953 |
| Assets frontend | 1 (`hero.jpg`) |
| Images backend | 12 (toutes référencées par seeds/migrations, y compris `*-smartcafe.jpg` via la migration 025) |

> Les images `backend/public/images/*-smartcafe.jpg` sont conservées : la migration `20261118_025_photos_individuelles_facultatif.sql` les référence.

## 7. Correctifs de validation finale (08/12/2026 16:08)

Aucune nouvelle suppression de fichier/dépendance : cette passe corrige des défauts détectés par la validation navigateur et le packaging.

### Correctifs
- `frontendcafe/src/services/api.ts` : résolution de l'URL API en développement basée sur `import.meta.env.DEV` (au lieu de « port ≠ 8080 »). Un serveur Vite sur un autre port n'appelle plus `/api` sans proxy ; le build de production reste sur `/api` (Nginx same-origin).
- `frontendcafe/src/components/menu/ProductCard.tsx` + `frontendcafe/src/routes/gerant.tsx` : placeholder visuel (`ShoppingBag`/`ImagePlus`) quand `product.image` est vide, au lieu d'un `<img src="">` (supprime l'avertissement console et les images cassées).
- `terraform-l5/scripts/02-package-app.ps1` :
  - lecture du lockfile backend sans `ConvertFrom-Json` (incompatible PowerShell 5.1 sur ce fichier) ;
  - exclusion de `.wrangler/` (artefact Windows généré avec chemins `..\..\.output`) ;
  - vérifications obligatoires : `frontendcafe/bun.lock` et `backend/migrations/20261208_038_tpe_payments.sql`.
- `.gitignore` : exception `!backend/migrations/20261118_018_reconcile_exported_schema.sql` pour versionner cette migration historique (la règle `*export*.sql` visait les dumps).

### Vérifications associées
- `tsc --noEmit --noUnusedLocals --noUnusedParameters` frontend : **0 erreur** ; `npm run build` + `npm test` : **PASS**.
- Navigateur Edge/CDP : 5 pages visiteur + 4 rôles, **0 erreur console/HTTP** après correctifs.
- Packaging : ZIP **239 entrées / 1,29 Mo**, lockfiles + 40 migrations + 12 images, **sans** `.env`, `node_modules` ni `.wrangler`.
- Aucun `terraform apply/destroy`, aucun push Git.

## Nettoyage ciblé — pourboires libres et séparation du personnel (2026-12-08)
- `routes/client.tsx` et `routes/serveur.tsx` : suppression des boutons de pourcentage et de leurs calculs associés. Le choix partagé `PaymentChoice` remplace les états de saisie et méthode globaux du Client (désormais par commande), réutilisé sur le suivi Guest. Le calcul de monnaie est centralisé dans `lib/payment-money.ts`. L'ancien état local de demande Client est remplacé par les données rechargées depuis le backend.
- `routes/serveur.tsx`, `routes/barista.tsx` : suppression des liens inter-dashboards et des imports Link/Coffee devenus inutiles. `RoleGuard` ne contient plus l'exception serveur→barista. Navigation et bannière/pied publics exclus du layout professionnel. Le calcul commun des destinations évite les conditions répétées de redirection ; catalogue non chargé pour les rôles n'en ayant pas besoin (admin, barista, serveur).
- Backend : réutilisation des DTO, méthodes d'encaissement, colonnes et routes existantes ; création Guest sécurisée partage le même calcul transactionnel. Pas de dépendance retirée ou ajoutée, pas de fichier métier supprimé, pas de migration existante modifiée rétroactivement, pas de données supprimées. Pas d'audit global. Contrôles TypeScript strict et 26 tests frontend, 11 contrôles directs backend réussis ; E2E réels bloqués (voir TEST_REPORT.md).

## Suivi réservation / Barista (08/12/2026)
- Supprimé le mécanisme `refreshKey` qui réinitialisait le chargement de disponibilités sur chaque événement du même créneau ; remplacé par un seul rafraîchissement actif et une demande en attente.
- Remplacé le filtrage répétitif des lignes de commande côté kitchen par un regroupement Map, et ajouté une jointure SQL ciblée sur les utilisateurs et tables ; aucune requête par commande.
- Remplacé les affichages dominants de référence CMD par le nom du client. Références techniques, IDs, migrations et historiques conservés.
- Aucun fichier métier ni dépendance supprimé dans ce suivi. Aucune nouvelle migration, aucun dump ni secret dans le livrable. Aucun changement MySQL réel ou GitHub.

## 2026-12-08 — Nettoyage ciblé
Remplacement du flux d'e-mail unique de confirmation par une outbox par événement; ancienne méthode et dépendance de constructeur inutilisées retirées. Cloche Barista locale remplacée par la cloche commune pour éviter les appels en double; partage des sockets par périmètre autorisé. Terminologie « Code privé » harmonisée dans le parcours modifié. Aucun fichier métier, historique, dépendance, table ni donnée réelle supprimé. L'ancien index unique de l'outbox est remplacé par l'unicité (reservation_id,event_type) dans la migration 040. Les migrations 040 et 041 sont additives pour les données. Tests ciblés 32 frontend et 20 backend réussis; MySQL et SMTP réels non exécutés.

## 2026-12-08 — Nettoyage UX ciblé
- Suppression des cloches Guest intégrées aux formulaires, des listes de notifications dupliquées dans les réclamations, des imports Sparkles et des slogans décoratifs remplacés sur les pages concernées.
- Suppression des anciens blocs de réclamations intégrés, remplacés par des fenêtres/vues dédiées. Centralisation de la navigation par notification et du format de date dans notification-navigation.tsx; suivi Guest dans guest-notifications.tsx.
- Aucun fichier entier, dépendance, migration ni donnée métier supprimé lors de cette intervention. Tests ciblés et TypeScript réussis; build Vite bloqué par dépendance native Linux.

## V29 — Nettoyage ciblé sécurité/session/paiement
- Suppression des anciennes persistances de codes privés et données Guest dans le parcours actif; purge des clés historiques lors de l'initialisation et des changements de compte. Le suivi actif passe par les sessions serveur.
- Remplacement du champ numérique natif de pourboire par l'Input existant avec saisie décimale; suppression du style disparate et des flèches natives. Nouveau rendu PDF sans décorations/emoji inutiles.
- Remplacement des créations publiques non liées à une occupation par le contrôle de code, quantités, idempotence, quotas et validation transactionnelle. Aucun fichier métier entier ni dépendance supprimés; aucune suppression physique de données historiques. Pas d'audit global ni réinstallation de dépendances.

## V29 — Plafond par occupation et validation exceptionnelle
- Remplacement de l'ancien plafond par commande par le calcul du solde cumulé; réutilisation des contrôles de quantité, rate limiting, sessions, idempotence, notifications et transactions existants. Pas de dépendance nouvelle, pas de fichier métier supprimé ni de suppression de données. Pas de variable de seuil dupliquée.
- Nouveaux modules `orders/order-approval.ts`, `OrderApprovals.tsx`, migration 043 et tests ciblés. Les demandes non validées restent distinctes des commandes et statistiques. 41 tests frontend et 44 contrôles backend réussis; intégration MySQL non exécutée.

## V30 ciblée 044
Les formulaires réclamations dans reservation.tsx et suivi.tsx ont été remplacés par des liens vers /reclamations ; réutilisation de CustomerMessages. La saisie du code de table ordinaire disparaît du menu et devient un échange de lien; l'ancien endpoint de délivrance et la compatibilité API sont conservés pour ne pas casser les clients existants. Aucun fichier métier entier supprimé, aucune dépendance ajoutée ni retirée. Les tests historiques de validation ont été adaptés au nouveau contrat plutôt que désactivés.

## V30 — OTP table
Supprimés : interface de copie du lien, parsing du fragment d'URL, API publique de pairing par lien, ancien endpoint de génération de code de table et méthode associée. La table historique `table_order_access` et les migrations 042–044 sont conservées ; la migration additive 045 introduit `table_email_access`. Les autres codes (OTP réservation, code de suivi privé, code exceptionnel) restent distincts. Aucun package ajouté ou retiré.

## V30 — 046
Suppression ciblée du formulaire Serveur « Autoriser e-mail », de l'endpoint POST table-access/authorize et de la méthode manuelle associée. Les fixtures E2E utilisent la demande de présence, les protections et la migration 045 sont conservées. Aucun autre fichier entier ou dépendance supprimé. Pas de nettoyage de données réelles.

## Migration 047
- Remplacement des anciennes méthodes NotificationsService qui modifiaient le `read_at` global par des méthodes individuelles; anciennes routes HTTP conservées. Pas de fichier métier supprimé. Pas de dépendance ajoutée ni supprimée. Les anciennes données et les champs de lecture métier restent conservés.
- Ajout de modules ciblés (staff-history, order-mail, deux composants de dashboard, tests et diagramme); aucune réécriture du projet, aucun changement Terraform.

## Version 049 — corrections ciblées

Disponibilité publique Socket.IO sans données privées, encaissement explicite principal/pourboire/espèces, scroll indépendant et arômes configurables pour les cafés. Migration additive 049, aucune suppression métier. Voir `terraform-l5/GUIDE_HEBERGEMENT_049.md` et `terraform-l5/SECURITY_GROUP_TRANSITION.md` pour les prérequis AWS et la transition des règles existantes. La validation réelle MySQL, navigateur, Gmail et AWS reste à faire.


---

## Source historique : DEMO_GUIDE.md

## Validation locale de la version 048

Depuis le projet Windows, arrêter les processus, sauvegarder MySQL, appliquer la migration 048 après 047. Vérifier `SHOW COLUMNS FROM guest_rate_windows;` et `SHOW COLUMNS FROM users LIKE 'session_version';`. Puis dans deux terminaux `cd backend; npm run start:dev` et `cd frontendcafe; bun run dev` (chacun depuis la racine). Vérifier `GET /api/healthz` puis les parcours Guest, Client, Serveur, Gérant et Barista. Tester paiement partiel, paiement complet, archivage, notifications indépendantes, refus de table, approbation exceptionnelle et récupération du suivi par Gmail.

Pour les tests : `npm ci` dans backend et `bun install --frozen-lockfile` dans frontendcafe seulement si les dépendances sont incompatibles. Backend `npm run build`, `npm test -- --runInBand --detectOpenHandles`, `node --test scripts/test-payment-staff.mjs scripts/test-reservation-live-consumption.mjs scripts/test-notification-ux.mjs scripts/test-order-security.mjs scripts/test-order-approvals.mjs scripts/test-table-email-access.mjs scripts/test-table-presence.mjs scripts/test-staff-history.mjs scripts/test-final-hardening.mjs scripts/test-live-revocation.mjs`. Frontend `bun run build`, `bun run test` (ou `node node_modules/vitest/vitest.mjs run`). Pour MySQL isolé : `node scripts/test-isolated-mysql.mjs order-approvals.e2e-spec.ts` ; installer le serveur MySQL de test et vérifier le script pour le chemin MYSQLD. Ne jamais pointer les tests vers smartcafe_db réelle.

# Guide de démonstration devant le professeur — SmartCafé

Durée estimée : 10–15 minutes.

## 1. Préparation avant la soutenance

```powershell
# 1. Vérifier MySQL (et Redis si Docker est installé)
cd c:\Users\Fedif\Desktop\SmartCafe\SmartCafe\backend
node scripts/check-mysql.mjs
node scripts/migrate-verification.mjs

# 2. Démarrer le backend (Terminal 1)
npm run start:dev

# 3. Démarrer le frontend (Terminal 2)
cd c:\Users\Fedif\Desktop\SmartCafe\SmartCafe\frontendcafe
npm run dev
```

Ouvrir `http://localhost:8080` dans le navigateur (plusieurs onglets ou fenêtres privées pour simuler Client, Barista, Serveur et Gérant simultanément).

## 2. Scénario de démonstration pas à pas

### Étape 1 — Authentification & Unicité des e-mails (2 min)
1. Aller sur `/connexion` -> onglet **Inscription**.
2. Tenter une inscription avec l'adresse d'un compte **Admin** ou **Gérant** existant (en majuscules) : montrer le refus `409` sans fuite d'information.
3. Créer un nouveau compte client (avec `EMAIL_VERIFICATION_REQUIRED=true` + SMTP configuré, saisir le code reçu par e-mail ; sinon connexion directe).

### Étape 2 — Réservation Guest & Contraintes métier (2 min)
1. Sans être connecté, aller sur `/reservation`.
2. Tenter une date passée ou hors horaires (`08:00–20:00` Tunis) : montrer le refus backend.
3. Saisir **Nom et prénom**, **e-mail** (vérifié), **téléphone**, choisir une table disponible et valider -> obtenir la référence publique **`SC-XXXXXX`** et le **code privé**.
4. Aller dans le suivi par référence : montrer que la référence seule ne suffit pas et que le couple **référence + code privé** affiche uniquement les informations autorisées.

### Étape 3 — Temps réel Socket.IO : Commande → Barista → Serveur (3 min)
1. Ouvrir `/barista` dans un onglet, `/serveur` dans un deuxième, et `/menu` (ou `/client`) dans un troisième.
2. Passer une commande depuis `/menu` : elle apparaît instantanément sur `/barista` (avec le compteur de notifications non lues barista).
3. Sur `/barista`, faire avancer la commande : `Accepter` → `Commencer` → `Marquer prête`.
4. Côté client, la notification de commande prête arrive en temps réel via Socket.IO.

### Étape 4 — Paiement, Pourboire, Reçu PDF & Reset Table (3 min)
1. Sur `/serveur`, marquer la commande **Servie**.
2. Tenter de libérer la table (`Départ`) avant le paiement : montrer le refus (`409` : commande encore non réglée).
3. Enregistrer un paiement **Espèces** (ou **Carte** en environnement de test) avec un **pourboire** (ex. 10 % ou 2,50 DT).
4. Télécharger le **reçu PDF** (`/api/orders/:id/receipts/:paymentId/pdf`) : montrer le détail produits, sous-total, pourboire, total payé et mode de paiement.
5. Clôturer la table (`Départ`) : la table repasse à `libre` (`a_nettoyer`), le panier client est vide et la table peut être réutilisée sans données du client précédent.

### Étape 5 — Réclamations & Rentabilité par table (2 min)
1. Côté Client (ou Guest avec `SC-...` + code), envoyer une réclamation.
2. Côté Gérant (`/gerant`), consulter la réclamation reçue en temps réel, répondre et passer le statut à `RESOLVED`.
3. Dans l'onglet **Performance par table** (`/gerant`), filtrer sur la journée : montrer le **CA**, le **coût des ventes**, le **bénéfice brut**, les **pourboires séparés du CA**, le **panier moyen** et le **taux d'occupation**.

### Étape 6 — Architecture AWS & Terraform (2 min)
1. Présenter [smartcafe-aws-architecture.drawio](docs/evolution-20261204/smartcafe-aws-architecture.drawio) (6 subnets, ALB public, NAT Instance, EC2 privée + SSM Session Manager, RDS MySQL privée, ElastiCache optionnel).
2. Expliquer pourquoi un **2e Load Balancer interne** n'est pas nécessaire sur l'architecture monolithique V25 ([AWS_DECISIONS.md](docs/evolution-20261204/AWS_DECISIONS.md)).
3. Sur un poste avec Terraform installé :
   ```powershell
   cd terraform-l5
   terraform fmt -recursive
   terraform validate
   terraform plan
   ```


---

## Source historique : FICHIERS_MODIFIES.md

# V30 049

190 fichiers cumulatifs, 57 modifiés/ajoutés depuis 048. Aucun fichier métier supprimé.

## Intervention 049
- `AGENTS.md`
- `CLEANUP_REPORT.md`
- `DEMO_GUIDE.md`
- `HANDOVER.md`
- `PROJECT_STATUS.md`
- `README.md`
- `TEST_REPORT.md`
- `backend/migrations/20261209_049_coffee_flavors.sql`
- `backend/scripts/migrate-verification.mjs`
- `backend/scripts/test-v30-049.mjs`
- `backend/scripts/write-runtime-env.mjs`
- `backend/src/live/socket-events.ts`
- `backend/src/live/socket.service.ts`
- `backend/src/orders/dto/create-order.dto.ts`
- `backend/src/orders/order-item.entity.ts`
- `backend/src/orders/order-options.ts`
- `backend/src/orders/order-protection.ts`
- `backend/src/orders/orders.controller.ts`
- `backend/src/orders/orders.service.ts`
- `backend/src/orders/tpe-payments.controller.ts`
- `backend/src/products/coffee-flavors.controller.ts`
- `backend/src/products/products.module.ts`
- `backend/src/schema-readiness.ts`
- `documentation/audit/AWS_INFRASTRUCTURE_AUDIT.md`
- `documentation/audit/TEST_REPORT.md`
- `documentation/diagrams/AWS_SECURITY_V30_049.puml`
- `documentation/diagrams/DOMAIN_V30_049.puml`
- `documentation/diagrams/SEQUENCE_ORDER_FLAVOR_049.puml`
- `documentation/diagrams/SEQUENCE_PAYMENT_049.puml`
- `documentation/diagrams/SEQUENCE_TABLE_AVAILABILITY_049.puml`
- `documentation/diagrams/USE_CASE_V30_049.puml`
- `frontendcafe/src/components/menu/ProductCard.tsx`
- `frontendcafe/src/components/shared/CoffeeFlavorManager.tsx`
- `frontendcafe/src/components/shared/PaymentChoice.tsx`
- `frontendcafe/src/data/mock.ts`
- `frontendcafe/src/hooks/use-live-connection.ts`
- `frontendcafe/src/hooks/use-live-updates.ts`
- `frontendcafe/src/lib/payment-money.ts`
- `frontendcafe/src/lib/store.tsx`
- `frontendcafe/src/routes/gerant.tsx`
- `frontendcafe/src/routes/menu.tsx`
- `frontendcafe/src/routes/reservation.tsx`
- `frontendcafe/src/routes/serveur.tsx`
- `frontendcafe/src/services/api.ts`
- `frontendcafe/src/test/payment-review.test.ts`
- `terraform-l5/GUIDE_HEBERGEMENT_049.md`
- `terraform-l5/README.md`
- `terraform-l5/SECURITY_GROUP_TRANSITION.md`
- `terraform-l5/app.tf`
- `terraform-l5/cloud-init-app.sh.tftpl`
- `terraform-l5/elasticache.tf`
- `terraform-l5/network.tf`
- `terraform-l5/scripts/02-package-app.ps1`
- `terraform-l5/security-group-rules.tf`
- `terraform-l5/ssm.tf`
- `terraform-l5/terraform.tfvars.example`
- `terraform-l5/variables.tf`

## Ensemble cumulatif
- `AGENTS.md`
- `CLEANUP_REPORT.md`
- `DEMO_GUIDE.md`
- `HANDOVER.md`
- `PROJECT_STATUS.md`
- `README.md`
- `TEST_REPORT.md`
- `backend/.env.example`
- `backend/migrations/20261208_039_reservation_expiry_index.sql`
- `backend/migrations/20261208_040_reservation_mail_events.sql`
- `backend/migrations/20261208_041_consumption_session.sql`
- `backend/migrations/20261208_042_order_protection.sql`
- `backend/migrations/20261208_043_order_approvals.sql`
- `backend/migrations/20261208_044_exception_codes.sql`
- `backend/migrations/20261208_045_table_email_access.sql`
- `backend/migrations/20261208_046_table_access_requests.sql`
- `backend/migrations/20261209_047_staff_history.sql`
- `backend/migrations/20261209_048_shared_guest_quotas.sql`
- `backend/migrations/20261209_049_coffee_flavors.sql`
- `backend/scripts/migrate-verification.mjs`
- `backend/scripts/test-edge-roles.mjs`
- `backend/scripts/test-final-hardening.mjs`
- `backend/scripts/test-live-revocation.mjs`
- `backend/scripts/test-notification-ux.mjs`
- `backend/scripts/test-order-approvals.mjs`
- `backend/scripts/test-order-security.mjs`
- `backend/scripts/test-payment-staff.mjs`
- `backend/scripts/test-reservation-live-consumption.mjs`
- `backend/scripts/test-staff-history.mjs`
- `backend/scripts/test-table-email-access.mjs`
- `backend/scripts/test-table-presence.mjs`
- `backend/scripts/test-v30-049.mjs`
- `backend/scripts/write-runtime-env.mjs`
- `backend/src/app.controller.ts`
- `backend/src/app.module.ts`
- `backend/src/auth/auth.controller.ts`
- `backend/src/auth/auth.service.ts`
- `backend/src/auth/guest-session.controller.ts`
- `backend/src/auth/guest-session.ts`
- `backend/src/auth/jwt-cookie.guard.ts`
- `backend/src/auth/optional-jwt-cookie.guard.ts`
- `backend/src/auth/request-origin.ts`
- `backend/src/auth/session-revocation.ts`
- `backend/src/complaints/complaints.controller.ts`
- `backend/src/email/email-outbox.entity.ts`
- `backend/src/email/email.service.spec.ts`
- `backend/src/email/email.service.ts`
- `backend/src/email/order-mail.ts`
- `backend/src/email/reservation-mail.ts`
- `backend/src/live/live-auth.ts`
- `backend/src/live/socket-events.ts`
- `backend/src/live/socket.service.ts`
- `backend/src/main.ts`
- `backend/src/notifications/notification.entity.ts`
- `backend/src/notifications/notifications.controller.ts`
- `backend/src/notifications/notifications.module.ts`
- `backend/src/notifications/notifications.service.spec.ts`
- `backend/src/notifications/notifications.service.ts`
- `backend/src/orders/dto/create-order.dto.ts`
- `backend/src/orders/dto/record-payment.dto.ts`
- `backend/src/orders/order-approval.ts`
- `backend/src/orders/order-item.entity.ts`
- `backend/src/orders/order-options.ts`
- `backend/src/orders/order-protection.ts`
- `backend/src/orders/order-rate-limit.ts`
- `backend/src/orders/order.entity.ts`
- `backend/src/orders/orders.controller.ts`
- `backend/src/orders/orders.module.ts`
- `backend/src/orders/orders.service.ts`
- `backend/src/orders/payment-money.ts`
- `backend/src/orders/payment-record.entity.ts`
- `backend/src/orders/receipt-pdf.ts`
- `backend/src/orders/staff-history.ts`
- `backend/src/orders/table-email-access.service.ts`
- `backend/src/orders/table-performance.ts`
- `backend/src/orders/tpe-payments.controller.ts`
- `backend/src/products/coffee-flavors.controller.ts`
- `backend/src/products/products.module.ts`
- `backend/src/reservations/guest-verification.service.ts`
- `backend/src/reservations/reservations.controller.ts`
- `backend/src/reservations/reservations.module.ts`
- `backend/src/reservations/reservations.service.spec.ts`
- `backend/src/reservations/reservations.service.ts`
- `backend/src/schema-readiness.ts`
- `backend/src/shared/guest-rate-limit.ts`
- `backend/src/tables/consumption-policy.ts`
- `backend/src/tables/consumption.service.ts`
- `backend/src/tables/tables.controller.ts`
- `backend/src/tables/tables.module.ts`
- `backend/src/tables/tables.service.spec.ts`
- `backend/src/tables/tables.service.ts`
- `backend/src/users/admin.controller.ts`
- `backend/src/users/dto/create-team-user.dto.ts`
- `backend/src/users/user.entity.ts`
- `backend/src/users/users.controller.ts`
- `backend/src/users/users.service.ts`
- `backend/test/business.e2e-spec.ts`
- `backend/test/full-journeys.e2e-spec.ts`
- `backend/test/order-approvals.e2e-spec.ts`
- `backend/test/reservations-lifecycle.e2e-spec.ts`
- `backend/test/tpe-payments.e2e-spec.ts`
- `documentation/audit/AUDIT_REPORT.md`
- `documentation/audit/AWS_INFRASTRUCTURE_AUDIT.md`
- `documentation/audit/BUG_REPORT.md`
- `documentation/audit/IMPLEMENTATION_PLAN.md`
- `documentation/audit/MISSING_FEATURES.md`
- `documentation/audit/REQUIREMENTS_CHECKLIST.md`
- `documentation/audit/TEST_REPORT.md`
- `documentation/audit/USE_CASE_PROPOSED.puml`
- `documentation/diagrams/AWS_SECURITY_V30_049.puml`
- `documentation/diagrams/AWS_V30_048.puml`
- `documentation/diagrams/DOMAIN_V30_048.puml`
- `documentation/diagrams/DOMAIN_V30_049.puml`
- `documentation/diagrams/SEQUENCE_BOOKING_V30_048.puml`
- `documentation/diagrams/SEQUENCE_ORDER_APPROVAL_V30.puml`
- `documentation/diagrams/SEQUENCE_ORDER_FLAVOR_049.puml`
- `documentation/diagrams/SEQUENCE_PAYMENT_049.puml`
- `documentation/diagrams/SEQUENCE_PAYMENT_V30_048.puml`
- `documentation/diagrams/SEQUENCE_SECURITY_V30_048.puml`
- `documentation/diagrams/SEQUENCE_TABLE_AVAILABILITY_049.puml`
- `documentation/diagrams/SEQUENCE_TABLE_EMAIL_OTP_V30.puml`
- `documentation/diagrams/STAFF_HISTORY_V30.puml`
- `documentation/diagrams/USE_CASE_RECLAMATIONS_V30.puml`
- `documentation/diagrams/USE_CASE_V30_049.puml`
- `frontendcafe/src/components/layout/SessionLayout.tsx`
- `frontendcafe/src/components/layout/SiteHeader.tsx`
- `frontendcafe/src/components/menu/ProductCard.tsx`
- `frontendcafe/src/components/shared/CoffeeFlavorManager.tsx`
- `frontendcafe/src/components/shared/CustomerMessages.tsx`
- `frontendcafe/src/components/shared/ManagerOrders.tsx`
- `frontendcafe/src/components/shared/NotificationBell.tsx`
- `frontendcafe/src/components/shared/OrderApprovals.tsx`
- `frontendcafe/src/components/shared/PaymentChoice.tsx`
- `frontendcafe/src/components/shared/ReceiptButton.tsx`
- `frontendcafe/src/components/shared/RoleGuard.tsx`
- `frontendcafe/src/components/shared/StaffFinance.tsx`
- `frontendcafe/src/components/shared/StaffOrderHistory.tsx`
- `frontendcafe/src/components/shared/TablePerformance.tsx`
- `frontendcafe/src/components/shared/TablePresenceRequests.tsx`
- `frontendcafe/src/data/mock.ts`
- `frontendcafe/src/hooks/use-live-connection.ts`
- `frontendcafe/src/hooks/use-live-updates.ts`
- `frontendcafe/src/lib/guest-notifications.tsx`
- `frontendcafe/src/lib/guest-session-queue.ts`
- `frontendcafe/src/lib/notification-navigation.tsx`
- `frontendcafe/src/lib/payment-money.ts`
- `frontendcafe/src/lib/reservation-form.ts`
- `frontendcafe/src/lib/role-routing.ts`
- `frontendcafe/src/lib/store.tsx`
- `frontendcafe/src/routeTree.gen.ts`
- `frontendcafe/src/routes/__root.tsx`
- `frontendcafe/src/routes/barista.tsx`
- `frontendcafe/src/routes/client.tsx`
- `frontendcafe/src/routes/connexion.tsx`
- `frontendcafe/src/routes/gerant.tsx`
- `frontendcafe/src/routes/index.tsx`
- `frontendcafe/src/routes/menu.tsx`
- `frontendcafe/src/routes/reclamations.tsx`
- `frontendcafe/src/routes/reservation.tsx`
- `frontendcafe/src/routes/serveur.tsx`
- `frontendcafe/src/routes/suivi.tsx`
- `frontendcafe/src/services/api.ts`
- `frontendcafe/src/styles.css`
- `frontendcafe/src/test/barista-names.test.tsx`
- `frontendcafe/src/test/exception-code.test.tsx`
- `frontendcafe/src/test/guest-notifications.test.tsx`
- `frontendcafe/src/test/manager-notifications.test.tsx`
- `frontendcafe/src/test/payment-review.test.ts`
- `frontendcafe/src/test/payment-snapshot.test.ts`
- `frontendcafe/src/test/payment-staff.test.tsx`
- `frontendcafe/src/test/reservation-form.test.ts`
- `frontendcafe/src/test/reservation-page.test.tsx`
- `frontendcafe/src/test/table-presence.test.tsx`
- `frontendcafe/vite.config.ts`
- `terraform-l5/GUIDE_HEBERGEMENT_049.md`
- `terraform-l5/README.md`
- `terraform-l5/SECURITY_GROUP_TRANSITION.md`
- `terraform-l5/app.tf`
- `terraform-l5/cloud-init-app.sh.tftpl`
- `terraform-l5/data.tf`
- `terraform-l5/egress-ha.tf`
- `terraform-l5/elasticache.tf`
- `terraform-l5/monitoring.tf`
- `terraform-l5/network.tf`
- `terraform-l5/outputs.tf`
- `terraform-l5/scripts/02-package-app.ps1`
- `terraform-l5/security-group-rules.tf`
- `terraform-l5/ssm.tf`
- `terraform-l5/terraform.tfvars.example`
- `terraform-l5/variables.tf`


---

## Source historique : HANDOVER.md

# HANDOVER — SmartCafé

- **Dernière mise à jour** : 08/12/2026 16:08 (Africa/Tunis)
- **Dépôt Git** : présent à la racine (`C:\Users\Fedif\Desktop\SmartCafe\SmartCafe\.git`), branche `smartcafe-final`, remote `origin` = `git@github.com:fedi-fridhi/SmartCafe.git`. **Aucun push effectué.**
- **Point de restauration** : tag local `pre-aws-validation-20261208` (HEAD `fea37ce`).
- **Phase actuelle** : validation technique finale et préparation AWS. Application démarrée et validée dans un vrai navigateur (Edge headless via CDP), packaging vérifié, blocages externes confirmés et documentés.

## Session du 08/12/2026 (16:00–16:08)

### Git et protection
- Dépôt déjà initialisé (branche `smartcafe-final`, commits `42e05c3` puis `7772380`).
- **Correction `.gitignore`** : la règle générique `*export*.sql` excluait à tort la migration historique `backend/migrations/20261118_018_reconcile_exported_schema.sql` (ce n'est pas un dump). Exception ajoutée et fichier versionné.
- Commit local `fea37ce` (`chore(git): track historical schema migration ignored by export rule`) + tag `pre-aws-validation-20261208`. Aucun secret suivi (`.env`, `tfstate`, `tfvars`, `*.pem/key/zip` ignorés).

### Installation reproductible
- Backend : `npm ci --dry-run` → OK ; `@aws-sdk/client-s3` présent dans `package-lock.json`.
- Frontend : `bun install --frozen-lockfile` → **« Checked 446 installs across 501 packages (no changes) »**, exit 0.
- Aucune dépendance supprimée n'est requise par une installation propre.

### Démarrage réel
- Backend `node dist/main.js` sur `:3000` : `/api` 200, `/api/products` 200, `/api/tables` 200, `/api/reservations/config` 200. MySQL OK, Redis absent → fallback MySQL sans erreur.
- Frontend `bun run dev -- --port 5173 --strictPort` : toutes les routes publiques répondent 200.
- **Port 8080 occupé sur ce poste par Oracle `TNSLSNR`** : ne pas lancer le frontend sur 8080 ici. Utiliser 5173 (ou libérer 8080) et ajouter l'origine à `CORS_ORIGIN`.
- Build de production vérifié : le bundle SSR utilise bien `"/api"` (proxy Nginx), pas `:3000`.

### Correctifs appliqués
- `src/services/api.ts` : la base API en développement dépend désormais de `import.meta.env.DEV` (au lieu de « port ≠ 8080 »). Cela corrige l'appel `/api` sans proxy quand Vite démarre sur un autre port ; le build de production continue d'utiliser `/api` (same-origin Nginx).
- `src/components/menu/ProductCard.tsx` et `src/routes/gerant.tsx` : plus de `<img src="">` pour les produits sans image (placeholder `ShoppingBag`/`ImagePlus`). Supprime l'avertissement console et les images « cassées ».
- `terraform-l5/scripts/02-package-app.ps1` :
  - vérification du lockfile backend sans `ConvertFrom-Json` (PowerShell 5.1 échouait sur le gros JSON) ;
  - `.wrangler/` exclu du ZIP (artefact Windows généré, chemins `..\..\.output`) ;
  - entrées obligatoires ajoutées : `frontendcafe/bun.lock` et `backend/migrations/20261208_038_tpe_payments.sql`.

### Validation navigateur réelle (Edge headless + CDP, sans Playwright)
- Playwright absent, Chrome absent ; **Edge installé** et piloté en headless via CDP (aucune installation, aucun Chrome Remote Debugging).
- Pages visiteur : `/`, `/menu`, `/reservation`, `/connexion`, `/suivi` → **200, 0 erreur console, 0 erreur HTTP, 0 image cassée**.
- Panier : ajout du premier produit → total `8,00 DT`, toast « Espresso Test ajouté au panier », panier non vide.
- Connexion réelle avec comptes E2E existants (`Password123!`) et redirection correcte :
  - `client` → `/client` (réservations/commandes/fidélité affichées) ;
  - `gérant` → `/gerant` (produits, tables, encaissements) ;
  - `barista` → `/barista` (commandes reçues) ;
  - `serveur` → `/serveur` (service en salle, compteurs) ;
  - admin → `/gerant` (pas de route `/admin`, comportement normal).
- Captures : `%TEMP%\smartcafe-guest_*.png`, `%TEMP%\smartcafe-role_*.png` (hors dépôt).

### Packaging
- `powershell -ExecutionPolicy Bypass -File terraform-l5/scripts/02-package-app.ps1` → **exit 0**.
- Archive `terraform-l5/app_artifacts/smartcafe-app.zip` : **239 entrées, 1,29 Mo**, 40 migrations SQL, 12 images, `backend/package-lock.json`, `frontendcafe/bun.lock`, `schema.sql` ; **0 `.env`, 0 `node_modules`, 0 `.wrangler`**.
- Chemin de base neuve : `schema.sql` + `backend/scripts/migrate-verification.mjs` (crée `complaints`, `tpe_payment_requests`, `card_checkouts`, colonnes coût/tip/rôle). Les migrations additives sont ré-exécutables.

### Blocages vérifiés (non résolus, causes externes)
1. **Redis live** : WSL non installé, Docker absent, aucun binaire/service `redis`/`memurai`, port 6379 libre. Cache validé uniquement par tests/stub + fallback MySQL.
2. **Terraform CLI** : absent de `Get-Command`, `where.exe`, PATH et dossiers usuels. `winget` et `choco` présents mais aucune installation administrative effectuée.
3. **AWS Academy** : `aws sts get-caller-identity` → **`ExpiredToken`**. Aucun déploiement, aucun credential contourné.
4. **Base E2E dédiée** : les E2E utilisent `DB_DATABASE` de `backend/.env` (= `smartcafe_db`), pas une base isolée. `smartcafe_user` n'a pas le droit `CREATE DATABASE` (`ER_DBACCESS_DENIED_ERROR`). Aucune donnée réelle supprimée ; les comptes `*@example.test` issus des runs précédents restent présents.
5. **SMTP / SMS / TPE matériel** : externes, non testables ici ; workflows logiciels validés par les tests.

### Résultats réels de tests
- Backend (dernière exécution, code backend inchangé depuis) : lint OK, build OK, **11 suites / 36 tests PASS**, E2E **6 suites / 8 tests PASS, exit 0, aucun handle ouvert**.
- Frontend (ré-exécuté après les correctifs ci-dessus) : `tsc --noEmit --noUnusedLocals --noUnusedParameters` **0 erreur**, `npm run build` **OK**, `npm test` **2 fichiers / 2 tests PASS**.

## Commandes de reprise
```powershell
cd c:\Users\Fedif\Desktop\SmartCafe\SmartCafe\backend
npm run lint
npm run build
node --experimental-vm-modules node_modules/jest/bin/jest.js --runInBand
node --experimental-vm-modules node_modules/jest/bin/jest.js --config ./test/jest-e2e.json --runInBand --detectOpenHandles --verbose --testTimeout=30000

cd ..\frontendcafe
npm run build
npm test

cd ..\terraform-l5
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\02-package-app.ps1
```

## Procédures à exécuter par l'utilisateur (blocages)
```powershell
# Redis local (Docker Desktop requis)
cd c:\Users\Fedif\Desktop\SmartCafe\SmartCafe
docker compose up -d redis
# puis dans backend/.env : REDIS_URL=redis://127.0.0.1:6379

# Terraform (au choix, installation utilisateur)
winget install --id Hashicorp.Terraform -e
# ou : choco install terraform
cd terraform-l5
terraform fmt -check -recursive
terraform init
terraform validate
# terraform plan uniquement après renouvellement de la session AWS Academy

# AWS Academy : démarrer une nouvelle session, puis revérifier
aws sts get-caller-identity

# Base E2E dédiée (droits administrateur MySQL requis)
# CREATE DATABASE smartcafe_e2e CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
# puis appliquer schema.sql (en retirant USE smartcafe_db) + migrate-verification.mjs
# et lancer Jest avec $env:DB_DATABASE='smartcafe_e2e'
```

## Correctif réservation ciblé — 2026-12-08
- Base de travail : archive SmartCafe(1).rar, `.git/HEAD` = `refs/heads/smartcafe-final`. Aucun accès au projet Windows en direct, aucun push. Appliquer le patch après `git apply --check`.
- `reservation.tsx` + `lib/reservation-form.ts` : validations Guest alignées sur le backend, adresse du compte pour Client, raisons de blocage visibles, erreurs de soumission indépendantes des disponibilités, sélection et preuve conservées si récupérables, garde anti double clic. La preuve reste en mémoire (pas de stockage persistant de la preuve).
- `lib/store.tsx`, `routes/gerant.tsx`, `routes/client.tsx`, `routes/serveur.tsx`, `hooks/use-live-updates.ts` : actualisation des réservations et conservation des erreurs ; rafraîchissement en attente en cas d'événements rapprochés. Les événements HTTP existants sont publiés après les transactions.
- `reservations.service.ts` : une seule opération d'expiration réutilisée par les lectures et un timer 30 s, transaction READ COMMITTED, batch 100, `FOR UPDATE SKIP LOCKED`, notifications dédupliquées et signaux après commit. Une demande en attente expire dès le début du créneau (elle ne pouvait déjà plus être confirmée à cet instant). Les réservations confirmées nécessitent une clôture humaine si leur créneau est dépassé. Aucun changement automatique du statut physique/de la propreté d'une table.
- Archivage logique par statuts finaux `terminee`, `annulee`, `refusee` : exclus des listes actives mais conservés en SQL. Le rapport `orders/table-performance.ts` compte toutes les lignes ; les réclamations et l'outbox ont des FK vers `reservations`, les références privées servent au suivi. Aucun DELETE métier ni purge historique autorisé par ce correctif. La suppression physique ne serait sûre qu'après une stratégie d'archivage/statistiques et de rétention dédiée.
- Migration additive `backend/migrations/20261208_039_reservation_expiry_index.sql` : index `(status, starts_at, id)`, idempotent, ajouté au lanceur `scripts/migrate-verification.mjs`. Non exécutée sur la base réelle.
- Tests : 13 Vitest réussis (11 nouveaux ciblés, 2 anciens) ; 8 contrôles directs Node sur le backend compilé (SQL simulé, un test Socket.IO réel en loopback avec utilisateurs simulés) ; typecheck frontend et backend (build et spec) sans erreur. Voir TEST_REPORT.md pour limites.
- Prochaine action : sauvegarder le projet local et MySQL, appliquer le patch, exécuter la migration 039 après sélection explicite du schéma, lancer les tests E2E dans le MySQL temporaire `smartcafe_e2e` via `backend/scripts/test-isolated-mysql.mjs`. Relancer les deux serveurs puis vérifier Guest → notification gérant → confirmation/annulation. Ne pas tester de suppression sur la base réelle.

## Correctif cumulatif réservations + pourboires + espaces du personnel — 2026-12-08
- Base : archive `SmartCafe(1).rar`, branche locale inscrite dans `.git/HEAD` = `smartcafe-final`. Toutes les corrections du précédent patch réservations sont conservées. Ce patch unique part de l'archive originale ; ne pas appliquer les deux patches successivement. Aucun accès direct au PC Windows, aucune écriture MySQL réelle, aucun push ou déploiement.
- Paiement : champ libre en DT partagé par Client et Guest, demande Guest authentifiée par nom + code privé (haché, contrôle d'appartenance, limitation de tentatives), CASH et CARD_TPE restent exclusivement des règlements physiques. Le solde est recalculé sous verrou de commande, pas à partir d'un total client. Le serveur conserve l'encaissement partiel et calcule la monnaie avec le montant réellement reçu, pourboire inclus ; pour une demande CASH en attente, confirmation bloquée si montant reçu insuffisant. Validation par cents : deux décimales selon DECIMAL(8,2), pourboire de 0 jusqu'au montant hors pourboire de ce paiement, sans dépasser la capacité SQL. Cette limite métier conservatrice est un choix du correctif ; pas de nouveau système de remise (remise existante = 0). Une ancienne demande PENDING hors limite doit être annulée/recréée, pas modifiée rétroactivement.
- Reçus et historique : `payment_records.tip` / `tpe_payment_requests.tip_amount` existants ; les justificatifs PDF et le reçu HTML les affichent déjà, recettes et points restent fondés sur le montant hors pourboire. Le visiteur suit sa demande dans `/suivi` et le reçu peut être remis par le serveur ; pas de téléchargement public anonyme de PDF ajouté. Le statut de la demande est relu depuis MySQL au rafraîchissement, y compris en session Client. Le suivi Guest refuse le code incorrect et ne renvoie pas les IDs de paiement internes.
- Comptes : `POST /api/users` (gérant uniquement) accepte `role=serveur|barista`, jamais admin/gerant/client. L'équipe affiche rôle et statut, permet création, édition et activation/désactivation. L'admin conserve son interface et ses permissions existantes. Pas de comptes artificiels ou de modification du dump de données. Les notifications persistantes Barista restent une file commune au rôle, pas un statut de lecture individuel par employé.
- Navigation : `SessionLayout` attend la restauration du cookie, puis bloque le montage des pages hors dashboard et redirige le personnel (`/gerant` pour Gérant/Admin, `/barista`, `/serveur`). Admin conserve son écran distinct sur la route existante `/gerant`. Header professionnel sans liens publics ni lien croisé, déconnexion rétablit la navigation publique. Les endpoints protégés sont soumis à RBAC backend ; les endpoints publics nécessaires aux visiteurs restent publics. La cuisine est interdite au Serveur ; celui-ci sert/annule, le Barista accepte/prépare/marque prête, le Gérant conserve la supervision. Retour de transition Barista sans montant financier. Le serveur reçoit un signal Socket.IO et une alerte lorsqu'une nouvelle commande est prête. La station Barista consulte ses notifications. Les rooms sont établies à la connexion, les requêtes privées revérifient toujours le rôle en base ; la révocation immédiate des sockets déjà connectés après modification de rôle n'a pas été modifiée.
- CORS : port Vite 8080 strict et exception explicite 403 à la place de l'erreur générique ; liste d'origines et credentials conservés. Aucun .env réel modifié ou inclus. Préserver SMTP et JWT locaux.
- SQL : seule migration du précédent correctif, `20261208_039_reservation_expiry_index.sql` (index idempotent). Aucun changement SQL supplémentaire pour les trois fonctionnalités, vérifié sur le schéma fourni. Les statuts finaux des réservations sont archivés logiquement, jamais purgés automatiquement (statistiques, réclamations et suivi).
- Tests de cette session : 26/26 Vitest (dont 13 nouveaux) ; 11/11 vérifications directes Node backend dont PDF réel et Socket.IO loopback avec identités simulées ; TypeScript frontend strict/noUnused, compilation backend et typecheck des specs OK. Build Vite bloqué par dépendance native Linux absente dans node_modules Windows (`lightningcss.linux-x64-gnu.node`). MySQL réel/SMTP/Redis/AWS/TPE matériel et navigation navigateur réelle non exécutés ici. Suite `test/tpe-payments.e2e-spec.ts` étendue et réservée au schéma isolé ; voir TEST_REPORT.md.
- Prochaine action : vérifier `git apply --check` sur la branche locale, appliquer le patch unique, sauvegarder la base avant migration 039, lancer typecheck/tests et MySQL isolé, relancer les deux serveurs et tester en navigation séparée (Guest/Client, Gérant, Barista, Serveur). Aucun push tant que la validation locale n'est pas terminée.

## Suivi — réservation après OTP et noms Barista (08/12/2026)
- Reproduction sur le correctif précédent : le rafraîchissement du même créneau via `setRefreshKey` désactive le bouton même si le formulaire et la preuve sont valides. Les appels répétés pouvaient annuler les réponses en cours. Nouvelle logique : initialisation par créneau, rafraîchissements en arrière-plan coalescés, sélection conservée si encore disponible, erreur réseau explicite, validation transactionnelle finale inchangée. Ce défaut est reproduit en test React ; la cause exacte sur le PC de l'utilisateur reste à confirmer.
- Preuve Guest : réponse vérifiée avant message de succès, durée locale conservatrice de 15 min, garde anti-double action, expiration explicite. La preuve est consommée dans la transaction de réservation existante et restaurée en cas de rollback. Validation HTML et serveur conservée.
- Barista : noms via `users.name`, `orders.guest_name`, sinon « Client anonyme » ; numéro réel `cafe_tables.table_number`, deux requêtes pour la liste entière, projection sans contacts ni finances. Aucune relation order → reservation dans le dump : ne pas attribuer arbitrairement le nom d'un réservataire sur la même table. La référence technique reste intacte. Une commande payée mais pas encore servie conserve sa place en cuisine tant que son statut de préparation est actif ; le workflow existant passe à `payee` quand elle est effectivement servie et réglée.
- Notifications : les erreurs de réclamations ne bloquent plus le chargement des notifications ; réponses obsolètes ignorées. Même règle côté Barista pour la liste des commandes et les alertes. Calendrier du gérant affiché en Africa/Tunis. Les notifications de création sont persistées dans la même transaction que la réservation et le signal Socket.IO après le commit (code précédent conservé). Secours d'actualisation existant à 30 s.
- Aucun changement de schéma nouveau. Dans smart.sql, ENUM users.role inclut déjà barista, et guest_name/client_id existent. Seul l'index idempotent 039 du correctif précédent reste à appliquer si absent. Pour un compte Barista, utiliser l'espace Gérant → Équipe (mot de passe haché par le backend), puis vérifier son e-mail selon la politique existante. Ne pas injecter de mot de passe en SQL.
- Tests : 31 tests Vitest sur 7 fichiers, 12 contrôles directs backend, compilation backend et typecheck frontend strict réussis. MySQL 8 serveur non disponible ici : suites E2E enrichies mais non exécutées, navigateur complet avec API/MySQL/SMTP réels non testé. Aucun push ni modification de la base utilisateur.
- Prochaine étape : arrêter les deux serveurs, appliquer le patch cumulatif ou l'installateur de l'archive vérifiant les versions, vérifier l'index 039, redémarrer et tester avec nom et prénom, créneau futur, table libre, code vérifié ; Network POST /api/reservations attendu 201. En cas d'échec relever le statut HTTP et le message (sans preuve ni code privé). Vérifier le dashboard du gérant et le nom côté Barista. Exécuter ensuite la suite MySQL isolée.

## 2026-12-08 — E-mails, notifications et consommation
Correctif cumulatif sur l'archive locale smartcafe-final, sans push ni modification de la base réelle. Appliquer 039 (si absente), 040 (outbox par événement, payload chiffré) et 041 (marqueurs de service et d'occupation), avant le redémarrage. Configurer PUBLIC_APP_URL, CONSUMPTION_INTERVAL_HOURS=4, CONSUMPTION_REMINDER_MINUTES=30 et une MAIL_OUTBOX_SECRET stable et commune aux instances (fallback JWT_SECRET). Garder le SMTP existant. Le premier e-mail contient le code privé, les suivants le statut; aucune récupération d'anciens codes hachés. Le délai part d'une commande positive réellement servie durant l'occupation courante; les anciennes commandes sans marqueur ne sont pas antidatées. Le serveur garde la responsabilité du départ. Cloche commune pour les rôles connectés; côté Guest, suivi autorisé de l'état et lecture locale, pas un historique complet persistant côté serveur. Les notifications Guest de réclamation et les liens d'action exhaustifs ne sont pas couverts. Rôle admin historique conservé (suppression non confirmée). Prochaine action: installer, migrer, tester deux sessions réelles avec MySQL isolé et SMTP, puis vérifier Redis multi-instances. Ne pas lancer de déploiement AWS sans accord.

## 2026-12-08 — Navigation UX et notifications
- Cloche commune au header, navigation ciblée par rôle et ressource, marquage lu, surlignage et message si ressource indisponible.
- Suivi Guest vérifié maintenu en mémoire pendant la navigation (une réservation et une commande); aucune nouvelle persistance du code privé. Historique Guest non persistant serveur; réouvrir un suivi vérifié après rechargement si nécessaire.
- Vues Client et Gérant séparées; réclamations Guest dans une fenêtre; accès Guest aux réclamations et reçus contrôlé côté serveur par la preuve existante. Pas de nouvelle migration ni de variable .env; conserver 039–041 et la configuration existante.
- Tests: frontend 37/37 (jsdom et API simulées), backend 25/25 (contrôles directs, dépôts simulés et Socket.IO loopback), TypeScript strict frontend et compilation/typecheck backend réussis.
- Build Vite bloqué par lightningcss natif Linux absent du node_modules Windows. Navigateur complet, MySQL réel, SMTP, Redis multi-instances et AWS non testés ici. Les destinations historiques non présentes dans les listes actives affichent un message d'indisponibilité.
- Prochaine action: appliquer le ZIP via -CheckOnly, tester le build sur Windows et valider chaque rôle dans des sessions séparées; ne pas pousser avant validation.

## V29 — Sécurité des commandes, sessions Guest et reçu professionnel
- Appliquer la migration **042** après 039–041 AVANT de redémarrer le backend. Sauvegarder la base. Elle crée `table_order_access`, `order_submissions`, `guest_tracking_sessions`, `revoked_auth_sessions`. Ne pas activer TypeORM synchronize ni supprimer les données. Le script de migrations local inclut 042.
- Les e-mails de comptes existants sont bloqués pour OTP Guest, validation et consommation de preuve, même si le compte est désactivé. Utiliser le compte Client existant. Les réservations historiques restent inchangées.
- Nouveau parcours: Serveur installe le client sur une table propre -> Code de commande -> communique le code temporaire de 16 caractères au Client/Guest -> saisie dans Menu -> commande. Code renouvelable, 12 h par défaut, révoqué au départ. Aucun code dans les URLs. Une ancienne commande reste consultable par sa preuve de suivi. Pour une commande exceptionnelle, le personnel autorisé dispose de `largeOrderReason` dans l'API; pas de formulaire d'exception ajouté.
- Limites configurables dans backend/.env.example: 10 par produit, 30 articles, 15 produits, 300 DT, 2 commandes non servies par occupation, 3/min, 10/10 min par occupation et par client connecté. Le quota IP 60/min utilise Redis si prêt, sinon compteur local; les quotas d'occupation et du compte sont transactionnels MySQL indépendamment de Redis. Le quota IP local n'est pas distribué. Le Guest partage les quotas de l'occupation, pas de quota d'identité transversal entre plusieurs tables distinctes. Une alerte gérant agrégée est tentée après plusieurs refus. Limites à ajuster selon besoins du café. Aucun blocage permanent automatique.
- Cookies Guest opaques HttpOnly (8 h), données de suivi chiffrées en base, révocation et suppression des anciennes données lors de la sortie ou du changement de compte. Réservation active conservée lors de navigation/actualisation dans la durée de la session. Anciens suivis stockés côté navigateur doivent être revérifiés une fois. Les historiques ne sont pas détruits. L'autoremplissage indépendant du navigateur n'est pas contrôlé par le site. Les sockets authentifiés réévaluent la révocation périodiquement (15 s). Conserver JWT_SECRET stable sur toutes les instances, renouveler seulement de manière planifiée. TRUST_PROXY_HOPS=0 en local; ne changer qu'après vérification de la topologie AWS et restriction des accès directs.
- Pourboire: champ Input décimal uniforme, sans flèches, montants libres à deux décimales comme dans le schéma actuel. Reçu PDFKit A4 avec logo vectoriel, lignes et versements historiques. Pas de TVA ou mentions fiscales inventées, pas de remise ou monnaie non enregistrée présentée comme donnée historique. Configuration facultative RECEIPT_BUSINESS_ADDRESS, RECEIPT_BUSINESS_PHONE, RECEIPT_TAX_ID.
- Tests disponibles: 39 Vitest (API simulée) et 35 contrôles Node backend (dépôts simulés et Socket.IO loopback) réussis; compilation TypeScript frontend/backend réussie. Build Vite bloqué par lightningcss.linux-x64-gnu.node absent. MySQL/Redis réels, SMTP, navigateur complet, PowerShell, AWS non validés. Ne pas qualifier le correctif de prêt production sans intégration réelle.
- Prochaine action: appliquer ZIP avec -CheckOnly, migration 042, vérifier les tables, redémarrer, tester deux occupations successives, ancien code refusé, 10 000 articles refusés, double soumission, session Guest, OTP personnel et reçu. Pas de push ni déploiement effectué.

## V29 — Validation exceptionnelle des commandes (043)
- Plafond normal de solde non réglé de l'occupation : 80 DT, hors pourboires; les paiements partiels réduisent ce solde. Les commandes sans marqueur d'occupation non soldées sont comptées par prudence (ancienne base).
- Quantités normales 5/10/10 (article/total/distincts), 2 commandes non servies ou demandes actives par occupation, 2/min et 5/10min. Demandes publiques exceptionnelles jusqu'à 200 DT, plafonds absolus 20/40/15; une seule demande active, expiration 10 min. Exception directe Gérant motivée et tracée, plafond absolu 500 DT.
- Migration 043 obligatoire avant démarrage: order_approvals et extension du scope Guest. Une demande ne crée ni commande ni mouvement de stock avant autorisation. Validation sous verrou de table, revalidation de prix, stock, occupation et solde; décision auditée et notifications privées. Guest via cookie HttpOnly révocable; Socket.IO avec polling de secours.
- Installer le ZIP cumulatif après arrêt des serveurs et sauvegarde. Exécuter 043 (ou SQL 039–043 si anciennes migrations manquantes). Remplacer les anciennes valeurs ORDER_* dans .env, sans doublons. ORDER_MAX_TOTAL_TND est le seuil, pas de deuxième variable; ORDER_PUBLIC_HARD_LIMIT_TND=200, ORDER_STAFF_HARD_LIMIT_TND=500, ORDER_APPROVAL_EXPIRY_MINUTES=10.
- Prochaine action : valider MySQL isolé, puis scénario navigateur Guest/Gérant/Barista. Aucun push ni modification de base réelle.

## V30 ciblée — réclamations et autorisations (migration 044)
Base de travail : branche locale reconstruite smartcafe-final, jusqu'à 043. Le grand chantier V30 de l'audit n'est pas inclus en totalité. Le serveur délivre un lien de table à l'installation (copie d'un fragment temporaire existant, aucun QR ajouté). Il est échangé contre un cookie HttpOnly. Le serveur vérifie toujours le hash et l'occupation; un numéro de table ne suffit pas. Le lien est un secret partageable, à remettre uniquement aux clients présents. La rotation du lien révoque l'ancien. En LAN utiliser l'adresse joignable par le téléphone, pas localhost. HTTPS requis en production.
Demande exceptionnelle : pending -> approved sans order_id (API authorized) -> délivrance par Serveur -> code HMAC 6 chiffres -> transaction finale et order_id. 3 essais incorrects au total, 3 délivrances maximum, 5 minutes par code plafonnées par la demande de 10 minutes. Une répétition authentifiée après finalisation restitue l'état sans créer de vente. Les limites 5/10/10 et 80/200 DT restent. Le stock est vérifié avant création finale, pas réservé durant la validation. Le panier de la demande est immuable ; l'écran menu bloque la modification pendant la demande et propose Annuler.
Réclamations : route Guest /reclamations, onglet Client, filtres, motifs, messages client/gérant, REJECTED distinct. Les quotas d'écriture sont contrôlés dans MySQL par compte ou ressource Guest (3/h), les limitations IP existantes restent locales. Déduplication identique sur 10 minutes. Les notifications Guest sont toujours reconstruites depuis les échanges autorisés ; l'état de lecture persistant global n'est pas ajouté ici.
Avant redémarrage, exécuter le cumulatif 039–044 après sauvegarde. Préflight en lecture seule des colonnes critiques. Aucun changement AWS, aucun push, aucune nouvelle dépendance. Diagrammes ciblés documentation/diagrams. Le reste de l'audit V30 (SMS, AWS HA, etc.) reste à traiter/valider.

## V30 — Autorisation de table par e-mail (045)
Remplacement du lien temporaire défaillant par un parcours à deux niveaux : le Serveur installe le client puis autorise une adresse sur la table ; le Guest sélectionne cette table, reçoit un OTP Gmail et le vérifie ; le Client inscrit se connecte et active sa table sans OTP supplémentaire. Les comptes staff, y compris inactifs, sont refusés et tout compte client existant doit se connecter. L'OTP réutilise le service de réservation (10 minutes, usage unique, cinq essais, 60 s entre envois, cinq envois/h). Aucun lien n'est nécessaire. L'adresse autorisée est liée à l'occupation ; le jeton aléatoire est haché en base, placé dans un cookie HttpOnly et vérifié côté transaction commande. Un numéro de table + e-mail vérifié ne suffisent pas sans autorisation préalable du personnel. Départ et déconnexion invalident le jeton. Plusieurs adresses peuvent être autorisées sur une table. Une réautorisation de la même adresse révoque le jeton précédent ; les demandes exceptionnelles antérieures peuvent nécessiter une nouvelle demande après expiration. Le code exceptionnel Serveur après accord du Gérant reste inchangé. Les anciennes autorisations par lien ne fonctionnent plus ; installer la migration 045 avant démarrage. Aucune modification du .env requise si Gmail est déjà fonctionnel. La distinction des messages compte/staff expose l'existence du type de compte aux demandeurs, explicitement demandée ; quotas IP et par adresse conservés, pas de données personnelles supplémentaires dans la réponse. Le quota d'envoi est partagé avec les réservations.

## V30 — Demandes de présence 046
- Guest saisit nom, e-mail et table ; le Client utilise son compte. Demande de présence persistante, avec secret aléatoire haché. Le Serveur OU le Gérant accepte/refuse depuis Tables, sans saisie manuelle. Notifications de rôle persistantes et signal Socket.IO. Le panier propose tables libres et occupées propres ; pour une table occupée, le personnel vérifie impérativement que la personne appartient au groupe présent. Une table libre passe à occupée sur accord ; les réservations confirmées en cours/à moins de 30 minutes sont protégées à l'acceptation. OTP Guest demandé automatiquement par le navigateur après accord ; conserver la page ouverte, ou réessayer en cas d'échec. Client connecté active sans OTP supplémentaire. L'ancien endpoint d'autorisation manuelle est retiré.
- Migration additive 046 (table_access_requests), schéma requis au démarrage. Durée demande 10 min ; quotas SQL par table et adresse, limite IP locale ; pas de garantie de quota global atomique entre tables différentes ni de Redis spécifique. Le secret de demande reste en mémoire, une actualisation perd le suivi en attente. Départ invalide demandes et accès de la table. Les réclamations et code exceptionnel sont conservés.
- Les logs locaux de l'utilisateur prouvent ER_LOCK_WAIT_TIMEOUT lors du marquage de notifications. Une transaction Workbench ouverte est une cause probable, pas prouvée. Le code renvoie 503 DB_BUSY pour erreurs SQL 1205/1213 remontées à l'intercepteur ; un timeout réseau frontend reste générique et ce traitement ne libère pas une transaction externe. Arrêter backend, COMMIT seulement si nettoyage entièrement voulu et réussi, sinon ROLLBACK dans la connexion qui l'a ouvert. Vérifier innodb_trx, redémarrer. Aucune donnée réelle modifiée ici.

## V30 — Migration 047 : notifications, encaissements, archivage et suivi e-mail
- `notification_user_state` : état individuel par compte. Les anciens `read_at` collectifs ne permettent pas de reconstruire les lectures historiques par employé; les événements collectifs sont donc initialement non lus pour les comptes sans état individuel. Les notifications personnelles conservent leur lecture historique. Suppression = masquage, pas DELETE métier.
- `guest_notification_state` : états hachés par ressource vérifiée, appliqués aux notifications déjà générées par le suivi Guest. L'historique exhaustif des anciens événements Guest reste partiel : le système existant génère les notes depuis les statuts, reçus et réclamations; la suppression globale Guest porte sur les notes accessibles (100 maximum). Le statut de la demande exceptionnelle peut cesser d'être accessible quand son cookie est révoqué. Synchronisation de secours des états Guest toutes les 30 secondes.
- `payment_records` : `recorded_by` déjà existant, ajouté `recorded_by_name`, `cash_received`, `cash_change` (NULL pour anciennes lignes). Attribution depuis la session du personnel et snapshot du nom lors de l'encaissement. Les remboursements sont attribués à leur exécutant; ne pas confondre pourboires attribués avec distribution effective. Aucun rapprochement historique inventé. Anciennes opérations sans snapshot affichent le nom courant si disponible. Le reporting respecte les dates de la session MySQL existante; vérifier le fuseau de la base sur RDS. Historique limité aux 500 opérations récentes de la période, agrégats complets.
- `order_staff_archive` : archivage individuel par compte/rôle, sans changement de statut métier. Les commandes Barista terminées étaient déjà absentes des files de préparation; elles apparaissent dans le nouveau panneau de nettoyage. Côté Serveur, les terminées non archivées restent visibles dans la liste, les opérations en cours et les compteurs métier restent indépendants. Le Gérant conserve l'historique intégral. Restaurer efface uniquement l'état d'archivage. L'historique d'archivage est limité aux 500 dernières commandes éligibles, le nettoyage groupé traite toutes les éligibles.
- Confirmation de commande : réutilisation de `email_outbox` (`order_id`, `reservation_id` nullable, clé unique order/event). Enregistrement dans la transaction finale, envoi par worker après commit; destinataire issu de l'accès table validé pour Guest et de `user_email_verifications` pour Client. Aucune commande exceptionnelle non finalisée ni replay ne crée une nouvelle confirmation. Les emails contiennent les données de la commande et, pour Guest, nom + code privé hors URL. `PUBLIC_APP_URL` doit être configuré; aucun nouveau secret obligatoire. SMTP désactivé = événement `disabled`, non envoyé automatiquement lors d'une réactivation. En cas d'acceptation SMTP incertaine, l'outbox conserve l'approche existante de vérification manuelle plutôt qu'une promesse de livraison exactement une fois.
- Le contrôle du schéma au démarrage inclut les nouveaux champs et tables. Après sauvegarde et arrêt du backend, exécuter la migration 047 sur la base réellement configurée. Ne pas interrompre une transaction ouverte de Workbench sans savoir s'il faut COMMIT ou ROLLBACK. Aucun `apply`, `destroy`, push, ou SQL sur la base réelle.


---

## Source historique : PROJECT_STATUS.md

# PROJECT_STATUS — Suivi des remarques du professeur

Dernière mise à jour : 08/12/2026

| Fonctionnalité demandée | Implémentation actuelle | Fichiers concernés | Test effectué | Statut | Travail restant |
|---|---|---|---|---|---|
| **Unicité globale des e-mails (tous rôles)** | Normalisation `trim().toLowerCase()`, contrainte `UNIQUE`, vérification backend | `auth.service.ts`, `users.service.ts`, `security-utils.ts` | `auth.service.spec.ts` (**PASS**) | **Terminé** | Aucun |
| **Vérification e-mail (compte)** | Codes HMAC TTL 10 min, quotas, blocage avant vérif (`EMAIL_VERIFICATION_REQUIRED`) | `email-verification.service.ts`, `auth.controller.ts`, `connexion.tsx` | `email-verification.service.spec.ts` (**PASS**) | **Partiellement terminé** | Tester avec un serveur SMTP réel (`SMTP_ENABLED=true`) |
| **Vérification Guest (nom, e-mail, tél, OTP SMS, ID)** | Nom/prénom, e-mail vérifié par preuve, format tél validé | `guest-verification.service.ts`, `reservation-policy.ts`, `reservation.tsx` | Unitaire + `business.e2e-spec.ts` (**PASS**) | **Bloqué (SMS)** | Fournisseur SMS requis pour OTP SMS |
| **Anti-spam** | Rate limit mémoire + quotas DB persistants | `guest-rate-limit.ts`, `email-verification.service.ts` | Couvert par revues & unitaires | **Partiellement terminé** | WAF / CAPTCHA en prod si nécessaire |
| **Référence `SC-...` & contraintes date/table** | Référence unique, recherche `référence + code` (guest) et `/client/reservations/:ref` (client), Tunis 08h–20h, 30j, `FOR UPDATE`, expiration auto | `reservations.service.ts`, `reservation-policy.ts`, `client.controller.ts` | `reservations.service.spec.ts`, `concurrency-and-roles.e2e-spec.ts`, `business.e2e-spec.ts` (**PASS**) | **Terminé** | Aucun |
| **Notifications persistantes (Client, Barista, Gérant)** | Table `notifications` + `recipient_role` (`20261208_037`), endpoints `/notifications`, `/barista/notifications`, `/client/notifications` | `notifications.service.ts`, `notifications.controller.ts`, `orders.service.ts`, `barista.tsx` | `notifications.service.spec.ts` (**PASS**) | **Terminé** | Aucun |
| **Temps réel Socket.IO & Redis Adapter** | Rooms `user:` / `role:`, auth JWT cookie, reconnexion auto, `receipt.created` & `notification.created` | `socket.service.ts`, `socket-events.ts`, `use-live-updates.ts` | `http-socket.e2e-spec.ts` (4 clients, **PASS**) | **Terminé** | Tester Redis Adapter avec 2 instances + Redis live |
| **Cycle commandes & Barista** | `en_attente → acceptee → en_preparation → prete → servie → payee` + `annulee`, transitions strictes | `orders.service.ts`, `orders.controller.ts`, `barista.tsx` | `orders.service.spec.ts`, `business.e2e-spec.ts` (**PASS**) | **Terminé** | Aucun |
| **Paiements CASH / CARD_TPE, pourboires, reçus PDF** | Espèces (`CASH`) & terminal physique (`CARD_TPE`) confirmés par le serveur, référence TPE, pourboires, PDFKit (Konnect supprimé, historique conservé) | `tpe-payments.controller.ts`, `tpe-payment.entity.ts`, `orders.service.ts`, `receipt-pdf.ts`, `client.tsx`, `serveur.tsx` | `tpe-payments.e2e-spec.ts`, `orders.service.spec.ts`, `business.e2e-spec.ts`, `api-client.test.ts` (**PASS**) | **Terminé** | Aucun (validation manuelle sans matériel TPE connecté) |
| **Bug après paiement / Reset table** | `checkoutTable()` transactionnel refusant si commande active/impayée, `clearCart()` à la commande | `tables.service.ts`, `orders.service.ts`, `menu.tsx`, `serveur.tsx` | `tables.service.spec.ts`, `business.e2e-spec.ts` (**PASS**) ; parcours visuel Edge/CDP client + serveur (**PASS**) | **Terminé** | Aucun |
| **Rentabilité par table** | CA, coût des ventes (`cost_price`), bénéfice brut, pourboires séparés, panier moyen, occupation | `table-performance.ts`, `TablePerformance.tsx` | `business.e2e-spec.ts` (**PASS**) | **Terminé** | Aucun |
| **Réclamations & Fidélité** | `OPEN..CLOSED` (client/guest/gérant), points attribués au paiement et annulés au remboursement | `complaints.controller.ts`, `loyalty.service.ts`, `CustomerMessages.tsx` | `business.e2e-spec.ts` (**PASS**) | **Terminé** | Aucun |
| **Cache Redis / ElastiCache** | `CatalogCache` Cache-Aside + invalidation + fallback MySQL ; import Redis paresseux et destruction garantie au shutdown ; Terraform `elasticache.tf` (`enable_elasticache = false`) | `catalog-cache.ts`, `socket.service.ts`, `elasticache.tf`, `app.tf` | `catalog-cache.spec.ts` (**PASS**) + E2E `--detectOpenHandles` sans handle (**PASS**) | **Partiellement terminé** | Tester avec serveur Redis live (absent localement) |
| **AWS, 2e ALB, SSM & Terraform** | 6 subnets / 2 AZ conservés, étude du 2e ALB (`AWS_DECISIONS.md` : monolithe V25 → ALB unique justifié), SSM Agent + `LabInstanceProfile`, ElastiCache optionnel | `network.tf`, `app.tf`, `ssm.tf`, `elasticache.tf`, `AWS_DECISIONS.md` | Revue HCL statique : aucun élément mort/dupliqué ; health checks `/` et `/api` cohérents (**BLOCKED** CLI) | **Bloqué (CLI/AWS)** | Exécuter `terraform fmt/validate/plan` et test SSM sur poste avec Terraform + AWS Lab |
| **Nettoyage & qualité du code** | Code mort frontend retiré (3 fichiers, 3 images, tableaux mockés, champs de store, 10 méthodes API) ; optimisations `OrdersService` ; fuite Jest Redis corrigée ; placeholders images produits sans photo | `frontendcafe/src/**`, `orders.service.ts`, `socket.service.ts`, `catalog-cache.ts` | Lint + build + 36 tests unitaires + 8 E2E + 2 frontend (**PASS**) ; tsc strict 0 erreur et Edge/CDP 0 erreur console (**PASS**) | **Terminé** | Aucun |
| **Installation, packaging et validation navigateur** | `npm ci`/`bun --frozen-lockfile` reproductibles ; ZIP Linux 239 entrées (lockfiles, 40 migrations, images, sans secrets) ; Edge headless/CDP sans Playwright | `backend/package-lock.json`, `frontendcafe/bun.lock`, `scripts/02-package-app.ps1`, `src/services/api.ts` | `npm ci --dry-run` et `bun install --frozen-lockfile` (**PASS**) ; packaging exit 0 ; 5 pages + 4 rôles navigateur (**PASS**) | **Terminé** | Aucun |
| **Base E2E dédiée** | Les E2E lisent `DB_DATABASE` (`smartcafe_db`) ; création d'une base isolée impossible avec `smartcafe_user` | `backend/.env`, `test/jest-e2e.json` | `CREATE DATABASE smartcafe_e2e` → `ER_DBACCESS_DENIED_ERROR` | **Bloqué (droits MySQL)** | Créer `smartcafe_e2e` avec un compte admin et relancer Jest avec `DB_DATABASE` dédié |
| **Redis live / Terraform CLI / AWS Academy** | Aucun binaire Redis, aucun Terraform, credentials AWS expirés | `docker-compose.yml`, `terraform-l5/`, AWS CLI | WSL/Docker/redis absents ; `where.exe terraform` vide ; `aws sts get-caller-identity` → `ExpiredToken` | **Bloqué (externe)** | `docker compose up -d redis` ; installer Terraform ; renouveler la session AWS Academy |
| **Diagrammes UML & Draw.io** | 10 diagrammes PlantUML/Mermaid + `smartcafe-aws-architecture.drawio` | `docs/evolution-20261204/uml/*`, `smartcafe-aws-architecture.drawio` | Vérifiés contre le code | **Terminé** | Aucun |
# Revue V29 du 8 décembre 2026

| Livrable | Exigence identifiée | Implémentation et preuve disponible | Statut | Action restante |
|---|---|---|---|---|
| L3 | Réseau et EC2 de démonstration | Sources historiques dans `SmartCafe_L3_Terraform/` et rapport L3–L5 | NOT TESTED | Rattacher les preuves du lab concerné |
| L4 | Critères individuels à confirmer | Le rapport de projet mentionne sept livrables. Aucune grille L4 identifiée dans les documents consultés | BLOCKED | Obtenir la consigne L4 |
| L5 | Reconstitution locale du schéma et migrations | MySQL 8 jetable, reprise de la migration 036, double application et 8 tests E2E | PASS | Présenter la commande du README |
| L5 | Reconstruction AWS trois tiers et restauration RDS | Terraform validé localement, archive et scripts présents | BLOCKED | Tester plan, restauration et session SSM dans le lab autorisé |
| L5 | Disponibilité pendant la perte de l’EC2 applicative | Une seule cible définie dans `terraform-l5/app.tf` | FAIL | Préparer le bootstrap unique puis tester deux cibles dans deux AZ |
| L6 | Critères individuels à confirmer | Les documents consultés décrivent la supervision et la résilience sans grille L6 distincte | BLOCKED | Obtenir la consigne L6 |
| L7 | Critères individuels à confirmer | La reconstruction en une commande est un objectif global du rapport, sans affectation L7 établie | BLOCKED | Obtenir la consigne L7 |


---

## Source historique : TEST_REPORT.md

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
