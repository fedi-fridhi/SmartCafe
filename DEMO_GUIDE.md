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

## Version 049 — corrections ciblées

Disponibilité publique Socket.IO sans données privées, encaissement explicite principal/pourboire/espèces, scroll indépendant et arômes configurables pour les cafés. Migration additive 049, aucune suppression métier. Voir `terraform-l5/GUIDE_HEBERGEMENT_049.md` et `terraform-l5/SECURITY_GROUP_TRANSITION.md` pour les prérequis AWS et la transition des règles existantes. La validation réelle MySQL, navigateur, Gmail et AWS reste à faire.
