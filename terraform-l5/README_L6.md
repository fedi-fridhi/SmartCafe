# SmartCafé V051 — L6 Monitoring, Logging, Security & Secrets

## Architecture
Internet (HTTP:80, IP autorisées) → ALB → EC2 privée Nginx:8080 → frontend/backend existants → RDS privée chiffrée et S3 externe. NAT instance permet les connexions sortantes requises. SSM récupère le SecureString runtime au démarrage, sans valeur dans user_data. Les API AWS utilisent TLS même si le site utilise HTTP. L6 ajoute uniquement des ressources CloudWatch et du bootstrap système.

## Installation et exploitation
Utiliser `INSTALLER_L6.ps1` à la racine du ZIP extrait, jamais les fichiers de l'ancienne archive HTTPS. L'installateur patche la version HTTP V050 réelle et vérifie `terraform validate`. Il ne fait aucun apply. Garder l'artefact applicatif HTTP courant; si le code applicatif change plus tard, utiliser `scripts/02-package-app.ps1` selon la procédure existante.

Pour ajouter des participants, renseigner leurs IPv4 /32 dans `zz-demo.auto.tfvars.json` (`demo_extra_cidrs`). `-KeepPublicHttp` conserve une exception publique déjà configurée, déconseillée hors test avec comptes fictifs. `-DisableDetailedMonitoring` désactive le monitoring CPU à 1 min si non autorisé; la troisième alarme HTTP 5xx reste disponible. Si un premier apply a déjà créé des ressources, modifier la variable `l6_detailed_monitoring` dans le JSON et revoir le plan plutôt que relancer l'installateur.

```powershell
terraform validate
terraform plan
terraform apply
# présentation, captures et vérifications
terraform destroy
```

Revoir le plan avant confirmation: RDS ne doit pas être remplacée pour L6; EC2 app sera normalement remplacée par changement de user_data (court arrêt); buckets, SSM, snapshots restent externes. Les groupes de logs et dashboard/alarms gérés par Terraform sont détruits avec l'infrastructure; exporter les preuves avant destruction. Rétention logs 7 jours configurable via `l6_log_retention_days`.

## Journalisation
Six groupes `/[project_prefix]/l6/` : backend, frontend, nginx/access, nginx/error, system, bootstrap. Flux distinct par instance. CloudWatch Agent lit des fichiers; l'exporter journald tourne comme service Linux, avec curseur persistant par boot et rotation locale. Pour éviter la fuite de données métier, les journaux applicatifs/système contiennent heure, service, priorité, catégorie/message statique autorisé issus des vrais événements. Les textes arbitraires restent locaux. Les accès Nginx contiennent méthode HTTP autorisée, statut, durée et heure, sans URL, query string, IP, corps, cookies ou jetons. Les erreurs Nginx via syslog sont classées. Le bootstrap est compressé et une précondition contrôle la limite EC2 user_data.

Installation automatique sur AL2023. Si la configuration de logging échoue, Nginx revient à sa configuration précédente et l'application peut poursuivre son démarrage; le contrôle Terraform des événements rend le problème L6 visible. Pas de création de rôle IAM. Vérifier que `LabInstanceProfile` permet logs:CreateLogStream, PutLogEvents, DescribeLogStreams, DescribeLogGroups (et autres permissions de l'agent), que l'utilisateur Terraform peut gérer groupes/alarms/dashboard, et que le compte peut lire les événements. Refus IAM = demander au responsable du Lab; ne pas contourner. Source AWS: https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/prerequisites.html et https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/manual-installation.html.

Requêtes Logs Insights, sélectionner les groupes concernés:
```
fields @timestamp, source, priority, event | filter priority <= 3 | sort @timestamp desc | limit 50
fields @timestamp, method, status, duration | filter status >= 400 | sort @timestamp desc | limit 50
stats count(*) as requests by status | sort status asc
fields @timestamp, source, event | sort @timestamp desc | limit 50
```
Pas de payload/URL pour protéger les utilisateurs. Pour investiguer précisément, SSM + journalctl sur instance, accès restreint. Ne pas publier logs bruts.

## Dashboard et alarmes
Dashboard SmartCafe-L6-Operations: disponibilité, requêtes, 4xx/5xx, latence, CPU EC2/RDS, connexions et espace RDS, état des alarmes et journaux filtrés. Alarmes: zéro cible saine 2 périodes de 60 s; CPU >=60% 2 périodes de 60 s (detailed monitoring); Nginx 5xx >=3/min via métrique de logs; espace RDS <2 Gio sur 2 périodes de 5 minutes. Tests réels et bornés dans `DEMONSTRATION_L6.md`. Pas de SNS nécessaire, pas de faux changement d'état. Coûts: ingestion et rétention des logs, alarmes, métrique custom/detailed monitoring, requêtes Insights; surveiller le budget Lab.

## Secrets et sécurité
Consulter `SECURITY_GROUPS_L6.md` et `AUDIT_NETTOYAGE.md`. L'architecture actuelle SSM SecureString `/smartcafe/production/runtime` reste intacte; ne jamais afficher la valeur. Installer Gitleaks 8.19+ depuis son site officiel https://github.com/gitleaks/gitleaks/releases ; `07-audit-secrets.ps1` réalise les scans locaux et écrit les preuves masquées dans l6-evidence (ignoré Git). Ne pas committer state/plans/.env ni partager archives qui les contiennent. Audit préliminaire ≠ validation finale. HTTP ne protège pas les mots de passe et sessions: environnement temporaire avec données fictives.

## Dépannage
- ExpiredToken : renouveler credentials AWS Academy, vérifier `aws sts get-caller-identity`.
- PermissionDenied : noter l'action AWS refusée, demander au Lab; ne pas élargir IAM arbitrairement.
- EC2 app healthy mais L6 log delivery échoue : vérifier via SSM `systemctl is-active amazon-cloudwatch-agent smartcafe-l6-journal` et agent log local en filtrant les données sensibles; vérifier IAM et sortie TCP443. Ne pas supprimer RDS pour dépanner.
- Redirection navigateur mise en cache : ouvrir nouvelle fenêtre privée en HTTP explicite; vérifier listener via `10-verifier-l6.ps1`.
- CPU détaillé refusé : désactiver `l6_detailed_monitoring`, plan/apply; utiliser l'alarme HTTP 5xx de test.
- Alarmes INSUFFICIENT_DATA : attendre des métriques réelles; ne pas forcer l'état.
- `terraform plan` prévoit RDS must be replaced : arrêter, revoir `data.tf`/storage_encrypted et state; ne pas accepter.

Voir `DEMONSTRATION_L6.md` pour les captures et le déroulé, `CHANGELOG_V051.md` pour les fichiers. Tous les résultats AWS doivent être constatés après déploiement; le patch n'est pas une preuve de réussite du Lab.
