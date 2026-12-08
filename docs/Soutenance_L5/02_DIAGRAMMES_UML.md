# SmartCafé — diagrammes UML

Les fichiers `.puml` de ce dossier sont basés sur les modules/entités réels de SmartCafé V20, mis à jour pour inclure S3. Pour les éditer : extension PlantUML dans VS Code ou https://www.plantuml.com/plantuml/uml/ (ne pas y soumettre de données privées).

- `cas_utilisation.puml` — acteurs visiteur, client, barista, serveur, gérant, infrastructure.
- `classes.puml` — utilisateurs, commandes, articles, tables, réservations, paiements, points et récompenses.

Le Barista et le Serveur peuvent partager le rôle technique `serveur` dans la V20 : ce sont deux fonctions d'interface, pas nécessairement deux rôles JWT distincts. Le préciser à l'oral.
