# SMARTCAFÉ — SCRUM, PRODUCT BACKLOG ET SPRINTS

**Document de préparation de soutenance, à compléter par le groupe.** Ne pas inventer les rôles réellement occupés ni les sprints terminés : les remplir en réunion.

## Rôles Scrum

| Rôle | Nom à renseigner | Responsabilités |
|---|---|---|
| Product Owner | [NOM À CONFIRMER] | Priorités, critères d'acceptation, valeur métier |
| Scrum Master | [NOM À CONFIRMER] | Cérémonies, suivi, résolution des blocages |
| Développement frontend | [NOM] | React/TanStack, UX client et gérant |
| Développement backend | [NOM] | NestJS, API REST et sécurité |
| Infrastructure & QA | [NOM] | Terraform AWS, RDS, S3 et démonstration de tests |

## Product Backlog (estimations proposées, à voter par l'équipe)

| ID | User Story | Priorité | Story Points proposés | Acceptation (test observable) | État constaté dans les sources |
|---|---|---|---:|---|---|
| US01 | En tant que visiteur je consulte le menu avec photo et prix | P1 | 3 | GET /api/products + photos visibles | Code présent ; test navigateur à refaire |
| US02 | En tant que visiteur je réserve une table disponible | P1 | 5 | Pas de doublon, statut récupérable par code | Code présent ; test conflit nécessaire |
| US03 | En tant que client/visiteur je commande une boisson | P1 | 5 | Commande persistée avec vrai total | Code présent ; test MySQL nécessaire |
| US04 | En tant que Barista je passe la commande à Prête | P1 | 3 | Statut visible côté serveur | Code présent ; test multi-écrans nécessaire |
| US05 | En tant que serveur je marque Servie et j'encaisse | P1 | 5 | Reçu et somme en MySQL | Code présent ; test paiement nécessaire |
| US06 | En tant que gérant je gère produits, tables et réservations | P1 | 8 | CRUD autorisé et conflits empêchés | Code présent ; test rôles nécessaire |
| US07 | En tant que client je consulte et dépense mes points | P2 | 5 | Débit/crédit cohérent dans loyalty_* | Code présent ; validation nécessaire |
| US08 | En tant qu'équipe je déploie via Terraform | P1 | 8 | Plan, apply, app disponible | L3 testé auparavant, L5 non exécuté ici |
| US09 | En tant qu'administrateur je sauvegarde et restaure RDS | P1 | 5 | Nouvelle RDS restaurée, même donnée témoin | Script proposé ; preuve AWS à réaliser |
| US10 | En tant que gérant j'importe des photos dans S3 privé | P1 | 5 | Photo visible S3 et catalogue | Code L5 ajouté ; test EC2 IAM nécessaire |
| US11 | En tant qu'équipe je reconstruis AWS depuis zéro | P1 | 8 | Destroy/reapply + réimport SQL de test | Procédure documentée ; preuve à réaliser |

## Proposition de sprints (ne pas annoncer ces états comme réalisés sans preuve)

- Sprint 1 : comptes, produits, tables, UI ; **code existant**.
- Sprint 2 : réservations, commandes, rôles, fidélité ; **code existant**.
- Sprint 3 : Terraform L3 et vérifications initiales ; **progrès L3 antérieur**.
- Sprint 4 : L5 : RDS privé, S3, snapshots, reconstruction ; **fichiers préparés, exécution et preuves à produire**.

## Preuves Scrum

Captures du backlog choisi (Trello/Jira/GitHub Projects ou tableau), dates de sprints réellement tenus, affectations des membres, stand-ups/rétrospectives, tickets terminés, commits et critères d'acceptation. Sans ces preuves, parler de « plan Scrum » plutôt que de « Scrum appliqué ».

## Exemple de Definition of Done

Code relu, build réussi, cas fonctionnel démontré, API vérifiée, données persistantes, rôles testés, doc mise à jour, evidence archivée.
