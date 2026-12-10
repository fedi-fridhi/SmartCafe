# Mise à jour SmartCafé V30 — migration 048 (9 décembre 2026)

**Périmètre :** copie locale cumulée 047, modifications 048, aucune modification de la base réelle ni déploiement. Les 24 exigences ci-dessous reprennent exactement les identifiants du rapport 043. Les statuts E2E ne sont pas certifiés sans environnement complet. Les anciens résultats et lignes du code 043 sont historiques et ne doivent pas être interprétés comme une vérification du code actuel.

- 24 exigences : 0 COMPLET, 22 PARTIEL, 1 MANQUANT, 0 BUG dominant après corrections candidates, 1 NON VÉRIFIABLE. Trois bugs d'audit ont des corrections candidates, mais restent à valider. Ce n'est pas un taux de fonctionnalités implémentées.
- Tests exécutés : 79 contrôles Node ciblés (78 dans la suite groupée + le contrôle healthz ajouté ensuite ; le fichier ciblé de 8 tests a aussi été relancé), 48 Vitest, compilation TypeScript des deux côtés. MySQL réel, Gmail, Redis et AWS non certifiés.

| ID | Avant (043) | Après (048) | Preuve / correction | Reste à faire |
|---|---|---|---|---|
| AUTH-01 | PARTIEL | PARTIEL | Normalisation, UNIQUE et refus Staff/Client conservés ; changement e-mail verrouillé. | DB réelle : unicité concurrente et collation. |
| AUTH-02 | PARTIEL | PARTIEL | OTP Gmail conservé ; runtime AWS impose SMTP et vérification, .env.example actualisé. | Envoi Gmail et déploiement réels. |
| AUTH-03 | MANQUANT | MANQUANT | Format téléphone seulement ; pas de fournisseur ni OTP SMS. | Choisir fournisseur et politique de vérification ; ne pas collecter de pièce sans exigence. |
| AUTH-04 | PARTIEL | PARTIEL | 048 guest_rate_windows : HMAC, transaction et quotas partagés ; Redis IP commandes conservé. | Concurrence MySQL réelle, CAPTCHA adaptatif et quotas réservations par identité. |
| RES-01 | PARTIEL | PARTIEL | Références et codes privés préservés, quotas partagés. | Idempotence de création de réservation après réponse réseau perdue. |
| RES-02 | PARTIEL | PARTIEL | Politique existante et verrous conservés. | Concurrence MySQL, fuseaux et horaires effectifs. |
| RES-03 | PARTIEL | PARTIEL | Transitions et notifications existantes conservées. | Parcours arrivée/fin/annulation réel. |
| NOT-01 | PARTIEL | PARTIEL | Outbox et suivi existants conservés. | Réception Gmail et reconnexion réelle. |
| NOT-02 | PARTIEL | PARTIEL | Approbation en deux étapes et événement après création définitive. | Flux cuisine E2E. |
| NOT-03 | PARTIEL | PARTIEL | Événement commande prête conservé ; contrôle de room renforcé. | E2E et Redis réel. |
| NOT-04 | PARTIEL | PARTIEL | Reçus nom du personnel et monnaie (047) préservés. | Accès propriétaire, pagination PDF, remboursements réels. |
| NOT-05 | PARTIEL | PARTIEL | 047 états individuels et masquage ; 048 quotas et autorisation WebSocket. | Historique exhaustif Guest et reconnexion multi-instance. |
| WS-01 | BUG | PARTIEL | live-auth.ts, session_version et contrôle 15 s ; test WebSocket loopback déconnexion réussi. | Révocation instantanée entre instances, Redis réel ; latence de vérification 15 s + DB. |
| PAY-01 | PARTIEL | PARTIEL | CASH/CARD_TPE et confirmation humaine préservés. | MySQL E2E et test terminal externe. |
| PAY-02 | PARTIEL | PARTIEL | Pourboires et encaissements individuels 047 préservés. | Vraies transactions concurrentes et remboursements. |
| PAY-03 | NON VÉRIFIABLE | NON VÉRIFIABLE | samePaymentSnapshot : fermer la fenêtre si le solde/statut change ; test unitaire réussi. | Cause exacte de l’incident initial non reproduite en navigateur/MySQL. |
| STAT-01 | BUG | PARTIEL | table-performance.ts : ventes au règlement complet, coûts même période, encaissements séparés, remboursements distincts. | Test SQL MySQL avec paiements répartis sur deux jours, anciennes données et occupation. |
| REC-01 | PARTIEL | PARTIEL | 044+ : fenêtres Client/Guest, REJECTED, réponses, quotas partagés. | Parcours réel avec historique et permissions. |
| CACHE-01 | PARTIEL | PARTIEL | Redis catalogue et adaptateur maintenus ; quotas MySQL indépendants. | Redis réel, TTL/invalidation, résilience multi-instance. |
| DB-01 | PARTIEL | PARTIEL | 048 additive, preflight schéma, RDS privé avec protection suppression et Multi-AZ optionnel. | Restauration isolée, migration réelle, TLS DB, secrets état RDS. |
| AWS-01 | PARTIEL | PARTIEL | ASG/LT optionnels, 2 AZ, ALB HTTPS, NAT Gateway par AZ optionnel. | Terraform validate/plan, IAM, coût, 2 cibles saines ; NAT unique par défaut. |
| AWS-02 | PARTIEL | PARTIEL | Agent et LabInstanceProfile/SSM préservés, runtime SecureString. | Permissions GetParameter/KMS/StartSession, session réelle et logs. |
| AWS-03 | BUG | PARTIEL | Suppression secrets applicatifs du user_data ; build Nitro Node, HTTPS, plus de restore/migrations au bootstrap. | Terraform et build prod non validés ; passwords RDS/Redis restent dans state, DNS/ACM/SSM réels. |
| UML-01 | PARTIEL | PARTIEL | Cas d’utilisation, domaine, réservations, paiements, sécurité, AWS actualisés ; Admin marqué historique actif. | Rendu PlantUML et validation des diagrammes contre projet final. |

