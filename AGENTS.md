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

# AGENTS.md — SmartCafé

## Projet
Application de gestion de café (projet universitaire L5) :
- **Frontend** : React 19 + TypeScript + TanStack Start/Router + Vite + Tailwind (`frontendcafe/`).
- **Backend** : NestJS 12 + TypeORM + MySQL (`backend/`), Socket.IO, PDFKit, Nodemailer.
- **Cache** : Redis en cache-aside pour le catalogue, avec **fallback MySQL** si Redis est absent/indisponible.
- **Infra** : Terraform AWS (`terraform-l5/`) — VPC 6 subnets / 2 AZ, NAT Instance, ALB public, EC2 privée, RDS MySQL privée, S3 externe, ElastiCache optionnel, SSM.

## Règles de sécurité
- Ne jamais publier ni committer de secret (`.env`, `terraform.tfvars`, state, dump SQL privé).
- Ne pas réintroduire Konnect ni un paiement bancaire réel. Le TPE est une **confirmation manuelle serveur** (`PENDING` → `COMPLETED`/`FAILED`/`CANCELLED`), sans PAN/CVV.
- Ne pas désactiver les contrôles de sécurité existants (JWT cookie HttpOnly, guards, rate limits, transactions/verrous).
- Ne jamais exécuter `terraform apply` ou `terraform destroy` sans autorisation explicite.

## Commandes de validation
Backend (depuis `backend/`) :
```powershell
npm run lint
npm run build
node --experimental-vm-modules node_modules/jest/bin/jest.js --runInBand
node --experimental-vm-modules node_modules/jest/bin/jest.js --config ./test/jest-e2e.json --runInBand --detectOpenHandles --verbose --testTimeout=30000
```
Sur ce poste (npm 11 / Windows), `npm test -- --runInBand` peut avaler le flag ; utiliser l'appel direct à Jest ci-dessus pour garantir le mode série.
Frontend (depuis `frontendcafe/`) :
```powershell
npm run build
npm test
```

## Règles de test
- Utiliser une base **MySQL locale de test dédiée** ; ne jamais pointer sur la production.
- Depuis `backend/`, `node scripts/test-isolated-mysql.mjs` démarre un MySQL temporaire sur loopback, restaure le schéma et exécute Jest en série. Renseigner `MYSQLD` si nécessaire. Le garde Jest exige un hôte local explicite et une base nommée `smartcafe_e2e` ou préfixée `smartcafe_e2e_`.
- Ne jamais lancer plusieurs suites E2E en parallèle (`--runInBand` obligatoire).
- Ne pas utiliser `--forceExit` : corriger les fuites (fermer TypeORM, Socket.IO, Redis, transactions, serveurs HTTP) dans `try/finally` et `app.close()`.
- Les tests E2E nécessitent MySQL ; Redis/SMTP/SMS/TPE matériel peuvent être indisponibles (fallback/stub documenté).
- Validation navigateur : Playwright et Chrome sont absents ; **Edge headless + CDP** fonctionne (`msedge.exe --headless=new --remote-debugging-port=9222`). Ne pas installer de dépendance pour cela.

## Environnement local (poste actuel)
- Port `8080` occupé par Oracle `TNSLSNR` : lancer Vite sur `5173` (`bun run dev -- --port 5173 --strictPort`) et ajouter `http://localhost:5173` à `CORS_ORIGIN` dans `backend/.env`.
- Redis : `docker compose up -d redis` (Docker Desktop requis), puis `REDIS_URL=redis://127.0.0.1:6379`.
- Terraform absent du PATH ; AWS Academy expiré (`ExpiredToken`). Ne pas installer ni régénérer de credentials sans autorisation.
- Git : dépôt local branche `smartcafe-final`, tag `pre-aws-validation-20261208`. **Aucun push distant sans autorisation.**

## Packaging
```powershell
cd terraform-l5
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\02-package-app.ps1
```
L'archive `app_artifacts/smartcafe-app.zip` doit contenir les lockfiles, les 40 migrations (dont `20261208_038_tpe_payments.sql`) et les images, et exclure `.env`, `node_modules`, `.output`, `.wrangler`.

## Architecture à préserver
- `GET /api` (`AppController`) sert de health check au cloud-init AWS et au test `app.e2e-spec.ts` : ne pas le supprimer.
- Le catalogue vient exclusivement de l'API NestJS ; `frontendcafe/src/data/mock.ts` ne contient que types et libellés partagés.
- Les migrations SQL historiques, les dossiers universitaires (`historique-L3/`, `rapport-latex/`, `SmartCafe_L3_Terraform/`, `docs/`) et les sauvegardes ne doivent pas être supprimés.
- `use-live-updates.ts` crée un Socket.IO (utilisateur connecté) ou un SSE (visiteur) par page, avec polling de secours 30 s : comportement volontaire, à ne pas casser.

## Documentation à maintenir
Après toute tâche significative, mettre à jour : `HANDOVER.md`, `CLEANUP_REPORT.md`, `TEST_REPORT.md`, `PROJECT_STATUS.md`.
Ne jamais déclarer un test exécuté s'il ne l'a pas été ; documenter les blocages réels (Docker/Redis live, Terraform CLI, AWS Academy, Chrome debugging, SMTP/SMS/TPE matériel).

## Version 049 — corrections ciblées

Disponibilité publique Socket.IO sans données privées, encaissement explicite principal/pourboire/espèces, scroll indépendant et arômes configurables pour les cafés. Migration additive 049, aucune suppression métier. Voir `terraform-l5/GUIDE_HEBERGEMENT_049.md` et `terraform-l5/SECURITY_GROUP_TRANSITION.md` pour les prérequis AWS et la transition des règles existantes. La validation réelle MySQL, navigateur, Gmail et AWS reste à faire.
