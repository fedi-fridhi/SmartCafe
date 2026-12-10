# État des fonctionnalités restantes — V30 / 048

P0 : exécuter migration 048 sur MySQL 8 isolé, vérifier contraintes/DDL et tests concurrents (stock, paiement, réservations, quotas). Vérifier la cause réelle de PAY-03, les droits de session et les déconnexions multi-instances. En production : ne pas exposer l'application avant HTTPS, identité IAM, test de build, TLS RDS et protection du state.

P1 : fournisseur SMS réel + parcours Client/Guest (aucune vérification téléphone ou identité implémentée), idempotence de réservation après perte de réponse, historique exhaustif des événements Guest, récupération du suivi et e-mail réel, tests PDF/finances/occupations, réclamations et stock. Aucun SMS ni pièce d'identité fictifs.

P2 : validation Redis réel, charge/latence des quotas MySQL, disponibilité multi-AZ de RDS/Redis selon budget, accès SSM, logs CloudWatch avec masquage des erreurs sensibles, alarmes avec destinataire et restauration RDS. Le state Terraform contient encore les mots de passe des ressources RDS et Redis générés ; migration de gestion des secrets distincte.

P3 : nettoyage ciblé après validation, arbitrage des comptes Admin réels (aucune conversion/suppression), rendu des diagrammes et guide soutenance.

Les quatre évolutions 044–047 sont conservées : réclamations, code exceptionnel, OTP table après demande de présence, notifications/encaissements/archivage/e-mail de commande.


---

## Annexe historique — état constaté à la migration 043 (ne pas confondre avec 048)

# Contraintes manquantes et preuves à compléter

Chaque ligne de la matrice a un travail restant. Les endpoints proposés ne sont pas prétendus existants. Les chemins relatifs désignent les fichiers déjà en place sauf « créer ». Ne créer aucune migration sans schéma réel et autorisation.

## AUTH-01 — Unicité e-mail tous rôles (P1)
- Existant : Normalisation, contrôle et gestion ER_DUP_ENTRY ; UNIQUE uq_users_email, collation unicode_ci dans dump.
- Manque : Test concurrent réel et schéma actuel; vérifier changement e-mail et race avec réservation Guest.
- Intervention : Modifier auth.service.ts/users.service.ts si tests révèlent une divergence; routes /auth/register et /users; garder UNIQUE, tester deux connexions DB simultanées et changement d’adresse. Aucun paquet nouveau.
- Acceptation : Un seul compte; conflit 409 ou erreur contrôlée.
- Test valide : Créer un client avec adresse nouvelle. Test invalide : Inscrire la même adresse avec casse/espaces différents, simultanément.

