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