## Acceptation 048 à exécuter sur base isolée

- Deux backends : répartir les mêmes demandes OTP et vérifier le même compteur HMAC et le rejet 429, Redis arrêté inclus.
- Deux comptes du personnel : modifier mot de passe, rôle ou activité ; ancien JWT rejeté, socket fermé dans la fenêtre de recontrôle.
- Paiement partiel de 10 DT jour 1 puis 10 DT jour 2, coût 8 DT : ventes jour 1 = 0, encaissement = 10 ; jour 2 ventes 20, coût 8, marge 12, encaissement 10. Vérifier aussi un remboursement à date différente.
- Ouvrir deux fenêtres de paiement d'une même commande, régler dans l'une, vérifier fermeture/actualisation de l'autre sans second encaissement.
- Profil ASG : deux cibles saines, aucune migration/restore par instance, e-mail réel et sockets sur deux instances ; aucun déploiement sans accord.


---

## Annexe historique — état constaté à la migration 043 (ne pas confondre avec 048)

# Matrice de conformité et critères d’acceptation

- ✅ COMPLET : **0**
- 🟡 PARTIEL : **19**
- ❌ MANQUANT : **1**
- 🔴 BUG : **3**
- ⚪ NON VÉRIFIABLE : **1**

| ID | Exigence | Frontend | Backend | Database/AWS | Statut global | Preuves | Éléments manquants | Priorité |
|---|---|---|---|---|---|---|---|---|
| AUTH-01 | Unicité e-mail tous rôles | Connexion, inscription, équipe | Normalisation, contrôle et gestion ER_DUP_ENTRY | UNIQUE uq_users_email, collation unicode_ci dans dump | 🟡 PARTIEL | backend/src/auth/auth.service.ts:51–67; users/users.service.ts:63–139; users/user.entity.ts:19; smart.sql:667–676 | Test concurrent réel et schéma actuel; vérifier changement e-mail et race avec réservation Guest | P1 |
| AUTH-02 | Vérification e-mail | Écran code et renvoi | OTP 6 chiffres, HMAC, 10 min, 5 essais; preuve Guest 15 min à usage unique | user_email_verifications, guest_email_verifications; SMTP requis | 🟡 PARTIEL | backend/src/auth/email-verification.service.ts:11–62; auth/auth.controller.ts:71–115; reservations/guest-verification.service.ts:18–61; shared/security-utils.ts:5–7 | SMTP AWS absent dans bootstrap; validation Gmail actuelle non exécutée; mode développement peut désactiver OTP des comptes | P1 |
| AUTH-03 | Vérification identité et téléphone | Nom et téléphone Guest saisis | Validation de format uniquement | reservations.phone; aucune preuve SMS ou identité | ❌ MANQUANT | backend/src/reservations/reservation-policy.ts:23–24; reservations/reservations.service.ts:242–245; frontendcafe/src/lib/reservation-form.ts:22; auth/dto/register.dto.ts | Aucun fournisseur SMS, OTP téléphone, preuve documentaire; définir si contrôle identité requis et minimiser les données | P1 |
| AUTH-04 | Anti-spam Guest | Désactivation soumission; code table | Quotas OTP, Map locale, verrouillage commande, approbation, limites montant | Redis IP commandes optionnel; MySQL quotas et migration 042/043 | 🟡 PARTIEL | backend/src/shared/guest-rate-limit.ts:3–19; reservations/reservations.controller.ts:21–62; guest-verification.service.ts:24–47; orders/orders.service.ts:254–326; orders/order-rate-limit.ts | Quotas réservation/IP distribués et quota de réservations actives par adresse; protection robots adaptative; tests réels | P0 |
| RES-01 | Identifiant et accès privé | Référence, code privé, suivi | Référence SC, HMAC du code, vérification référence/code et ownership | UNIQUE uq_reservations_reference; migrations 029/042 | 🟡 PARTIEL | backend/src/reservations/reservations.service.ts:129–184,250–291; reservations/reservations.controller.ts:32–39; smart.sql:521–537 | Idempotence création réservation connectée/retry après commit à démontrer; collision unique gérée; test DB | P1 |
| RES-02 | Dates, capacité et conflits | Formulaire date, créneau et table | Politique horaire, validations, SELECT FOR UPDATE et test de chevauchement | Index 039; réservations / cafe_tables | 🟡 PARTIEL | backend/src/reservations/reservation-policy.ts; reservations/reservations.service.ts:238–275,318–353; frontendcafe/src/lib/reservation-form.ts | Concurrence réelle et TZ DB/driver UTC à confirmer; créneaux UI fixes dans data/mock.ts:22 | P1 |
| RES-03 | Cycle de vie | Gérant, client et suivi Guest | Confirm/refuse uniquement en_attente; annulation, fin, expiration 30s | Statuts persistés; historique logique | 🟡 PARTIEL | backend/src/reservations/reservations.service.ts:59–125,365–426; reservations/reservations.controller.ts:73–102 | Vérifier transitions fin/arrivée selon métier, anciennes confirmées non terminées et annulation tardive; tester la DB | P1 |
| NOT-01 | Notification réservation confirmée | Cloche, suivi dynamique | Notification client, serveur, gérant; room Guest; outbox | notifications, email_outbox 040 | 🟡 PARTIEL | backend/src/reservations/reservations.service.ts:395–426; live/socket-events.ts:18; live/socket.service.ts:119–130; frontendcafe/src/lib/guest-notifications.tsx:220–260 | SMTP et navigateur connecté à MySQL; historique Guest non durable | P1 |
| NOT-02 | Notification nouvelle commande Barista | Dashboard Barista et cloche | Projection cuisine; création sous transaction, approbations séparées | orders, order_items, notifications, order_approvals | 🟡 PARTIEL | backend/src/orders/orders.controller.ts:37–62; orders/orders.service.ts:79–103,330–385; live/socket.service.ts:111–139 | Tester création approuvée et flux cuisine réel | P1 |
| NOT-03 | Notification commande prête | Suivi, cloche Client/Guest, serveur | updateStatus puis order.ready; événement client et serveur | Notification transactionnelle | 🟡 PARTIEL | backend/src/orders/orders.service.ts:494–534; orders/orders.controller.ts:120–122; live/socket-events.ts:17; live/socket.service.ts:119–139 | Rattrapage après coupure, cloche Guest, notification d’un seul client à démontrer en E2E | P1 |
| NOT-04 | Reçu depuis notification | Lien paiements, reçu PDF; Guest privé | PDFKit à la demande; paiement crée notification | payment_records; reçu stable par ID | 🟡 PARTIEL | backend/src/orders/orders.service.ts:448–464; orders/orders.controller.ts:72–86,104–119; orders/receipt-pdf.ts:6–30; frontendcafe/src/lib/notification-navigation.tsx | Notification receipt_created cible order.id plutôt que paymentId: accès via historique, pas nécessairement le versement précis; vérifier téléchargement après notification | P1 |
| NOT-05 | Fiabilité notifications | Cloche commune; provider Guest | Types, destinataires, readAt, eventKey; rattrapage par lecture | UNIQUE event_key; read_at partagé par rôle | 🟡 PARTIEL | backend/src/notifications/notifications.service.ts:10–75; notifications/notifications.controller.ts:10–50; frontendcafe/src/lib/guest-notifications.tsx:80,371–372; live/socket.service.ts:131–143 | Historique Guest en mémoire, état de lecture partagé entre employés d’un rôle, liste limitée à 100; clarifier lecture individuelle; tests reconnexion | P1 |
| WS-01 | Socket.IO sécurisé et distribué | Hooks événements et refresh | Handshake JWT/Guest, rooms, Redis adapter | Redis optionnel; proxy Upgrade Nginx | 🔴 BUG | backend/src/live/socket.service.ts:31–78,83–143; main.ts:21–29; terraform-l5/cloud-init-app.sh.tftpl:176 | BUG B01: revalidation socket authentifié vérifie révocation seulement, pas rôle/active/e-mail; Guest booking/order non liés à révocation de session après connexion. Multi-instance absent infra | P0 |
| PAY-01 | Cash et carte physique | Choix CASH/CARD_TPE et espace serveur | Demande, confirmation staff, transaction; méthodes historiques conservées | tpe_payment_requests, payment_records | 🟡 PARTIEL | backend/src/orders/tpe-payments.controller.ts:73–127,162–223; orders/orders.controller.ts:123–127; orders/orders.service.ts:418–465 | TPE physique sans intégration bancaire: décision voulue; validation de l’encaissement réel et concurrence MySQL à faire | P0 |
| PAY-02 | Pourboire libre | PaymentChoice et champ serveur | Calcul entier centimes, validation, enregistrement distinct | tip dans payment_records; tip_amount TPE | 🟡 PARTIEL | backend/src/orders/payment-money.ts; orders/orders.service.ts:447–464; orders/receipt-pdf.ts:22–27; frontendcafe/src/routes/serveur.tsx:89–98,201–211 | Précision actuelle 2 décimales (TND 3 décimales à arbitrer); intégration profit/loyauté et vrai reçu après paiement | P1 |
| PAY-03 | Reset et solde après paiement | Panier vidé à création; modal ferme au succès; état order séparé | recordPayment met à jour partiel/paye; checkout explicite | Verrouillages et request_key unique | ⚪ NON VÉRIFIABLE | frontendcafe/src/routes/serveur.tsx:52–103; routes/menu.tsx:35,78; backend/src/orders/orders.service.ts:418–465; tables/tables.service.ts:96–116 | Bug utilisateur non reproduit. Risque snapshot paymentOrder périmé après refresh ou réponse perdue (B04); test navigateur réel indispensable | P0 |
| STAT-01 | Rentabilité par table | Vue statistiques gérant et périodes | CTE recettes nettes, coûts unitaires historiques, occupation | payment_records, order_items.unit_cost, table_occupancy_sessions | 🔴 BUG | backend/src/orders/table-performance.ts:21–54; orders/orders.service.ts:321; orders/orders.controller.ts:63–64 | BUG B02: recette par encaissement et coût seulement à la clôture; marge incorrecte sur paiements partiels/périodes; commandes annulées comptées; charges fixes absentes | P1 |
| REC-01 | Réclamations gérant | Vues dédiées Client, Guest, Gérant | Création, historique, réponse, ownership; OPEN/IN_PROGRESS/RESOLVED/CLOSED | complaints, complaint_replies, notifications | 🟡 PARTIEL | backend/src/complaints/complaints.controller.ts:32,42–121; frontendcafe/src/routes/client.tsx; routes/reservation.tsx; routes/suivi.tsx | REJECTED explicite absent; transitions pas encadrées (B05); suivi Guest et notification persistante à valider | P1 |
| CACHE-01 | Vrai cache applicatif | N/A (consommateur API) | Redis cache-aside catalogue, TTL 60s, version/invalidation, fallback | ElastiCache en option, TLS/AUTH optionnels | 🟡 PARTIEL | backend/src/products/catalog-cache.ts:10–44; terraform-l5/elasticache.tf:1–61; variables.tf:27–35 | Redis réel absent; invalidation après panne, TTL configuré, deux instances, HA et chiffrement à vérifier | P2 |
| DB-01 | RDS privé et migrations | N/A (via API) | TypeORM MySQL synchronize=false; pool; scripts migration | RDS privé chiffré, sauvegarde 1j par défaut, Single-AZ | 🟡 PARTIEL | backend/src/app.module.ts:26–39; backend/scripts/migrate-verification.mjs:15–35; terraform-l5/data.tf:1–29; cloud-init-app.sh.tftpl:109–128 | Restaurer dump puis migrations 043 sur DB isolée; TLS RDS non déclaré; sauvegarde/restore AWS non prouvés; risque de migration concurrente | P0 |
| AWS-01 | ALB, NAT et haute disponibilité | N/A | Nginx API et WebSocket | 6 subnets/2 AZ, 1 ALB, 1 EC2 app, 1 NAT, RDS Single-AZ; aucun ASG | 🟡 PARTIEL | terraform-l5/network.tf:7–72,167–190; app.tf:1–67; data.tf:6–29 | ASG 2 instances, LT, health check pertinent, NAT failover et RDS HA selon budget; deuxième LB non nécessaire au NAT classique | P2 |
| AWS-02 | Session Manager | N/A | SSM agent démarré par cloud-init | LabInstanceProfile, endpoints SSM optionnels, SSH recovery par défaut | 🟡 PARTIEL | terraform-l5/ssm.tf:1–26; variables.tf:17–25,63–67; app.tf:35; cloud-init-app.sh.tftpl:26 | Permissions IAM réelles, statut Online, journaux de session et fermeture SSH après vérification | P2 |
| AWS-03 | Qualité Terraform et déploiement | Build prod non validé | Bootstrap Vite dev + migrations, nginx | HTTP80 uniquement; secrets dans user_data/state; SMTP non injecté | 🔴 BUG | terraform-l5/cloud-init-app.sh.tftpl:64–85,126–136,176–181; app.tf:21–28,42–61; versions.tf; variables.tf:45–61 | BUG B03: réservation Guest impossible sur bootstrap vierge faute SMTP; HTTPS/secrets/observabilité, ASG et packaging prod; validate/plan non exécutés | P0 |
| UML-01 | Cas d’utilisation fidèles | N/A | N/A | N/A | 🟡 PARTIEL | docs/evolution-20261204/uml/01-cas-utilisation.puml; docs/Soutenance_L5/cas_utilisation.puml; controllers auth/orders/reservations | Serveur manquant dans diagramme évolution; vérification téléphone trompeuse; ajouter approbation, TPE physique, code table; rôle admin à arbitrer | P3 |

