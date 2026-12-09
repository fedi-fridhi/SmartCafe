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

# PROJECT_STATUS — Suivi des remarques du professeur

Dernière mise à jour : 08/12/2026

| Fonctionnalité demandée | Implémentation actuelle | Fichiers concernés | Test effectué | Statut | Travail restant |
|---|---|---|---|---|---|
| **Unicité globale des e-mails (tous rôles)** | Normalisation `trim().toLowerCase()`, contrainte `UNIQUE`, vérification backend | `auth.service.ts`, `users.service.ts`, `security-utils.ts` | `auth.service.spec.ts` (**PASS**) | **Terminé** | Aucun |
| **Vérification e-mail (compte)** | Codes HMAC TTL 10 min, quotas, blocage avant vérif (`EMAIL_VERIFICATION_REQUIRED`) | `email-verification.service.ts`, `auth.controller.ts`, `connexion.tsx` | `email-verification.service.spec.ts` (**PASS**) | **Partiellement terminé** | Tester avec un serveur SMTP réel (`SMTP_ENABLED=true`) |
| **Vérification Guest (nom, e-mail, tél, OTP SMS, ID)** | Nom/prénom, e-mail vérifié par preuve, format tél validé | `guest-verification.service.ts`, `reservation-policy.ts`, `reservation.tsx` | Unitaire + `business.e2e-spec.ts` (**PASS**) | **Bloqué (SMS)** | Fournisseur SMS requis pour OTP SMS |
| **Anti-spam** | Rate limit mémoire + quotas DB persistants | `guest-rate-limit.ts`, `email-verification.service.ts` | Couvert par revues & unitaires | **Partiellement terminé** | WAF / CAPTCHA en prod si nécessaire |
| **Référence `SC-...` & contraintes date/table** | Référence unique, recherche `référence + code` (guest) et `/client/reservations/:ref` (client), Tunis 08h–20h, 30j, `FOR UPDATE`, expiration auto | `reservations.service.ts`, `reservation-policy.ts`, `client.controller.ts` | `reservations.service.spec.ts`, `concurrency-and-roles.e2e-spec.ts`, `business.e2e-spec.ts` (**PASS**) | **Terminé** | Aucun |
| **Notifications persistantes (Client, Barista, Gérant)** | Table `notifications` + `recipient_role` (`20261208_037`), endpoints `/notifications`, `/barista/notifications`, `/client/notifications` | `notifications.service.ts`, `notifications.controller.ts`, `orders.service.ts`, `barista.tsx` | `notifications.service.spec.ts` (**PASS**) | **Terminé** | Aucun |
| **Temps réel Socket.IO & Redis Adapter** | Rooms `user:` / `role:`, auth JWT cookie, reconnexion auto, `receipt.created` & `notification.created` | `socket.service.ts`, `socket-events.ts`, `use-live-updates.ts` | `http-socket.e2e-spec.ts` (4 clients, **PASS**) | **Terminé** | Tester Redis Adapter avec 2 instances + Redis live |
| **Cycle commandes & Barista** | `en_attente → acceptee → en_preparation → prete → servie → payee` + `annulee`, transitions strictes | `orders.service.ts`, `orders.controller.ts`, `barista.tsx` | `orders.service.spec.ts`, `business.e2e-spec.ts` (**PASS**) | **Terminé** | Aucun |
| **Paiements CASH / CARD_TPE, pourboires, reçus PDF** | Espèces (`CASH`) & terminal physique (`CARD_TPE`) confirmés par le serveur, référence TPE, pourboires, PDFKit (Konnect supprimé, historique conservé) | `tpe-payments.controller.ts`, `tpe-payment.entity.ts`, `orders.service.ts`, `receipt-pdf.ts`, `client.tsx`, `serveur.tsx` | `tpe-payments.e2e-spec.ts`, `orders.service.spec.ts`, `business.e2e-spec.ts`, `api-client.test.ts` (**PASS**) | **Terminé** | Aucun (validation manuelle sans matériel TPE connecté) |
| **Bug après paiement / Reset table** | `checkoutTable()` transactionnel refusant si commande active/impayée, `clearCart()` à la commande | `tables.service.ts`, `orders.service.ts`, `menu.tsx`, `serveur.tsx` | `tables.service.spec.ts`, `business.e2e-spec.ts` (**PASS**) ; parcours visuel Edge/CDP client + serveur (**PASS**) | **Terminé** | Aucun |
| **Rentabilité par table** | CA, coût des ventes (`cost_price`), bénéfice brut, pourboires séparés, panier moyen, occupation | `table-performance.ts`, `TablePerformance.tsx` | `business.e2e-spec.ts` (**PASS**) | **Terminé** | Aucun |
| **Réclamations & Fidélité** | `OPEN..CLOSED` (client/guest/gérant), points attribués au paiement et annulés au remboursement | `complaints.controller.ts`, `loyalty.service.ts`, `CustomerMessages.tsx` | `business.e2e-spec.ts` (**PASS**) | **Terminé** | Aucun |
| **Cache Redis / ElastiCache** | `CatalogCache` Cache-Aside + invalidation + fallback MySQL ; import Redis paresseux et destruction garantie au shutdown ; Terraform `elasticache.tf` (`enable_elasticache = false`) | `catalog-cache.ts`, `socket.service.ts`, `elasticache.tf`, `app.tf` | `catalog-cache.spec.ts` (**PASS**) + E2E `--detectOpenHandles` sans handle (**PASS**) | **Partiellement terminé** | Tester avec serveur Redis live (absent localement) |
| **AWS, 2e ALB, SSM & Terraform** | 6 subnets / 2 AZ conservés, étude du 2e ALB (`AWS_DECISIONS.md` : monolithe V25 → ALB unique justifié), SSM Agent + `LabInstanceProfile`, ElastiCache optionnel | `network.tf`, `app.tf`, `ssm.tf`, `elasticache.tf`, `AWS_DECISIONS.md` | Revue HCL statique : aucun élément mort/dupliqué ; health checks `/` et `/api` cohérents (**BLOCKED** CLI) | **Bloqué (CLI/AWS)** | Exécuter `terraform fmt/validate/plan` et test SSM sur poste avec Terraform + AWS Lab |
| **Nettoyage & qualité du code** | Code mort frontend retiré (3 fichiers, 3 images, tableaux mockés, champs de store, 10 méthodes API) ; optimisations `OrdersService` ; fuite Jest Redis corrigée ; placeholders images produits sans photo | `frontendcafe/src/**`, `orders.service.ts`, `socket.service.ts`, `catalog-cache.ts` | Lint + build + 36 tests unitaires + 8 E2E + 2 frontend (**PASS**) ; tsc strict 0 erreur et Edge/CDP 0 erreur console (**PASS**) | **Terminé** | Aucun |
| **Installation, packaging et validation navigateur** | `npm ci`/`bun --frozen-lockfile` reproductibles ; ZIP Linux 239 entrées (lockfiles, 40 migrations, images, sans secrets) ; Edge headless/CDP sans Playwright | `backend/package-lock.json`, `frontendcafe/bun.lock`, `scripts/02-package-app.ps1`, `src/services/api.ts` | `npm ci --dry-run` et `bun install --frozen-lockfile` (**PASS**) ; packaging exit 0 ; 5 pages + 4 rôles navigateur (**PASS**) | **Terminé** | Aucun |
| **Base E2E dédiée** | Les E2E lisent `DB_DATABASE` (`smartcafe_db`) ; création d'une base isolée impossible avec `smartcafe_user` | `backend/.env`, `test/jest-e2e.json` | `CREATE DATABASE smartcafe_e2e` → `ER_DBACCESS_DENIED_ERROR` | **Bloqué (droits MySQL)** | Créer `smartcafe_e2e` avec un compte admin et relancer Jest avec `DB_DATABASE` dédié |
| **Redis live / Terraform CLI / AWS Academy** | Aucun binaire Redis, aucun Terraform, credentials AWS expirés | `docker-compose.yml`, `terraform-l5/`, AWS CLI | WSL/Docker/redis absents ; `where.exe terraform` vide ; `aws sts get-caller-identity` → `ExpiredToken` | **Bloqué (externe)** | `docker compose up -d redis` ; installer Terraform ; renouveler la session AWS Academy |
| **Diagrammes UML & Draw.io** | 10 diagrammes PlantUML/Mermaid + `smartcafe-aws-architecture.drawio` | `docs/evolution-20261204/uml/*`, `smartcafe-aws-architecture.drawio` | Vérifiés contre le code | **Terminé** | Aucun |
# Revue V29 du 8 décembre 2026

