# Tests V30 / 048

Voir `TEST_REPORT.md` à la racine pour les commandes exactes. Résultats : TypeScript backend/frontend OK, 79 contrôles Node ciblés (incluant loopback WebSocket), 48 Vitest, syntaxe Bash et scripts Node OK. Tests de dépôts et SQL simulés, pas de validation de transactions MySQL. Jest standard bloqué (unrs-resolver natif Linux absent, Jest signale ts-jest), Vite bloqué (lightningcss Linux absent). npm ping EAI_AGAIN ; dépendances non réinstallées. Harnais MySQL isolé lancé : spawnSync mysqld ENOENT avant toute connexion. Redis, Gmail, SMS, navigateur E2E et AWS non exécutés.


---

## Annexe historique — état constaté à la migration 043 (ne pas confondre avec 048)

# Rapport des tests de l’audit — nouvelle exécution

| Commande (dans copie locale) | Résultat observé | Portée |
|---|---|---|
| backend: node node_modules/typescript/bin/tsc --noEmit --incremental false | exit 0 | TypeScript |
| backend: node node_modules/typescript/bin/tsc -p tsconfig.build.json --incremental false | exit 0 | Émission JS backend; pas `npm run build` |
| backend: node --test scripts/test-payment-staff.mjs scripts/test-reservation-live-consumption.mjs scripts/test-notification-ux.mjs scripts/test-order-security.mjs scripts/test-order-approvals.mjs | 44/44, exit 0 | Dépôts/transactions simulés, calculs, vrai PDF et Socket.IO local |
| frontendcafe: node node_modules/typescript/bin/tsc --noEmit --incremental false | exit 0 | TypeScript |
| frontendcafe: node node_modules/vitest/vitest.mjs run | 41/41, 8 fichiers, exit 0 | jsdom, API simulées |
| backend: node --experimental-vm-modules node_modules/jest/bin/jest.js --runInBand --detectOpenHandles | exit 1, Module ts-jest in the transform option was not found | BLOCKED par environnement; aucun test de cette suite certifié |
| frontendcafe: node node_modules/vite/bin/vite.js build | exit 1, Cannot find module ../lightningcss.linux-x64-gnu.node | BLOCKED dépendance native manquante |
| git apply --reverse --check patch 043 | exit 0 | Cohérence copie/patch; pas preuve de branche distante |

## Non exécutés
MySQL8 réel (mysqld absent), migrations SQL réelles, tests E2E Jest avec DB, navigateur connecté à MySQL, SMTP Gmail, Redis réel, AWS RDS/SSM, Terraform plan/validate, test de charge, révocation socket dynamique. Chromium est disponible mais sans backend+DB opérationnels ne permet pas une preuve end-to-end. Aucune mutation de la DB réelle. Pas de test destructif sur smartcafe_db. Aucun test n’a été déclaré réussi à partir des anciens rapports seuls.

## Exécuter chez toi après accord sur la phase de validation
Depuis backend/ après installation reproductible des dépendances (`npm ci` sur copie de travail), vérifier `mysqld --version` ou renseigner MYSQLD vers l'exécutable MySQL8 existant. Le script test-isolated-mysql.mjs crée une instance éphémère loopback et un datadir temporaire; lire son contenu et vérifier le chemin binaire avant exécution. Les tests E2E ne doivent jamais viser smartcafe_db.
```powershell
cd backend
npm ci
npm run build
node --experimental-vm-modules node_modules/jest/bin/jest.js --runInBand --detectOpenHandles
node --test scripts/test-payment-staff.mjs scripts/test-reservation-live-consumption.mjs scripts/test-notification-ux.mjs scripts/test-order-security.mjs scripts/test-order-approvals.mjs
node scripts/test-isolated-mysql.mjs
```
Puis frontend sur une copie:
```powershell
cd ..\frontendcafe
bun install --frozen-lockfile
bun run test
bun run build
```
Sur une DB de test, tester deux onglets Guest/Gérant, Barista et Serveur; OTP avec service mail de test autorisé; création, paiement partiel/total, départ, nettoyage, second client, demande >80 DT et refus >200, vérification des notifications privées et logs sans secret. Pour chaque test, conserver HTTP status, états SQL avant/après et capture sans données personnelles. Les 24 scénarios valides et invalides sont détaillés dans REQUIREMENTS_CHECKLIST.md. Le dump privé ne doit jamais être mis dans Git.

## Contrôle lecture seule sur MySQL Workbench (optionnel)
```sql
USE smartcafe_db;
SELECT DATABASE();
SHOW COLUMNS FROM orders WHERE Field IN ('served_at','occupancy_started_at');
SHOW INDEX FROM reservations WHERE Key_name='ix_reservations_status_start';
SHOW COLUMNS FROM email_outbox WHERE Field IN ('event_type','encrypted_payload','next_attempt_at');
SHOW COLUMNS FROM guest_tracking_sessions LIKE 'scope_kind';
SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('table_order_access','order_submissions','guest_tracking_sessions','revoked_auth_sessions','order_approvals');
SHOW INDEX FROM users WHERE Key_name='uq_users_email';
```
Ces commandes ne modifient rien. Si éléments absents, noter l'écart et préparer migration après sauvegarde et accord. Ne pas exécuter d'ALTER/DROP pendant audit.

## 049 — résultats de cette intervention
- Backend : compilation TypeScript avec émission dist réussie. 79 contrôles ciblés existants réussis, 4 nouveaux tests Node réussis (arômes, limites, monnaie et connexion WebSocket publique réelle locale avec DB simulée).
- Le lancement global des scripts a rencontré 1 échec d'environnement : `test-edge-roles.mjs` nécessite le harnais isolé et MySQL; ne pas le lancer directement. Aucun test MySQL réel exécuté.
- Frontend : TypeScript sans erreur; 5 scénarios du calcul `reviewPayment` exécutés avec Node sur le module TypeScript compilé. Nouveau fichier Vitest inclus mais suite complète bloquée par lightningcss natif manquant sur Linux (dépendances Windows extraites). `vite build` également bloqué. Tests graphiques/mobile/Playwright non exécutés.
- Terraform, Bun, MySQL, Redis, PowerShell absents dans le conteneur; aucun plan, apply, destroy, import AWS ou test Gmail. Aucun coût validé.
- Limites : expiration automatique des demandes TPE non ajoutée; vérification du terminal reste manuelle. Les coûts historiques des nouvelles variantes aromatisées ne sont pas fabriqués : marge incomplète si coût inconnu. Pas de gestion de stock dédiée des arômes. Le passage aux règles SG standalone demande une transition contrôlée de l'état et des règles orphelines. HTTPS public exige certificat ACM, domaine et SSM autorisé.
