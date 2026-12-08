# SMARTCAFÉ — DISCOURS SIMPLE, CHRONOMÉTRÉ (15 MINUTES)

**À utiliser devant le professeur.** Cinq intervenants sont prévus. Pour un autre nombre, répartir les mêmes séquences entre tous les membres. Les noms Scrum et les sprints doivent être remplacés par les données réelles de votre groupe. Ne pas dire « nous avons déployé » si les preuves AWS n'existent pas.

## Membre 1 — 00:00–03:00 (3 minutes) — Introduction et Scrum

**00:00–00:35 — Diapos 1 et 2.**
« Bonjour Monsieur. Aujourd'hui, nous allons présenter SmartCafé. Notre projet est une application web pour gérer un café. Le visiteur peut voir les produits, réserver une table et commander. Le personnel peut préparer, servir et encaisser. Nous allons montrer quatre éléments : Scrum, les diagrammes, la vraie application et l'infrastructure AWS avec Terraform. »

**00:35–01:25 — Diapo 3.**
« Nous avons organisé le projet avec Scrum. Notre Product Owner est [NOM], notre Scrum Master est [NOM], et les développeurs sont [NOMS]. Le Product Owner définit les besoins, le Scrum Master facilite le travail, et les développeurs construisent et testent la solution. »

**01:25–02:15 — Diapo 4.**
« Voici notre Product Backlog. Une User Story explique un besoin du point de vue d'un utilisateur. Par exemple : “En tant que visiteur, je veux réserver une table.” Nous donnons une priorité : haute ou moyenne. Nous avons proposé des estimations en story points, comme 3, 5 ou 8 ; ces estimations doivent correspondre au backlog validé par notre équipe. Nos priorités sont les commandes, les réservations, le paiement et la gestion du café. »

**02:15–03:00 — Diapo 5.**
« Voici l'état de nos sprints. Sprint 1 : [FONCTIONS TERMINÉES + DATE]. Sprint 2 : [FONCTIONS TERMINÉES + DATE]. Sprint 3 : [FONCTIONS TERMINÉES + DATE]. Nous distinguons le code écrit, les fonctions testées et le déploiement AWS : ce n'est pas la même chose. Je passe la parole à mon collègue pour la conception. »

## Membre 2 — 03:00–05:30 (2 minutes 30) — UML

**03:00–04:10 — Diapo 6.**
« Voici le diagramme de cas d'utilisation. Il répond à la question : qui fait quoi ? Le visiteur consulte le menu, réserve et passe une commande. Le client connecté retrouve ses commandes et ses points. Le Barista reçoit les commandes et indique quand elles sont prêtes. Le Serveur marque la commande servie et encaisse. Le Gérant gère les produits, les tables et les réservations. Les rôles ont donc des responsabilités différentes. »

**04:10–05:30 — Diapo 7.**
« Le diagramme de classes montre comment les informations sont organisées. Un utilisateur est lié à ses commandes. Une commande contient des articles. Chaque article correspond à un produit. Une réservation concerne une table du café. Les paiements sont liés aux commandes et les points de fidélité aux clients. Dans notre backend, ces objets sont représentés par des entités TypeORM et enregistrés dans MySQL. Maintenant, nous allons montrer l'application réelle, pas une maquette. »

## Membre 3 — 05:30–08:30 (3 minutes) — Démonstration Client/Visiteur

**05:30–06:20 — Menu.**
« Ici, c'est le vrai site SmartCafé. Je consulte les produits, leurs photos et leurs prix. Ces données viennent de notre backend NestJS et de MySQL. »
[EN DIRECT : ouvrir menu ; cliquer sur un produit ; montrer prix]

**06:20–07:15 — Réservation.**
« Je réserve une table en indiquant la date, l'heure et mon nom complet. Après validation, le site me donne un code privé court. Pour retrouver la réservation, je saisis simplement mon nom complet et mon code privé. »
[EN DIRECT : créer réservation TEST, copier code, ouvrir le suivi et vérifier le statut]

**07:15–08:30 — Commande.**
« Je choisis un café et je valide la commande. L'application affiche un code de suivi. Le visiteur retrouve ensuite la commande avec son nom complet et ce code. Le suivi a quatre étapes : reçue, en préparation, prête et servie. »
[EN DIRECT : créer commande et afficher la page de suivi]

