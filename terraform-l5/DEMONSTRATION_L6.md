# Démonstration L6 — preuves à obtenir

Depuis terraform-l5, après installation et AWS Academy actif :

1. `terraform validate`, `terraform plan` (vérifier absence de remplacement/suppression RDS et buckets), puis `terraform apply` avec confirmation manuelle. Application HTTP existante, remplacement EC2 app attendu suite à user_data. Le contrôleur de disponibilité HTTP puis le contrôle de livraison de logs doivent réussir. Ne pas faire destroy pour dépanner.
2. `terraform output -raw application_url` puis tester les rôles Gérant/Client/Guest/Serveur/Barista, commandes, réservations, images et notifications avec des données fictives. Tester depuis un appareil/IP autorisé; vérifier absence de redirection HTTPS.
3. CloudWatch > Log groups, ouvrir les groupes `/smartcafe-l5/l6/backend`, `/frontend`, `/nginx/access`, `/system` et `/bootstrap` (préfixe configuré dynamique). Montrer des événements réels et l'ID de flux EC2. Le groupe d'erreurs Nginx peut être vide si aucun incident; ne pas le présenter comme alimenté sans événement. Pour diagnostics détaillés, journalctl local via SSM; ne pas publier des journaux bruts sensibles.
4. CloudWatch > Dashboards > SmartCafe-L6-Operations : afficher métriques et alarmes; rafraîchir modérément (requêtes Logs Insights facturables). État normal OK attendu après collecte initiale.
5. Ouvrir les alarmes AWS CloudWatch dans le navigateur, puis effectuer les tests ci-dessous depuis deux terminaux (ou séquentiellement). Ne pas exécuter les tests en production ou pendant des transactions réelles.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\08-test-alarme-app.ps1 -Run
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\09-test-alarme-cpu.ps1 -Run
```

Application : Nginx est arrêté seulement après armement du timer de récupération (420 s), métrique réelle HealthyHostCount, l'état doit devenir ALARM puis OK; redémarrage en finally et timer distant. CPU : charge contrôlée du cgroup avec RuntimeMaxSec=360 s et arrêt explicite; retour à OK et HTTP contrôlés. Délai métriques/évaluation variable (plusieurs minutes), donc faire une répétition. Si un état n'arrive pas à temps, ne pas prétendre test réussi. Ne jamais forcer l'état d'une alarme.

Si monitoring détaillé indisponible, utiliser la deuxième alarme fondée sur les vrais statuts Nginx 503 d'un endpoint local de test (port 18080 loopback uniquement, ne traverse pas ALB et ne perturbe pas le métier):

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\09b-test-alarme-http.ps1 -Run
```

Elle démontre aussi Logs → metric filter → alarm. Le test génère 8 réponses HTTP 503 contrôlées. Si elles tombent à cheval sur une minute, 8 réponses donnent toujours au moins 4 dans une minute de 60 secondes à cadence normale; la collecte peut être retardée. L'alarme stockage RDS est présentée sans remplir volontairement le disque.

6. Exécuter la vérification en lecture seule et le scan Git masqué:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\10-verifier-l6.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\07-audit-secrets.ps1
```

7. Captures: health HTTP, flux backend et system récents, dashboard avec métriques, historique d'état des deux alarmes (OK/ALARM/OK), règles SG entrant/sortant, métadonnée SSM SecureString (ne pas afficher la valeur), résultat Gitleaks redacted et manifeste nettoyage. Ne pas inclure state, secrets, tokens, données clients ou IP privées/publices si non nécessaires. Capturer avant destroy, car les groupes logs et dashboard gérés seront supprimés.
8. Avant `terraform destroy`, vérifier les données S3 et snapshot final, l'état du lab et la liste du plan de destruction. Confirmer manuellement; ne pas supprimer les buckets externes ni SSM. Après destroy vérifier les snapshots et les buckets (sans exposer de données) et `terraform state list` vide. Le nouveau DNS peut changer lors d'un prochain apply.