## AUTH-02 — Vérification e-mail (P1)
- Existant : OTP 6 chiffres, HMAC, 10 min, 5 essais; preuve Guest 15 min à usage unique ; user_email_verifications, guest_email_verifications; SMTP requis.
- Manque : SMTP AWS absent dans bootstrap; validation Gmail actuelle non exécutée; mode développement peut désactiver OTP des comptes.
- Intervention : Configurer SMTP et clés via SSM/Secrets Manager, vérifier /auth/email/request, /auth/email/verify et /reservations/guest/email/*; vérifier TTL et consommation. Préflight de config avant démarrage.
- Acceptation : Vérification unique; refus des accès non vérifiés.
- Test valide : OTP valide dans les 10 min. Test invalide : Code expiré, réutilisé ou 6e essai.

## AUTH-03 — Vérification identité et téléphone (P1)
- Existant : Validation de format uniquement ; reservations.phone; aucune preuve SMS ou identité.
- Manque : Aucun fournisseur SMS, OTP téléphone, preuve documentaire; définir si contrôle identité requis et minimiser les données.
- Intervention : Si exigé, créer module phone-verification et DTO; endpoints POST /auth/phone/request et /auth/phone/verify (proposés), équivalent Guest lié à la preuve. Migration additive hash OTP, expires_at, failed_attempts, verified_at; fournisseur SMS réel, secret hors Git; UI champ code. Identité documentaire: spécifier nécessité, contrôle humain et retention avant développement; ne pas stocker d’images par défaut.
- Acceptation : Refus de la vérification de possession sans OTP.
- Test valide : Téléphone prouvé par OTP; identité si exigée. Test invalide : Numéro plausible appartenant à un tiers.

## AUTH-04 — Anti-spam Guest (P0)
- Existant : Quotas OTP, Map locale, verrouillage commande, approbation, limites montant ; Redis IP commandes optionnel; MySQL quotas et migration 042/043.
- Manque : Quotas réservation/IP distribués et quota de réservations actives par adresse; protection robots adaptative; tests réels.
- Intervention : Étendre guest-rate-limit.ts via un compteur Redis atomique et quotas MySQL transactionnels pour réservations actives par e-mail/session. Conserver l’OTP et le code table. CAPTCHA adaptatif/WAF si analyse de risque et budget justifient; fournisseur à choisir. Protéger POST /reservations, /auth/*, guest email et commandes; limites par IP et identité, test deux nœuds et clients Wi-Fi partagés.
- Acceptation : 429 ou 4xx sans écriture abusive.
- Test valide : Réservation et commande normales. Test invalide : OTP répétés, plusieurs workers, 10 000 cafés.

## RES-01 — Identifiant et accès privé (P1)
- Existant : Référence SC, HMAC du code, vérification référence/code et ownership ; UNIQUE uq_reservations_reference; migrations 029/042.
- Manque : Idempotence création réservation connectée/retry après commit à démontrer; collision unique gérée; test DB.
- Intervention : Ajouter si nécessaire clé idempotence réservation (migration additive UNIQUE scope/key et empreinte); POST /reservations rejoue le même résultat sans deuxième insertion; reference/code privé conservés, résultat Guest confidentiel. Test commit puis perte réponse.
- Acceptation : Une réservation unique; accès refusé au tiers.
- Test valide : Créer puis retrouver avec bon code. Test invalide : Référence publique seule ou mauvais code.

## RES-02 — Dates, capacité et conflits (P1)
- Existant : Politique horaire, validations, SELECT FOR UPDATE et test de chevauchement ; Index 039; réservations / cafe_tables.
- Manque : Concurrence réelle et TZ DB/driver UTC à confirmer; créneaux UI fixes dans data/mock.ts:22.
- Intervention : Centraliser horaires renvoyés par GET /reservations/config, remplacer créneaux fixes de data/mock.ts; expliciter calendrier Africa/Tunis / dates UTC driver et session MySQL; tester deux transactions et date limite de fermeture.
- Acceptation : Une seule réservation incompatible acceptée; autres 4xx.
- Test valide : Réserver demain pendant ouverture, capacité suffisante. Test invalide : Date passée, hors horaires, chevauchement simultané.

## RES-03 — Cycle de vie (P1)
- Existant : Confirm/refuse uniquement en_attente; annulation, fin, expiration 30s ; Statuts persistés; historique logique.
- Manque : Vérifier transitions fin/arrivée selon métier, anciennes confirmées non terminées et annulation tardive; tester la DB.
- Intervention : Vérifier transitions dans reservations.service.ts et table d’états; pas de suppression physique de l’historique lié. Vérifier règles fin/arrivée/annulation tardive et fermeture; tests PATCH confirm/refuse/complete/cancel.
- Acceptation : Transition autorisée uniquement; libération créneau sans perte historique.
- Test valide : Confirmer puis terminer une réservation. Test invalide : Confirmer après expiration ou en tant que Barista.

## NOT-01 — Notification réservation confirmée (P1)
- Existant : Notification client, serveur, gérant; room Guest; outbox ; notifications, email_outbox 040.
- Manque : SMTP et navigateur connecté à MySQL; historique Guest non durable.
- Intervention : Valider /reservations/guest/reference et le flux room Guest après confirm; SMTP réel; persister événements Guest si historique requis, scope vérifié; ne jamais joindre un code privé à une notification publique.
- Acceptation : Seul propriétaire voit statut et e-mail.
- Test valide : Gérant confirme et Guest suit. Test invalide : Autre Guest tente de recevoir cet événement.

## NOT-02 — Notification nouvelle commande Barista (P1)
- Existant : Projection cuisine; création sous transaction, approbations séparées ; orders, order_items, notifications, order_approvals.
- Manque : Tester création approuvée et flux cuisine réel.
- Intervention : Vérifier order_approvals -> /orders/approvals/:id -> order.created -> cuisine; migration inutile si 043 présente; test navigateur et SQL, notification une fois après commit.
- Acceptation : Notification cuisine uniquement après création réelle.
- Test valide : Commande normale ou demande autorisée. Test invalide : Demande encore en attente ou refusée.

## NOT-03 — Notification commande prête (P1)
- Existant : updateStatus puis order.ready; événement client et serveur ; Notification transactionnelle.
- Manque : Rattrapage après coupure, cloche Guest, notification d’un seul client à démontrer en E2E.
- Intervention : Tester PATCH /orders/:id/status, /orders/guest/track, cloche et rattrapage; conserver ciblage user/role/guest; test réseau coupé puis reconnecté.
- Acceptation : Propriétaire et service avertis; refus des transitions interdites.
- Test valide : Barista marque prête. Test invalide : Client étranger ou serveur tente action Barista.

## NOT-04 — Reçu depuis notification (P1)
- Existant : PDFKit à la demande; paiement crée notification ; payment_records; reçu stable par ID.
- Manque : Notification receipt_created cible order.id plutôt que paymentId: accès via historique, pas nécessairement le versement précis; vérifier téléchargement après notification.
- Intervention : Ajouter paymentId comme métadonnée de destination si nécessaire (sans secret); route PDF actuelle vérifie owner; notification mène au versement exact ou sélection de reçus explicitement documentée. Tester paiements partiels multiples et autre owner.
- Acceptation : PDF exact et autorisé; 404/403 pour tiers.
- Test valide : Confirmer un paiement puis cliquer sur notification. Test invalide : Demander paymentId d’un autre client.

## NOT-05 — Fiabilité notifications (P1)
- Existant : Types, destinataires, readAt, eventKey; rattrapage par lecture ; UNIQUE event_key; read_at partagé par rôle.
- Manque : Historique Guest en mémoire, état de lecture partagé entre employés d’un rôle, liste limitée à 100; clarifier lecture individuelle; tests reconnexion.
- Intervention : Décider si lecture partagée par équipe est acceptable. Sinon table notification_reads(notification_id,user_id,read_at) UNIQUE composite; pour Guest scope privé et historique limité par durée de conservation; API pagination et compteurs cohérents. Utiliser Socket.IO comme invalidation puis fetch autorisé.
- Acceptation : Notifications isolées, rattrapage, compteur cohérent.
- Test valide : Deux employés reçoivent puis lisent; reconnexion. Test invalide : Autre rôle ou utilisateur tente marquer lu.

## WS-01 — Socket.IO sécurisé et distribué (P0)
- Existant : Handshake JWT/Guest, rooms, Redis adapter ; Redis optionnel; proxy Upgrade Nginx.
- Manque : BUG B01: revalidation socket authentifié vérifie révocation seulement, pas rôle/active/e-mail; Guest booking/order non liés à révocation de session après connexion. Multi-instance absent infra.
- Intervention : Corriger B01 dans socket.service.ts et services d’administration/révocation. Revalider user actif, e-mail, rôle, session Guest, expiry et rooms; déconnecter ou retirer rooms après mutation; Redis adapter pour révocation inter-nœuds; tests d’accès après changement de rôle.
- Acceptation : Anciennes rooms révoquées rapidement; reconnexion correcte.
- Test valide : Deux rôles connectés reçoivent uniquement leurs signaux. Test invalide : Désactiver/changer rôle après connexion, tenter ancien abonnement.

## PAY-01 — Cash et carte physique (P0)
- Existant : Demande, confirmation staff, transaction; méthodes historiques conservées ; tpe_payment_requests, payment_records.
- Manque : TPE physique sans intégration bancaire: décision voulue; validation de l’encaissement réel et concurrence MySQL à faire.
- Intervention : Conserver CASH/CARD_TPE; tester transactions de /payments/:id/confirm et /orders/:id/payments, requête rejouée, locks et TPE confirmé physiquement. Ne pas ajouter passerelle en ligne sans nouvelle exigence.
- Acceptation : Paiement enregistré exactement une fois; accès refusé.
- Test valide : Serveur confirme cash ou carte après règlement. Test invalide : Client ou Barista tente confirmation.

## PAY-02 — Pourboire libre (P1)
- Existant : Calcul entier centimes, validation, enregistrement distinct ; tip dans payment_records; tip_amount TPE.
- Manque : Précision actuelle 2 décimales (TND 3 décimales à arbitrer); intégration profit/loyauté et vrai reçu après paiement.
- Intervention : Décider 2 ou 3 décimales TND avant changement; si 3, migrer DECIMAL et helpers backend/frontend/PDF/loyauté ensemble. Vérifier compteurs de tips et exclusion de marge.
- Acceptation : Tip séparé, monnaie 1 DT, fidélité hors tip.
- Test valide : 3,50 + 0,50 = 4,00; cash reçu 5. Test invalide : Tip négatif, trop élevé, fraction non supportée.

## PAY-03 — Reset et solde après paiement (P0)
- Existant : recordPayment met à jour partiel/paye; checkout explicite ; Verrouillages et request_key unique.
- Manque : Bug utilisateur non reproduit. Risque snapshot paymentOrder périmé après refresh ou réponse perdue (B04); test navigateur réel indispensable.
- Intervention : Reproduire d’abord en deux navigateurs; serveur.tsx paymentOrder vs orders frais, refresh et clés idempotence; /orders/:id/payments, /payments/:id/confirm, /tables/:id/departure. Corriger uniquement après preuve; vérifier panier nouveau client, solde et états après F5.
- Acceptation : Solde 0 si payé, pas de doublon; table reste occupée jusqu’au départ.
- Test valide : Paiement partiel puis total; F5; départ et nouveau client. Test invalide : Double confirmation, réseau coupé après commit, paiement ailleurs.

## STAT-01 — Rentabilité par table (P1)
- Existant : CTE recettes nettes, coûts unitaires historiques, occupation ; payment_records, order_items.unit_cost, table_occupancy_sessions.
- Manque : BUG B02: recette par encaissement et coût seulement à la clôture; marge incorrecte sur paiements partiels/périodes; commandes annulées comptées; charges fixes absentes.
- Intervention : Modifier table-performance.ts et vue statistiques; choisir reconnaissance marge à service/vente ou à clôture, séparer encaissements et marge; coûts historiques unit_cost; remboursement et annulation cohérents. Aucune taxe/charges inventées. Tester fixtures jours/semaine/mois et coûts inconnus.
- Acceptation : Revenus et coûts sur même base, marge brute distincte du bénéfice net.
- Test valide : Vente intégrale 20 DT coût 8, tip 2. Test invalide : Versement 10 en J1, solde 10 en J2, remboursement.

## REC-01 — Réclamations gérant (P1)
- Existant : Création, historique, réponse, ownership; OPEN/IN_PROGRESS/RESOLVED/CLOSED ; complaints, complaint_replies, notifications.
- Manque : REJECTED explicite absent; transitions pas encadrées (B05); suivi Guest et notification persistante à valider.
- Intervention : Clarifier CLOSED versus REJECTED; si distinct, migration additive et règles de transition dans complaints.controller.ts; UI réclamation et notifications sur changements, motif de rejet; préserver historique. Tester propriétaire et gérant.
- Acceptation : Réclamation privée et transitions valides.
- Test valide : Client crée et gérant répond/résout. Test invalide : Autre client consulte; résolution sans réponse; transition non autorisée.

## CACHE-01 — Vrai cache applicatif (P2)
- Existant : Redis cache-aside catalogue, TTL 60s, version/invalidation, fallback ; ElastiCache en option, TLS/AUTH optionnels.
- Manque : Redis réel absent; invalidation après panne, TTL configuré, deux instances, HA et chiffrement à vérifier.
- Intervention : Activer Redis/ElastiCache privé TLS/AUTH si budget; tester deux backends avec TTL 60s, mutation, panne et retour. Ne jamais mettre le solde ou le stock transactionnel comme source de vérité dans cache.
- Acceptation : HIT puis invalidation; MySQL reste fiable.
- Test valide : GET catalogue deux fois puis modifier prix. Test invalide : Redis en panne ou deux instances.

## DB-01 — RDS privé et migrations (P0)
- Existant : TypeORM MySQL synchronize=false; pool; scripts migration ; RDS privé chiffré, sauvegarde 1j par défaut, Single-AZ.
- Manque : Restaurer dump puis migrations 043 sur DB isolée; TLS RDS non déclaré; sauvegarde/restore AWS non prouvés; risque de migration concurrente.
- Intervention : Tester restauration dump privé et migrations 028–043 sur MySQL8 isolé; script migration unique avec verrou DB/advisory et journal de migration, config TLS RDS, sauvegarde et restauration snapshot dans lab autorisé. Pas de synchronize:true ni drop.
- Acceptation : Schéma complet; données préservées; connexion publique refusée.
- Test valide : Restaurer base vierge puis migrations deux fois. Test invalide : Démarrer sur schéma 038 ou tenter accès public.

## AWS-01 — ALB, NAT et haute disponibilité (P2)
- Existant : Nginx API et WebSocket ; 6 subnets/2 AZ, 1 ALB, 1 EC2 app, 1 NAT, RDS Single-AZ; aucun ASG.
- Manque : ASG 2 instances, LT, health check pertinent, NAT failover et RDS HA selon budget; deuxième LB non nécessaire au NAT classique.
- Intervention : Ajouter launch template et ASG min/desired 2 répartis dans les app subnets si exigence L4; health check /healthz ou /api selon test, NAT failover/routes ou NAT géré; Multi-AZ RDS/Redis selon budget; pas de deuxième ALB sans besoin pédagogique validé.
- Acceptation : Continuité selon objectifs de disponibilité.
- Test valide : Deux cibles healthy puis arrêter une dans un lab autorisé. Test invalide : Perte NAT/AZ ou unique EC2.

## AWS-02 — Session Manager (P2)
- Existant : SSM agent démarré par cloud-init ; LabInstanceProfile, endpoints SSM optionnels, SSH recovery par défaut.
- Manque : Permissions IAM réelles, statut Online, journaux de session et fermeture SSH après vérification.
- Intervention : Vérifier SSM Online et rôle LabInstanceProfile (AmazonSSMManagedInstanceCore ou équivalent), endpoints ou NAT:443; fermer SSH recovery seulement après test, envisager logs CloudWatch/S3 si permis.
- Acceptation : SSM sans port 22 public, refus IAM non autorisé.
- Test valide : EC2 visible Online et ouverture de session. Test invalide : Rôle sans autorisation ou SSH fermé.

## AWS-03 — Qualité Terraform et déploiement (P0)
- Existant : Bootstrap Vite dev + migrations, nginx ; HTTP80 uniquement; secrets dans user_data/state; SMTP non injecté.
- Manque : BUG B03: réservation Guest impossible sur bootstrap vierge faute SMTP; HTTPS/secrets/observabilité, ASG et packaging prod; validate/plan non exécutés.
- Intervention : Corriger cloud-init-app.sh.tftpl/app.tf/variables.tf: secret references, SMTP et URL publique, NODE_ENV production et HTTPS ACM, cookies Secure, trusted proxy, build prod, migrations une fois, monitoring. terraform fmt/validate/plan uniquement après configuration, jamais apply pendant audit.
- Acceptation : Déploiement vérifié; erreur claire avant exposition; OTP accessible.
- Test valide : Reconstruire sur lab avec secrets gérés et HTTPS. Test invalide : Démarrage sans SMTP ou migration 043.

## UML-01 — Cas d’utilisation fidèles (P3)
- Existant : N/A ; N/A.
- Manque : Serveur manquant dans diagramme évolution; vérification téléphone trompeuse; ajouter approbation, TPE physique, code table; rôle admin à arbitrer.
- Intervention : Mettre à jour docs/evolution-20261204/uml/01-cas-utilisation.puml et docs/Soutenance_L5/cas_utilisation.puml après accord; intégrer USE_CASE_PROPOSED.puml, différencier SMS/identité futurs; ajouter serveur, approbation, code table; vérifier diagramme classes à partir du schéma 043.
- Acceptation : Cas réels distingués des extensions futures.
- Test valide : Comparer acteurs et endpoints. Test invalide : Présenter SMS/identité ou paiement bancaire comme existants.