## Membre 4 — 08:30–11:00 (2 minutes 30) — Démonstration Équipe

**08:30–09:15 — Barista.**
« Dans l'espace Barista, je vois la commande qui vient d'arriver. Je la passe en préparation, puis en prête. Le Barista ne réalise pas l'encaissement. »
[EN DIRECT : changer les deux statuts]

**09:15–10:05 — Serveur.**
« Le Serveur voit les commandes prêtes et les marque servies. Pour un café à 3,70 dinars, si le client donne 5 dinars, notre caisse calcule 1,30 dinar de monnaie. Nous utilisons une fenêtre intégrée à SmartCafé, adaptée aussi au téléphone. »
[EN DIRECT : servir, ouvrir pop-up caisse, payer un ordre de test]

**10:05–11:00 — Gérant.**
« Le Gérant gère les produits, les réservations, les tables et les recettes. Le client peut aussi consulter ses points de fidélité. Nous montrons ici une modification réellement enregistrée dans MySQL. »
[EN DIRECT : modifier un produit de test ou confirmer une réservation]

## Membre 5 — 11:00–15:00 (4 minutes) — Terraform et AWS L5

**11:00–11:45 — Diapos 9–10, Terraform.**
« Pour ne pas créer chaque ressource manuellement, nous utilisons Terraform, un outil d'Infrastructure as Code. Notre ancien travail était le L3 : réseau et EC2 de démonstration. Le nouveau code prépare le L5. Terraform permet de décrire le VPC, les sous-réseaux, le Load Balancer, l'EC2, RDS et S3. Les commandes principales sont init, validate, plan et apply. »
[MONTRER : vrais fichiers `.tf`, puis plan / output datés SI DISPONIBLES]

**11:45–12:40 — Diapo 11, segmentation et RDS.**
« Nous avons trois zones réseau : publique pour le Load Balancer, privée pour l'application et privée pour la base MySQL. Le RDS n'est pas accessible publiquement et seul le Security Group de l'application peut accéder au port 3306. Les sauvegardes automatiques sont configurées dans Terraform. »
[MONTRER : RDS Public access No et backup retention, UNIQUEMENT SI CONFIGURÉS DANS AWS]

**12:40–13:30 — Diapo 11, restauration.**
« Pour prouver la restauration, nous prenons un snapshot puis créons une autre instance RDS depuis ce snapshot. Ensuite, nous lançons une requête SQL pour vérifier que les données sont présentes. Cela montre que les données peuvent être récupérées en cas de problème. »
[MONTRER : snapshot, instance restaurée, SELECT SQL — si non testé, dire “voici notre procédure, le test AWS reste à réaliser”]

**13:30–14:10 — Diapo 12, S3.**
« Nous avons intégré Amazon S3 pour stocker les photos des produits du café. L'usage réel que nous démontrons est l'importation d'une photo depuis l'espace Gérant, puis l'affichage de l'objet dans le bucket privé. »
[MONTRER : upload produit et objet S3. Ne pas montrer une capture de S3 seule comme preuve d'intégration]

**14:10–14:45 — Diapo 13, reconstruction.**
« Pour reconstruire notre infrastructure depuis zéro, nous préparons l'archive de l'application, lançons terraform init, plan puis apply, et vérifions le fonctionnement du site. Pour les anciennes données, une restauration RDS est nécessaire en plus de Terraform. »
[MONTRER : journaux réels d'une reconstruction SI DISPONIBLES]

**14:45–15:00 — Diapo 14, conclusion.**
« En conclusion, SmartCafé associe une application métier et une infrastructure décrite par le code. Merci pour votre attention. Nous sommes prêts pour vos questions. »

## RÈGLES IMPORTANTES
- Chronométrer une répétition avec chaque membre ; ne pas lire chaque phrase lentement si la démo prend plus de temps.
- Ne pas attendre la création d'un RDS en direct : préparer un journal daté et vérifier en direct la ressource existante.
- Les captures seules ne remplacent pas la démonstration applicative.
- Remplacer chaque [NOM] et [SPRINT] par la réalité avant de présenter.
- Ne jamais montrer `terraform.tfvars`, le secret JWT ou les mots de passe.