| Livrable | Exigence identifiée | Implémentation et preuve disponible | Statut | Action restante |
|---|---|---|---|---|
| L3 | Réseau et EC2 de démonstration | Sources historiques dans `SmartCafe_L3_Terraform/` et rapport L3–L5 | NOT TESTED | Rattacher les preuves du lab concerné |
| L4 | Critères individuels à confirmer | Le rapport de projet mentionne sept livrables. Aucune grille L4 identifiée dans les documents consultés | BLOCKED | Obtenir la consigne L4 |
| L5 | Reconstitution locale du schéma et migrations | MySQL 8 jetable, reprise de la migration 036, double application et 8 tests E2E | PASS | Présenter la commande du README |
| L5 | Reconstruction AWS trois tiers et restauration RDS | Terraform validé localement, archive et scripts présents | BLOCKED | Tester plan, restauration et session SSM dans le lab autorisé |
| L5 | Disponibilité pendant la perte de l’EC2 applicative | Une seule cible définie dans `terraform-l5/app.tf` | FAIL | Préparer le bootstrap unique puis tester deux cibles dans deux AZ |
| L6 | Critères individuels à confirmer | Les documents consultés décrivent la supervision et la résilience sans grille L6 distincte | BLOCKED | Obtenir la consigne L6 |
| L7 | Critères individuels à confirmer | La reconstruction en une commande est un objectif global du rapport, sans affectation L7 établie | BLOCKED | Obtenir la consigne L7 |

## Version 049 — corrections ciblées

Disponibilité publique Socket.IO sans données privées, encaissement explicite principal/pourboire/espèces, scroll indépendant et arômes configurables pour les cafés. Migration additive 049, aucune suppression métier. Voir `terraform-l5/GUIDE_HEBERGEMENT_049.md` et `terraform-l5/SECURITY_GROUP_TRANSITION.md` pour les prérequis AWS et la transition des règles existantes. La validation réelle MySQL, navigateur, Gmail et AWS reste à faire.