## Scénarios individuels
### AUTH-01 — Unicité e-mail tous rôles
- Valide : Créer un client avec adresse nouvelle
- Invalide : Inscrire la même adresse avec casse/espaces différents, simultanément
- Attendu : Un seul compte; conflit 409 ou erreur contrôlée
- Observé : Contrôles directs compte Barista et adresse staff OK; MySQL concurrent non testé

### AUTH-02 — Vérification e-mail
- Valide : OTP valide dans les 10 min
- Invalide : Code expiré, réutilisé ou 6e essai
- Attendu : Vérification unique; refus des accès non vérifiés
- Observé : Tests directs et formulaire simulé OK; réception SMTP réelle non testée

### AUTH-03 — Vérification identité et téléphone
- Valide : Téléphone prouvé par OTP; identité si exigée
- Invalide : Numéro plausible appartenant à un tiers
- Attendu : Refus de la vérification de possession sans OTP
- Observé : Validation syntaxique présente; vérification réelle absente

### AUTH-04 — Anti-spam Guest
- Valide : Réservation et commande normales
- Invalide : OTP répétés, plusieurs workers, 10 000 cafés
- Attendu : 429 ou 4xx sans écriture abusive
- Observé : Tests limites de commandes et IP locale OK; charge réelle, réservations multi-instance non testées

