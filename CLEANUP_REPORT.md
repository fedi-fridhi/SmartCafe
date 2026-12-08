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


