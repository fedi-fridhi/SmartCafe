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
- Ne jamais lancer plusieurs suites E2E en parallèle (`--runInBand` obligatoire).
- Ne pas utiliser `--forceExit` : corriger les fuites (fermer TypeORM, Socket.IO, Redis, transactions, serveurs HTTP) dans `try/finally` et `app.close()`.
- Les tests E2E nécessitent MySQL ; Redis/SMTP/SMS/TPE matériel peuvent être indisponibles (fallback/stub documenté).

## Architecture à préserver
- `GET /api` (`AppController`) sert de health check au cloud-init AWS et au test `app.e2e-spec.ts` : ne pas le supprimer.
- Le catalogue vient exclusivement de l'API NestJS ; `frontendcafe/src/data/mock.ts` ne contient que types et libellés partagés.
- Les migrations SQL historiques, les dossiers universitaires (`historique-L3/`, `rapport-latex/`, `SmartCafe_L3_Terraform/`, `docs/`) et les sauvegardes ne doivent pas être supprimés.
- `use-live-updates.ts` crée un Socket.IO (utilisateur connecté) ou un SSE (visiteur) par page, avec polling de secours 30 s : comportement volontaire, à ne pas casser.

## Documentation à maintenir
Après toute tâche significative, mettre à jour : `HANDOVER.md`, `CLEANUP_REPORT.md`, `TEST_REPORT.md`, `PROJECT_STATUS.md`.
Ne jamais déclarer un test exécuté s'il ne l'a pas été ; documenter les blocages réels (Docker/Redis live, Terraform CLI, AWS Academy, Chrome debugging, SMTP/SMS/TPE matériel).