### RES-01 — Identifiant et accès privé
- Valide : Créer puis retrouver avec bon code
- Invalide : Référence publique seule ou mauvais code
- Attendu : Une réservation unique; accès refusé au tiers
- Observé : Test Socket.IO privé et formulaire OK; MySQL non testé

### RES-02 — Dates, capacité et conflits
- Valide : Réserver demain pendant ouverture, capacité suffisante
- Invalide : Date passée, hors horaires, chevauchement simultané
- Attendu : Une seule réservation incompatible acceptée; autres 4xx
- Observé : Tests du formulaire OK; verrouillage DB pas exécuté

### RES-03 — Cycle de vie
- Valide : Confirmer puis terminer une réservation
- Invalide : Confirmer après expiration ou en tant que Barista
- Attendu : Transition autorisée uniquement; libération créneau sans perte historique
- Observé : Code et tests ciblés présents; cycle complet non rejoué ici

### NOT-01 — Notification réservation confirmée
- Valide : Gérant confirme et Guest suit
- Invalide : Autre Guest tente de recevoir cet événement
- Attendu : Seul propriétaire voit statut et e-mail
- Observé : Connexion locale et test React simulé OK; SMTP non testé

### NOT-02 — Notification nouvelle commande Barista
- Valide : Commande normale ou demande autorisée
- Invalide : Demande encore en attente ou refusée
- Attendu : Notification cuisine uniquement après création réelle
- Observé : Tests directs création/approbation et projection OK; DB non testée

