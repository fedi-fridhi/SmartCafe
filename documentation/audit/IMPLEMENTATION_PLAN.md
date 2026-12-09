# Plan restant — V30 / 048

1. **P0 :** sauvegarder, appliquer et vérifier 048 sur une base MySQL 8 jetable ; réinstaller proprement les dépendances natives sur l'OS cible ; tests E2E, concurrence, auth epoch, quota, doubles paiements et régression du reset. Corriger les résultats échoués avant migration de la base de démonstration.
2. **P1 :** Gmail réel, flux Guest/Client/Serveur/Barista/Gérant, idempotence réservations, SMS si requis, notifications Guest complètes, réclamations et comptabilité.
3. **P2 :** build Nitro Linux, Terraform fmt/init/validate/plan en environnement autorisé, secrets externes, TLS RDS, Redis distribué, deux cibles ASG, monitoring et restauration. Revue coûts et remplacement avant tout apply (interdit pendant cette intervention).
4. **P3 :** vérifier diagrammes et retirer rôle Admin uniquement après inventaire et décision ; nettoyage ciblé par références et tests ; répétition soutenance.

Aucune phase n'est déclarée totalement terminée sur la seule compilation.


---

## Annexe historique — état constaté à la migration 043 (ne pas confondre avec 048)

# Plan de correction soumis à autorisation

Aucun changement applicatif ou Terraform pendant l’audit. Procéder par petits commits revus sur une branche dédiée, sans push automatique. Sauvegarde locale privée et base de test séparée avant toute migration. Les phases sont des dépendances, pas des engagements de durée.

| Phase | Priorité | Tâches | Sortie / preuve |
|---|---|---|---|
| 0 | P0 | Figer SHA de la version réellement installée; sauvegarde; vérifier schéma et migrations 039–043; restaurer sur MySQL 8 isolé; réparer dépendances Linux/Windows par installation reproductible | Schéma et tests exécutables, aucun secret |
| 1 | P0 | Reproduire PAY-03; corriger B01 révocation sockets; vérifier permissions et double paiement; renforcer quotas Guest multi-instance (AUTH-04); vérifier concurrence stocks et approbations | Deux sessions, tests DB et RBAC, absence doublons |
| 2 | P0 | Corriger B03 préflight SMTP/HTTPS/secrets, migrations atomiques, proxy; vérifier RDS restore | Configuration validée et aucun secret dans user_data public ou Git |
| 3 | P1 | AUTH-01/02, RES-01/02/03 idempotence et règles; définir SMS/identité (AUTH-03) puis implémenter si exigé; NOT-01..05 et Guest historique, REC-01 | OTP, concurrence, E2E Guest/Client/Staff, accès propriétaire |
| 4 | P1 | STAT-01 marge brute vs cash, corrections B02; PAY-02 précision monétaire et reçus; vérifier PAY-01 | Fixtures finances couvrant jours et remboursements |
| 5 | P2 | Redis live, ALB/NAT/ASG, SSM, sauvegarde RDS, métriques CloudWatch et logs; dimensionner selon budget | validate/plan revus, lab uniquement après autorisation |
| 6 | P3 | UML, README, schéma et guide de démo exacts; rôle Admin à arbitrer | Documentation cohérente, preuves annexées |

## Portes de validation
1. Les tests directs ne remplacent pas les E2E; exécuter avec MySQL8 temporaire avant de toucher smartcafe_db.
2. Contrôler le rôle gérant/serveur/barista/client et Guest dans des sessions isolées; administrateur historique traité explicitement.
3. Pour AWS: pas d’apply/destroy pendant audit; aucune création d’infrastructure sans accord séparé et revue des coûts.
4. Chaque correction: preuve, test avant/après, migration additive si nécessaire, restauration testée, rapport actualisé. Ne jamais désactiver OTP, RBAC, CORS, FK ou contraintes pour réussir les tests.
