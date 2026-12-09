# Corrections candidates et risques — V30 / 048

B01 : `backend/src/live/live-auth.ts`, `socket.service.ts`, guards et `users.session_version`. Le test réel de transport Socket.IO (dépôt utilisateur simulé) vérifie déconnexion lors de modification de la version. Pas d'émission privée de données ; délai maximal nominal 15 s + durée du contrôle DB. Révocation instantanée inter-instance non prouvée.

B02 : `backend/src/orders/table-performance.ts`, `frontendcafe/src/components/shared/TablePerformance.tsx`. Les ventes et coûts sont reconnus au règlement complet ; les encaissements partiels restent dans leur colonne. Les remboursements diminuent les ventes à la date d'enregistrement, sans coût réintégré pour consommation effectuée. SQL vérifié par contrat simulé, pas exécuté sur MySQL. Les ventes historiques sans paiement traçable et les coûts inconnus nécessitent rapprochement.

B03 : `terraform-l5/cloud-init-app.sh.tftpl`, `app.tf`, `backend/scripts/write-runtime-env.mjs`. Le bootstrap ne reçoit plus les secrets applicatifs via templatefile, exige une configuration SSM, construit Nitro et ne restaure/migre plus la base. Tests de génération dotenv et syntaxe Bash réussis. Terraform/AWS, DNS et build production non validés. Le state des ressources RDS/Redis reste sensible ; rotation des secrets historiques à décider.

PAY-03 : risque de snapshot obsolète traité dans `frontendcafe/src/routes/serveur.tsx` et `lib/payment-money.ts`. En cas de changement du solde ou statut, la fenêtre est fermée et exige relecture. Le test de comparaison passe ; pas de reproduction de l'incident original sur navigateur.

Les erreurs MySQL 1205 sur le PC de l'utilisateur peuvent être provoquées par une transaction Workbench laissée ouverte. Aucun verrou du PC n'a été modifié ; ne pas augmenter aveuglément les timeouts.


---

## Annexe historique — état constaté à la migration 043 (ne pas confondre avec 048)

# Rapport de bugs et risques — lecture seule

## B01 — P0 — Sessions Socket.IO non revalidées après changement d’autorisation (défaut statique)
- Preuve : `backend/src/live/socket.service.ts:63–78`. Handshake vérifie utilisateur actif, e-mail et OTP; rooms fixées selon rôle. Le timer de 15 s ne vérifie ensuite que `isRevoked` pour JWT (et cookie approval), pas le rôle, compte actif, e-mail ou vérification. Pour Guest booking/order, le timer ne revalide pas la session; expiration fixe 1 h.
- Reproduction à faire : connecter un Barista, puis le désactiver ou changer son rôle sans logout; déclencher `order.created` sur un autre client; observer l’ancienne socket. Pour Guest, quitter le suivi depuis un autre onglet puis observer la connexion déjà ouverte.
- Résultat déduit du code : la room précédente subsiste tant que la socket n’est pas déconnectée ou le JWT révoqué. Les événements actuels sont des signaux sans payload métier (`:129`), ce qui limite la fuite mais ne justifie pas la room obsolète. Aucune exfiltration de contenu privé démontrée.
- Attendu : déconnexion/revalidation immédiate ou bornée lors de désactivation/révocation, changement de rôle et claim de réservation; REST reste protégé.
- Correction : revalider l’utilisateur et les scopes Guest/rooms, publier une invalidation distribuée, tester les mutations d’autorisation et le retour réseau. Aucun code modifié.

## B02 — P1 — Marge par période incohérente (contre-exemple déterministe)
- `backend/src/orders/table-performance.ts:21–33,41–50`. Recettes = paiements moins remboursements dans la période; coûts = commandes intégralement réglées avec dernier versement dans la période; count orders sans exclusion annulee.
- Reproduction sur DB isolée à effectuer : commande 20 DT, coût historique 8 DT; 10 DT encaissés J1, 10 DT J2. Interroger /api/orders/table-performance sur chaque jour. Pour J1, le SQL exclut la commande de settled, mais compte 10 DT de recette; affiche coût 0, marge 10. J2 compte 10 de recette et coût 8, marge 2. Ce mélange des bases de reconnaissance n’est pas une marge brute de ventes cohérente. Annulations sont comptées dans le volume orders, y compris lorsqu'aucune vente n'a eu lieu. Une période de remboursement peut produire une marge non comparable.
- Résultat attendu : encaissements séparés de marge des ventes, base temporelle documentée, coût inconnu = inconnu, exclusions et remboursements explicités. Charges fixes absentes: pas de bénéfice net.
- Correction : définir métriques et cohérence des périodes, fixtures réelles avec coûts historiques, remboursements, remises, paiement fractionné; aucune exécution SQL réelle dans cet audit.

