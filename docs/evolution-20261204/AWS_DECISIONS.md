# AWS — étude sans déploiement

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