### NOT-03 — Notification commande prête
- Valide : Barista marque prête
- Invalide : Client étranger ou serveur tente action Barista
- Attendu : Propriétaire et service avertis; refus des transitions interdites
- Observé : Tests directs RBAC/rooms OK; navigateur réel non exécuté

### NOT-04 — Reçu depuis notification
- Valide : Confirmer un paiement puis cliquer sur notification
- Invalide : Demander paymentId d’un autre client
- Attendu : PDF exact et autorisé; 404/403 pour tiers
- Observé : PDF réel et tests ownership directs OK; E2E non exécuté

### NOT-05 — Fiabilité notifications
- Valide : Deux employés reçoivent puis lisent; reconnexion
- Invalide : Autre rôle ou utilisateur tente marquer lu
- Attendu : Notifications isolées, rattrapage, compteur cohérent
- Observé : Contrôles locaux et tests React OK; persistance Guest individuelle manquante

### WS-01 — Socket.IO sécurisé et distribué
- Valide : Deux rôles connectés reçoivent uniquement leurs signaux
- Invalide : Désactiver/changer rôle après connexion, tenter ancien abonnement
- Attendu : Anciennes rooms révoquées rapidement; reconnexion correcte
- Observé : Isolation au handshake loopback OK; bug établi par lecture de la boucle; test de révocation dynamique à faire

