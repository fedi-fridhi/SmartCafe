# AWS — étude sans déploiement

## Revue V29 du 8 décembre

Le VPC 10.20.0.0/16 a deux zones et six subnets. Le frontal ALB public cible Nginx sur le port 8080. Sa sonde exige désormais HTTP 200 sur le point de santé NestJS `/api`. Le trafic SQL rejoint RDS via le réseau privé. Le NAT unique sert à la sortie de l’application. Un deuxième ALB ajouterait une dépendance et un coût sans nouveau groupe de cibles à desservir.

Le profil étudiant actuel contient une EC2 applicative, une NAT Instance et une RDS Single-AZ. Terraform ne crée ni Launch Template, ni ASG, ni collecte des journaux applicatifs dans CloudWatch. L’ALB seul ne remplace pas une EC2 défaillante. Le mode actuel sert la démo en HTTP avec Vite et les services sous root. Avant une exposition publique durable, prévoir HTTPS avec ACM, un service applicatif sans privilèges et des secrets récupérés à l’exécution. Le state et les données de démarrage actuels sont sensibles.

Pour une démonstration de résilience autorisée, prévoir un Launch Template et un ASG de deux EC2 dans les subnets applicatifs, associé au target group avec health checks ELB et délai de démarrage. Préparer la base **une seule fois avant démarrage des réplicas**. Le verrou MySQL sérialise les migrations, tandis que la restauration initiale du dump dans cloud-init suppose toujours une seule instance. Partager la clé JWT, les images S3 et Redis pour Socket.IO. Les limites de fréquence en mémoire doivent être partagées avant d’augmenter le nombre de processus. Tester la perte d’une cible sous charge et la reconnexion du navigateur avant de conclure sur la disponibilité. Prévoir un groupe de logs à rétention courte et vérifier les permissions du LabRole. Le NAT unique, la RDS Single-AZ et un cache à un nœud restent des points de panne.

Le profil facultatif `enable_secure_elasticache=true` configure un nœud Redis privé avec TLS, authentification et chiffrement au repos. Les deux options Redis valent false par défaut. L’ancienne adresse Terraform du cluster est conservée. Activer les deux options facture deux caches et dirige l’application vers le cache TLS. Sur une installation existante, contrôler successivement le plan, les droits, le budget, la reconnexion et les événements entre deux processus. La suppression de l’ancien cluster demande une décision distincte. La modification du ZIP ou de la configuration de démarrage peut remplacer l’EC2 applicative (`user_data_replace_on_change`).

Les paramètres RDS demandent le chiffrement, une rétention de sauvegarde et un snapshot final. Les snapshots appartiennent au compte du lab. La reconstruction depuis un autre lab requiert un export accessible ou une copie autorisée et les buckets prérequis. Le packaging standard contient le schéma et les migrations. L’option explicite `-IncludePrivateRestore` ajoute le dump privé à l’archive de déploiement pour une restauration contrôlée. Garder cette archive hors Git.

## Option A recommandée pour le labo actuel : garder V25
Flux entrant : navigateur -> IGW -> ALB public :80 -> SG app/Nginx :8080 -> frontend React :5173 ou backend NestJS :3000 (boucle locale) -> RDS MySQL :3306. Les deux subnets data ne possèdent pas de route Internet par défaut. Flux sortant : EC2 privée -> route NAT Instance -> IGW -> npm, SMTP, S3/SSM (si autorisés). Aucun NAT ne remplace un ALB.

Un ALB interne supplémentaire n'est utile que si frontend et backend sont réellement séparés sur des instances/targets distincts, avec une API interne nécessitant son propre routage. Pour la V25 monolithique, Nginx et un ALB suffisent. Un load balancer ordinaire ne répartit pas automatiquement une route NAT. Un GWLB pour appliances réseau est une autre architecture, disproportionnée pour ce labo. La NAT reste point de panne unique; RDS Single-AZ et une app EC2 également. Le passage à deux EC2/ASG nécessitera IAM fonctionnel, gestion des événements partagés, migration et restauration sérialisées et vérification des sessions.

