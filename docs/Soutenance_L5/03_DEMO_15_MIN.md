# SmartCafé — démonstration notée de 15 minutes

## Intervenants (remplacer les noms si votre groupe diffère)

| Minutage | Intervenant | À montrer absolument |
|---|---|---|
| 00:00–03:00 | Membre 1 PO ou Scrum Master | problème, rôles Scrum, tableau backlog, sprints, preuves |
| 03:00–05:30 | Membre 2 | cas d'utilisation + classes (fichiers UML) |
| 05:30–08:30 | Membre 3 | menu et photo, réservation sans compte, nom+code, commande visiteur |
| 08:30–11:00 | Membre 4 | Barista: préparation→prête; Serveur: servie + paiement; Gérant: CRUD / fidélité |
| 11:00–15:00 | Membre 5 | Terraform plan/apply, RDS privé & backups, snapshot restore, vraie photo S3, reconstruction |

### Préparer les 3 scénarios AVANT le passage

1. Un compte Gérant, un compte Serveur, 2 produits et une table disponible.
2. Une réservation récente avec nom/code de test, une commande test impayée.
3. AWS: captures authentiques Terraform + console RDS + S3 + preuve restaurée. Éviter d'attendre 15+ min pendant `apply` et `restore`: préparer les ressources puis rejouer les commandes de lecture, montrer les logs datés.

### Séquence orale (phrases courtes)

- Scrum : « Nous avons priorisé les user stories avec les points, réparti les tâches et validé chaque fonctionnalité au moyen de critères d'acceptation. » (ne dire ceci que si le groupe a les preuves)
- UML : « Le client réserve ou commande. Le Barista prépare et rend la commande prête. Le Serveur assure la remise et l'encaissement. Le Gérant pilote l'établissement. »
- App : « Cette donnée n'est pas simulée : nous vérifions son enregistrement dans MySQL. » Vérifier en direct.
- L5 : « Terraform recrée le réseau segmenté, une EC2 applicative privée, RDS non public et deux buckets S3 privés. Nous avons activé les sauvegardes RDS. » (à dire au passé seulement après AWS apply réussi)
- Restauration : « Nous avons restauré un snapshot vers une instance distincte et vérifié le nombre de produits. » (uniquement après avoir réellement effectué la restauration)

## Checklist minimale de preuves (remplir avec captures authentiques)

- [ ] Scrum board avec dates et noms
- [ ] Diagrammes UML exportés
- [ ] CRUD Gérant réellement fonctionnel
- [ ] Réservation + commande, statuts et paiement démontrés
- [ ] Terraform `validate`, `plan`, `apply` datés
- [ ] RDS privé, backup retention >0
- [ ] Snapshot restauré et requête SQL
- [ ] S3 image importée depuis l'app
- [ ] Reconstruction Terraform plan/apply depuis zéro
- [ ] Nettoyage et coût vérifiés

## Risques

- Compte AWS Academy : crédits et IAM limités. Vérifier avant l'évaluation.
- L'installation des dépendances dans une EC2 privée dépend de l'instance NAT et de l'accès réseau.
- Terraform state contient des secrets : ne pas projeter ni publier tfvars/state.
- Le HTTP restreint par IP du prototype n'est pas un déploiement prêt pour une clientèle réelle.
