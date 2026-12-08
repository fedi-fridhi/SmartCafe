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

---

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