## Option B : NAT Gateway managée
Même trafic entrant (un ALB public) et même séparation app/RDS, mais sortie via NAT Gateway publique. Moins d'administration, capacité et disponibilité gérées au sein de l'AZ; NAT par AZ pour une architecture indépendante des pannes zonales. Demande coût et permissions supplémentaires. Pas de second ALB obligatoire dans les deux cas. Conserver 6 subnets pour isoler routage data.

### Estimation marginale indicative, us-east-1, 730 h/mois
- NAT EC2 t3.micro Linux : 0,0104 USD/h soit 7,59 USD/mois, hors EBS, IPv4, crédits CPU, trafic.
- NAT Gateway : exemple AWS ~0,045 USD/h soit 32,85 USD/mois par gateway/AZ, plus traitement des données (exemple 0,045 USD/GB), IPv4 et éventuels transferts. Deux NAT zonales ~65,70 USD/mois hors extras.
- ALB interne supplémentaire : base ~0,0225 USD/h soit 16,43 USD/mois, plus LCU. Aucun gain justifié pour V25.
- Amazon ElastiCache Redis (`cache.t3.micro`, `enable_elasticache = true`) : ~0,017 USD/h soit ~12,41 USD/mois en `us-east-1` (désactivé par défaut avec `enable_elasticache = false` pour respecter le budget étudiant). Déployé dans les subnets privés `app` avec Security Group restreint au port `6379` depuis le Security Group applicatif uniquement.
- Ces montants ne sont pas le total SmartCafé; RDS, EC2 app, ALB existant, stockage, snapshots, IPv4 et trafic en plus. Avec budget étudiant, détruire ressources horaires après séance; aucun achat/déploiement réalisé.

Sources officielles consultées le 04/12/2026 :
- https://docs.aws.amazon.com/vpc/latest/userguide/vpc-nat-comparison.html
- https://docs.aws.amazon.com/vpc/latest/userguide/create-a-vpc-with-private-subnets-and-nat-gateways-using-aws-cli.html
- https://aws.amazon.com/vpc/pricing/
- https://aws.amazon.com/elasticloadbalancing/pricing/
- https://aws.amazon.com/ec2/instance-types/t3/

## Session Manager : vérification avant fermeture SSH
1. Confirmer que `LabInstanceProfile` et son rôle contiennent les droits SSM (AmazonSSMManagedInstanceCore ou équivalent) et que l'utilisateur dispose de `ssm:StartSession`. Ne pas attacher de nouvelle politique sans autorisation du lab.
2. Sur l'instance applicative, vérifier `sudo systemctl status amazon-ssm-agent` et connectivité sortante TCP443 vers endpoints SSM/ssmmessages de la région. AL2023 peut disposer de l'agent préinstallé; vérifier avant installation. NAT existante fournit le chemin sortant; des interface endpoints payants ne sont pas requis tant que ce chemin fonctionne.
3. Depuis PowerShell : `$appId = terraform output -raw app_instance_id`; `aws ssm describe-instance-information --region us-east-1 --filters "Key=InstanceIds,Values=$appId"`; puis `aws ssm start-session --region us-east-1 --target $appId` (plugin CLI Session Manager requis). Console EC2 -> Connect -> Session Manager. Une session réussie est la preuve, pas simplement le statut EC2.
4. Seulement après réussite : rendre SSH public optionnel, puis retirer l'ingress TCP22 public NAT dans Terraform après validation du plan et vérifier la méthode d'administration du NAT. Journalisation CloudWatch/S3 éventuelle après accord coûts/IAM.

SSM non activé ni testé dans cette livraison; SSH actuel reste inchangé pour éviter un verrouillage d'accès. Sources : https://docs.aws.amazon.com/systems-manager/latest/userguide/session-manager-prerequisites.html et https://docs.aws.amazon.com/systems-manager/latest/userguide/session-manager-getting-started-instance-profile.html.
