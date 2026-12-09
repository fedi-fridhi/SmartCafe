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
