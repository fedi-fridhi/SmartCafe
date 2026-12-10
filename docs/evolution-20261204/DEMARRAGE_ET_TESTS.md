# Démarrage, validation et démonstration V29

## Avant de démarrer
Extraire dans un dossier séparé. Conserver V25, son state et la sauvegarde SQL hors Git. Ne jamais copier le state d'un autre compte AWS. Travailler sur une base MySQL de test sauvegardée, distincte de la base du café. L'archive ne contient pas de dump privé. Les anciens guides sont conservés pour historique.

### Backend (PowerShell, à partir de SmartCafe_V29)
```powershell
cd backend
npm install --package-lock-only --ignore-scripts
npm ci
npm run build
npm test -- --runInBand
npm run test:e2e -- --runInBand
```
Le SDK S3 était absent du lockfile d'origine. La commande npm doit fonctionner avant tout emballage. Le script d'emballage vérifie cette présence. Les tests E2E historiques peuvent nécessiter des services locaux; vérifier leur configuration et ne pas pointer sur la production.
Configurer `.env` d'après le README existant (DB de test, JWT, etc.) et `backend/.env.verification.example`. Initialiser une base neuve avec le schéma existant, ou sauvegarder la base de test avant migration. Depuis backend :
```powershell
node scripts/migrate-verification.mjs
npm run start:dev
```
La migration refuse les collisions d'e-mails et l'absence d'index UNIQUE plutôt que supprimer des comptes. Elle est additive (deux tables de vérification), normalise les e-mails et n'attribue pas de vérification artificielle. Une sauvegarde reste indispensable.
Configurer un vrai SMTP et HTTPS, tester l'envoi puis activer `EMAIL_VERIFICATION_REQUIRED=true` et redémarrer. Tant que cette option est désactivée, la vérification n'est pas imposée. Ne pas utiliser le déploiement HTTP du labo pour des données personnelles réelles. Les réglages métier proposés sont 08:00–20:00 (Tunis), 30 jours, durée 90 minutes; à valider.

### Frontend (second terminal, depuis le dossier racine)
```powershell
cd frontendcafe
bun install --frozen-lockfile
bun run build
bun run test
bun run dev
```
Utiliser la configuration API réelle décrite dans le README historique, vérifier le backend local, ne pas utiliser de mocks pour la démo.

## Nouveaux endpoints (préfixe /api)
| Méthode | Route | Contrôle / données |
|---|---|---|
| POST | /auth/email/request | email, password; identifiants valides |
| POST | /auth/email/verify | email, password, code |
| GET | /reservations/config | flag de vérification |
| POST | /reservations/guest/email/request | email, quotas |
| POST | /reservations/guest/email/verify | email, code; preuve temporaire |
| POST | /reservations/guest/reference | reference, code privé |
| POST | /reservations/guest/cancel | reference, code privé; date future |
| GET | /notifications/unread-count | gérant, inbox partagée existante |
| PATCH | /notifications/read-all | gérant |
| GET | /barista/notifications | barista, commandes reçues / annulées |
| GET | /barista/notifications/unread-count | barista |
| PATCH | /barista/notifications/read-all | barista |
| PATCH | /barista/notifications/:id/read | barista |
| GET | /client/notifications/unread-count | client authentifié |
| PATCH | /client/notifications/read-all | client authentifié, destinataire courant |
| GET | /client/reservations/:reference | client authentifié, consultation par référence |

## Terraform : validation uniquement
Dans `terraform-l5` sur une copie de test : vérifier le compte AWS et les buckets externes appartenant au compte. Préparer les variables selon `terraform.tfvars.example` et le guide L5. Garder les secrets hors Git. Avec le lockfile corrigé :
```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\02-package-app.ps1
terraform fmt -recursive
terraform init
terraform validate
terraform plan "-out=smartcafe-v29.tfplan"
terraform show "smartcafe-v29.tfplan"
```
**Ne pas appliquer** : l'empreinte d'archive dans user-data peut entraîner un remplacement d'EC2; tout remplacement de RDS doit être analysé. En particulier, une copie sans state prévoit un nouveau déploiement, pas une mise à jour. La migration du state doit être décidée dans le bon compte et avec sauvegarde. Les buckets externes restent une exception documentée à la reconstruction intégrale.

## Résultats réels des tests
- Dernière validation locale : backend `npm test` réussi (8 suites, 25 tests), `npm run build` réussi et `npm run lint` terminé avec un avertissement préexistant d'import inutilisé dans `products.service.ts`.
- Frontend : `bun run test` réussi (1 fichier, 1 test) et `bun run build` réussi.
- Le test `src/live/socket-events.spec.ts` couvre l'émission d'événements pour les paiements carte terminés/échoués et l'absence d'événement sur un paiement encore en attente.
- `terraform fmt -check -recursive` n'a pas pu être exécuté : Terraform n'est pas installé ou accessible dans cet environnement. Par conséquent, `terraform init`, `validate` et `plan` ne sont pas déclarés comme exécutés.
- Aucun paiement réel/sandbox, test MySQL, SMTP, test AWS/SSM ou plan Terraform n'a été exécuté. Les comptes fournisseur et les secrets de déploiement ne sont pas configurés ici.
- Les fichiers `tests-unitaires.txt`, `verification-syntaxe.txt` et `test-statique-*.txt` conservent les résultats historiques des contrôles précédents; ils ne remplacent pas les validations ci-dessus.

## 23 scénarios demandés : suivi
| N° | Scénario | État |
|---|---|---|
| 1 | Email utilisé par admin | Normalisation/UNIQUE test unitaire partiel; rôle admin distinct et DB à tester |
| 2 | Compte non vérifié | Code et tests Jest écrits, activation SMTP/HTTPS et E2E à faire |
| 3 | Réservation guest | Code adapté, E2E à faire |
| 4 | Réservation passée | Test autonome réussi; E2E à faire |
| 5 | Double réservation | Verrou existant conservé; concurrence DB à tester |
| 6 | Recherche par référence | Code et autorisations à tester |
| 7 | Acceptation et notification | Fonction existante, E2E à faire |
| 8 | Commande barista en temps réel | SSE existant, Socket.IO à faire |
| 9 | Notification prête | Mécanismes existants à vérifier, E2E à faire |
| 10 | Cash | Existant, test à faire |
| 11 | Carte sandbox | À faire |
| 12 | Pourboire | À faire |
| 13 | Reçu | Impression existante, PDF dédié à faire |
| 14 | Double paiement | Idempotence existante, test DB à faire |
| 15 | Reset après paiement | Verrou checkout et impayés corrigés; session complète à faire |
| 16 | Rentabilité table | À faire |
| 17 | Réclamation | À faire |
| 18 | Réponse gérant | À faire |
| 19 | Invalidation cache | À faire |
| 20 | Reconnexion Socket.IO | À faire |
| 21 | Rôles | Rôles existants conservés, séparation admin/barista à faire |
| 22 | Session Manager | Bloqué : permissions et accès AWS réels non testés |
| 23 | Terraform validate et plan | Bloqué : Terraform et AWS absents ici |

## Démonstration progressive (après tests réels)
1. Prouver refus d'un doublon email et vérification réelle d'un compte de test. 2. Réserver en invité après preuve email et téléphone renseigné; montrer refus du passé et du chevauchement. 3. Rechercher par référence + code, jamais par référence seule. 4. Montrer que le départ d'une table impayée est refusé. 5. Montrer le compteur de notifications via API authentifiée. 6. Présenter le plan Terraform sans appliquer. Les autres scénarios restent à compléter, pas à simuler comme s'ils étaient réalisés.