## B03 — P0 avant déploiement — Réservation Guest bloquée sur bootstrap AWS vierge (défaut de configuration)
- `terraform-l5/cloud-init-app.sh.tftpl:70–84` écrit .env sans SMTP_ENABLED/HOST/PORT/FROM/USER/PASSWORD, MAIL_OUTBOX_SECRET ni PUBLIC_APP_URL. `backend/src/reservations/guest-verification.service.ts:11,18–20` exige OTP hors test et retourne 503 si SMTP non activé. `backend/src/email/email.service.ts:71–84` ne crée pas de transport sans activation.
- Reproduction : reconstruire une instance en lab autorisé à partir du template non personnalisé, requête POST /api/reservations/guest/email/request. Résultat déduit : 503; avec configuration SMTP externe éventuellement fournie manuellement, résultat différent. Aucun déploiement réalisé ici.
- Attendu : config complète provenant d’un gestionnaire de secrets et préflight, code OTP envoyé, URL correcte, HTTPS. Le template initialise NODE_ENV=development et écoute ALB HTTP seul (`app.tf:21–28`), donc cookies Secure non garantis et informations transportées sans TLS côté navigateur. Secrets DB/JWT dans user_data/state par conception lab (`:64–69`).
- Correction : paramètres secrets via SSM/Secrets Manager autorisé, bootstrap de prod, TLS, trusted proxy, migration verrouillée, test de reconstruction sans données réelles.

## B04 — P0 — Reset/solde après paiement : RISQUE, incident non reproduit
- `frontendcafe/src/routes/serveur.tsx:52–59,78–103` conserve une copie `paymentOrder`; refresh remplace orders mais ne réconcilie pas paymentOrder en cas d’erreur. En cas de règlement concurrent ou réponse perdue, le modal peut afficher un ancien restant. `menu.tsx:78` vide déjà le panier au moment de création, pas après paiement. `orders.service.ts:418–465` gère le solde et l’idempotence; `tables.service.ts:96–116` nécessite départ explicite et nettoyage, ce n’est pas un bug de laisser la table occupée après paiement.
- Reproduction requise : navigateur serveur A ouvre paiement; B règle en partie; A rafraîchit ou soumet; simuler réponse HTTP perdue après commit, retenter avec même clé. Capturer status/remaining et SELECT payment_records dans DB de test. Aucun résultat E2E observé aujourd’hui; ne pas attribuer le bug utilisateur à cette hypothèse sans preuve.
- Attendu : recharger le snapshot, annuler modal si soldé, afficher reste serveur, ne pas doubler, maintenir occupation jusqu’au départ. Tests de non-régression avant correction.

## B05 — P1 — Réclamations : statut rejeté absent et transitions non contraintes (écart métier)
- `backend/src/complaints/complaints.controller.ts:32,108–121` autorise OPEN/IN_PROGRESS/RESOLVED/CLOSED; pas de REJECTED distinct. Met à jour tout statut permis sans matrice de transitions; résolution requiert réponse. `CLOSED` peut être un état générique et n’est pas nécessairement un rejet.
- Reproduction statique : envoyer PATCH /complaints/:id avec REJECTED → validation DTO refuse; un gérant peut remettre RESOLVED en OPEN sans règle explicite. Exécution MySQL non faite.
- Attendu : décider si CLOSED représente rejet ou ajouter REJECTED, motif, transitions documentées et notification. Test ownership, traitement et réouverture selon politique.

## Autres risques non certifiés comme bugs
- Quotas Guest Map en mémoire par processus : contournement par répartition de requêtes; SMTP quotas DB existent mais pas limite globale des réservations actives d’un acteur multi-adresses.
- Notification de reçu cible order.id, pas paymentId; à tester pour plusieurs versements.
- Lecture des notifications d’équipe partagée via readAt; peut être volontaire, à clarifier.
- DDL migrations simultanées lors d’un futur ASG; restore d’un dump contenant DROP interdit hors base vierge. Pas de preuve de schéma réel 043.
- Aucune preuve de secrets exposés dans Git distant; ne pas rendre public sans scan historique et rotation si fuite. Pas de scan de valeurs sensibles dans ce rapport.
