# SmartCafé — audit et suivi (08/12/2026)

Le projet n’a **pas** été recréé. La base réelle est NestJS 12 + TypeORM + **MySQL/RDS** (pas PostgreSQL), frontend React 19 / TanStack Start, Terraform L5 (ALB public + NAT Instance + une EC2 app).

## Stack réellement utilisée
| Couche | Versions / choix |
|---|---|
| Frontend | React 19.2, TypeScript 5.8, TanStack Router/Start, Vite 8, Socket.IO client 4.8 |
| Backend | NestJS ^12, TypeORM (mysql2), JWT cookie HttpOnly, Socket.IO 4.8, Redis 6 (optionnel), PDFKit, Nodemailer |
| Base | Amazon RDS **MySQL** (port 3306). Ne pas migrer vers PostgreSQL sans procédure de conversion. |
| Cache | Cache-aside catalogue via `REDIS_URL` ; fallback MySQL si Redis indisponible |
| Temps réel | Socket.IO authentifié (`/api/socket.io`) + SSE de secours pour les visiteurs |
| Cloud | VPC 6 subnets, ALB HTTP:80, NAT Instance, EC2 privée, RDS privée, S3 externe, SSM Agent dans user-data |

## Suivi des remarques du professeur

| Remarque | Statut | Commentaire |
|---|---|---|
| Unicité e-mail tous rôles | Terminé | UNIQUE + normalisation + contrôle backend. Message public générique. |
| Vérification e-mail | Terminé (code) | Codes HMAC, TTL 10 min, quotas, cookie seulement après vérif si `EMAIL_VERIFICATION_REQUIRED=true`. SMTP réel à activer. |
| Guest nom/e-mail/téléphone | Terminé (code) | Téléphone formaté ; **pas d’OTP SMS** (aucun fournisseur). Pas de scan de pièce d’identité stocké. |
| Anti-spam | Partiellement terminé | Rate limit mémoire, quotas e-mail persistants. CAPTCHA/WAF non déployés. |
| Référence réservation SC-… | Terminé | Lookup = référence **et** code privé. |
| Contraintes date/table | Terminé (code) | Tunis 08:00–20:00, 30 jours, FOR UPDATE. Job d’expiration auto absent. |
| Notifications persistantes + Socket.IO | Terminé (code) | Rooms `user:` / `role:`. Redis adapter si `REDIS_URL`. |
| Cycle commandes + barista | Terminé | `en_attente → acceptee → en_preparation → prete → servie → payee` + `annulee`. |
| Paiement CASH/CARD + tips | Terminé (code) | Espèces/carte sur place ; Konnect supprimé (mention historique conservée). Pas de PAN/CVV stocké. Le callback et la vérification d'un paiement carte confirmé/échoué publient maintenant l'événement temps réel correspondant. |
| Reçus PDF | Terminé | `GET /orders/:id/receipts/:paymentId/pdf` |
| Reset table après paiement | Terminé | La table n’est pas libérée tant qu’une commande active/impayée existe. Départ transactionnel + session d’occupation. Panier vidé à la commande. |
| Rentabilité par table | Terminé (code) | CA, pourboires, panier, occupation, coût/bénéfice si `cost_price` renseigné. |
| Réclamations | Terminé | OPEN/IN_PROGRESS/RESOLVED/CLOSED, guest via référence+code. |
| Redis / RDS | Terminé (code) | Catalogue cache-aside. **Pas d’ElastiCache déployé** (coût). `docker compose` Redis local. |
| 2e Load Balancer | Terminé (étude) | **Non justifié** : Nginx sur la même EC2 sépare déjà front/API. NAT ≠ ALB. |
| SSM Session Manager | Partiellement terminé | Agent + profil existant dans Terraform. SSH encore ouvert tant que `enable_ssh_recovery=true`. Connexion réelle **non testée** ici. |
| Terraform apply | Bloqué | `fmt/validate/plan` autorisés ; **pas d’apply** sans validation. |
| SMS OTP / identité | Bloqué | Pas de budget fournisseur SMS ; pas de stockage de documents. |

## Commandes
```powershell
docker compose up -d
cd backend
# REDIS_URL=redis://127.0.0.1:6379 dans .env si besoin
node scripts/migrate-verification.mjs
npm test -- --runInBand
npm run start:dev
cd ..\frontendcafe
bun run test
bun run dev
cd ..\terraform-l5
terraform fmt -recursive
terraform init
terraform validate
terraform plan
```

Ne pas exécuter `terraform apply` sans revue du plan (user-data peut remplacer l’EC2).