### PAY-01 — Cash et carte physique
- Valide : Serveur confirme cash ou carte après règlement
- Invalide : Client ou Barista tente confirmation
- Attendu : Paiement enregistré exactement une fois; accès refusé
- Observé : Tests directs demandes et rôle OK; aucun débit bancaire exécuté

### PAY-02 — Pourboire libre
- Valide : 3,50 + 0,50 = 4,00; cash reçu 5
- Invalide : Tip négatif, trop élevé, fraction non supportée
- Attendu : Tip séparé, monnaie 1 DT, fidélité hors tip
- Observé : Tests directs money, fidélité, PDF et React OK

### PAY-03 — Reset et solde après paiement
- Valide : Paiement partiel puis total; F5; départ et nouveau client
- Invalide : Double confirmation, réseau coupé après commit, paiement ailleurs
- Attendu : Solde 0 si payé, pas de doublon; table reste occupée jusqu’au départ
- Observé : Contrôles unitaires du calcul OK; symptôme exact non reproduit

### STAT-01 — Rentabilité par table
- Valide : Vente intégrale 20 DT coût 8, tip 2
- Invalide : Versement 10 en J1, solde 10 en J2, remboursement
- Attendu : Revenus et coûts sur même base, marge brute distincte du bénéfice net
- Observé : Contre-exemple logique démontré; SQL réel non exécuté

