# 049 — Security Groups : règles et transition

Les IDs des groupes `alb`, `app`, `nat`, `db`, `elasticache`, `ssm_endpoints` sont préservés dans le code. Les règles ALB/App deviennent des ressources standalone pour éviter les cycles. NAT/RDS/Redis/SSM gardent les règles inline. Attention : omettre ingress/egress inline ne garantit pas le retrait des anciennes règles. Une migration d'état et une réconciliation explicite sont nécessaires dans un compte existant. Aucun import/revoke/apply n'a été exécuté.

| Source | Destination | Protocole/port | Avant | Cible 049 |
|---|---|---|---|---|
| CIDR client | SG ALB | TCP 80/443 | autorisé | identique, 80 redirection |
| SG ALB | SG App | TCP 8080 | CIDR VPC | SG App seulement |
| SG ALB | RDS/Redis | autres | non requis | aucun |
| SG App | SG RDS | TCP 3306 | sortie générale | SG RDS uniquement |
| SG App | SG Redis | TCP 6379 | sortie générale | si Redis activé |
| SG App | SG SSM | TCP 443 | sortie générale | si endpoints activés |
| SG App | Internet via NAT | TCP 443, 80 optionnel, 587 ou 465 | tous | ports nécessaires |
| Subnets app | SG NAT | mêmes ports | tous | CIDR applicatifs et ports nécessaires |
| SG NAT | Internet | mêmes ports | tous | ports nécessaires |
| IP admin /32 | SG NAT | TCP 22 | récupération | option explicite, après validation SSM désactiver |
| SG NAT | SG App | TCP 22 | VPC | uniquement récupération |
| SG App | RDS/Redis | autres | sortie générale | non autorisé |
| RDS/Redis/SSM | sortie initiée | aucun par défaut | VPC général | supprimée, réponses stateful |

HTTPS externe inclut S3, SSM, dépôts et services AWS. SG ne filtre pas par domaine. Les CIDR des subnets applicatifs sont conservés pour les flux NAT transitant par une middlebox. Les endpoints SSM coûtent en supplément. NAT Gateway optionnelle existante. RDS/Redis : vérifier les besoins spécifiques de réplication/exports avant activation de configurations non testées.

## Déploiement existant (opérateur autorisé uniquement)
1. Vérifier compte, région, workspace, backend. Sauvegarder le state (`terraform state pull` dans un fichier PRIVÉ, protégé; ne jamais l'envoyer). Identifier les SG avec `terraform state show aws_security_group.alb`, `terraform state show aws_security_group.app` et `aws ec2 describe-security-group-rules --filters Name=group-id,Values=sg-ID --region us-east-1`. Noter les identifiants `sgr-...` et règles exactes. Garder un accès administratif fonctionnel.
2. Importer les règles existantes strictement identiques aux nouvelles ressources, après autorisation de modification du state (exemples, remplacer les IDs) : `terraform import aws_vpc_security_group_ingress_rule.alb_http sgr-ID`, `terraform import aws_vpc_security_group_ingress_rule.alb_https sgr-ID`, `terraform import aws_vpc_security_group_ingress_rule.app_alb sgr-ID`. Faire de même pour toute autre règle déjà identique; ne pas importer la règle CIDR VPC comme une règle de référence SG. Attention au quoting PowerShell pour les index `app_external["443"]` et `app_redis[0]`. Ne jamais gérer une règle inline et standalone simultanément. Vérifier les règles avec le provider réel et le plan; si conflit de gestion, interrompre et préparer la transition adaptée à cet état.
3. Planifier les règles nouvelles/restrictives, sans retirer de flux nécessaires avant vérification. Aucun remplacement SG/RDS/S3 non justifié. Autorisation obligatoire avant application. Sur un lab neuf, pas d'import.
4. Après application autorisée, tester SSM, ALB, health checks, RDS, Redis, Gmail et dépendances. Les anciennes règles larges devenues orphelines doivent être explicitement réconciliées avec les ressources d'état et révoquées par leur ID exact après preuve que les nouvelles règles fonctionnent. Ne pas révoquer globalement un SG. Vérifier le résultat avec describe-security-group-rules. Tant que ces anciennes règles restent présentes, ne pas annoncer un durcissement complet.
5. Désactiver la récupération SSH seulement après accès SSM validé (`enable_ssh_recovery=false`). Si échec, utiliser le chemin administratif conservé et restaurer la règle ciblée avec autorisation. Ne jamais ouvrir MySQL au public.

Aucun Terraform validate/plan ou test réseau réel n'a pu être exécuté dans l'environnement de correction 049. Vérifier la documentation du provider correspondant au lockfile et utiliser le guide de déploiement.
