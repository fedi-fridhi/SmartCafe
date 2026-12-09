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

## Version 049 — corrections ciblées

Disponibilité publique Socket.IO sans données privées, encaissement explicite principal/pourboire/espèces, scroll indépendant et arômes configurables pour les cafés. Migration additive 049, aucune suppression métier. Voir `terraform-l5/GUIDE_HEBERGEMENT_049.md` et `terraform-l5/SECURITY_GROUP_TRANSITION.md` pour les prérequis AWS et la transition des règles existantes. La validation réelle MySQL, navigateur, Gmail et AWS reste à faire.