### REC-01 — Réclamations gérant
- Valide : Client crée et gérant répond/résout
- Invalide : Autre client consulte; résolution sans réponse; transition non autorisée
- Attendu : Réclamation privée et transitions valides
- Observé : Tests directs accès Guest et historique OK; DB/navigateur non exécutés

### CACHE-01 — Vrai cache applicatif
- Valide : GET catalogue deux fois puis modifier prix
- Invalide : Redis en panne ou deux instances
- Attendu : HIT puis invalidation; MySQL reste fiable
- Observé : Code inspecté; Redis live non exécuté

### DB-01 — RDS privé et migrations
- Valide : Restaurer base vierge puis migrations deux fois
- Invalide : Démarrer sur schéma 038 ou tenter accès public
- Attendu : Schéma complet; données préservées; connexion publique refusée
- Observé : Ancien dump inspecté; RDS/MySQL non disponibles

### AWS-01 — ALB, NAT et haute disponibilité
- Valide : Deux cibles healthy puis arrêter une dans un lab autorisé
- Invalide : Perte NAT/AZ ou unique EC2
- Attendu : Continuité selon objectifs de disponibilité
- Observé : Inspection HCL seulement; aucune ressource AWS manipulée

### AWS-02 — Session Manager
- Valide : EC2 visible Online et ouverture de session
- Invalide : Rôle sans autorisation ou SSH fermé
- Attendu : SSM sans port 22 public, refus IAM non autorisé
- Observé : Configuration présente; access AWS non vérifiable

### AWS-03 — Qualité Terraform et déploiement
- Valide : Reconstruire sur lab avec secrets gérés et HTTPS
- Invalide : Démarrage sans SMTP ou migration 043
- Attendu : Déploiement vérifié; erreur claire avant exposition; OTP accessible
- Observé : Défaut de configuration démontré; aucun plan ni apply

### UML-01 — Cas d’utilisation fidèles
- Valide : Comparer acteurs et endpoints
- Invalide : Présenter SMS/identité ou paiement bancaire comme existants
- Attendu : Cas réels distingués des extensions futures
- Observé : PlantUML proposé livré; rendu non vérifié
