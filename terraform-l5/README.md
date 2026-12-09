# Déploiement V30 048 — configuration candidate, non déployée

Les instructions historiques ci-dessous ne doivent pas être exécutées sans revue. Profil Terraform actif : terraform-l5. Le profil économique conserve une seule EC2 et NAT Instance par défaut. L'ASG est optionnel (2 instances min/desired, max 3 par défaut). Ne désactivez l'ancienne instance qu'après validation des nouvelles cibles et revue d'un plan autorisé. NAT Gateway par AZ et Multi-AZ RDS sont des options payantes. Le cache TLS reste non certifié HA. Aucun deuxième ALB nécessaire pour NAT.

Prérequis : domaine HTTPS valide, certificat ACM dans la région ALB, permissions LabInstanceProfile pour SSM GetParameter (et KMS si nécessaire), S3, accès réseau à SSM, SMTP et dépendances. Créer hors Terraform un paramètre SecureString JSON contenant DB_PASSWORD, JWT_SECRET, MAIL_OUTBOX_SECRET, SMTP_HOST, SMTP_USER, SMTP_PASSWORD, SMTP_FROM ; SMTP_PORT/SMTP_SECURE optionnels, REDIS_URL rediss:// obligatoire avec ASG. Ne jamais commiter le contenu ni le passer en argument visible. Les secrets JWT/SMTP sont récupérés au démarrage ; le mot de passe RDS et le token Redis généré restent potentiellement dans l'état Terraform. Protéger l'état et les plans ; prévoir rotation des secrets anciennement transmis dans user_data. Ne pas prétendre que sensitive chiffre l'état.

Variables requises : public_app_url, acm_certificate_arn, runtime_parameter_name. Configurer DNS pour pointer vers l'ALB. ASG : enable_asg=true, enable_secure_elasticache=true, runtime Redis TLS configuré ; conserver enable_legacy_app=true jusqu'à validation et migration. Vérifier le coût et les permissions AWS Academy. RDS privé ; suppression protégée et Multi-AZ facultatif. Bootstrap : archive S3 privée, contrôle checksum, production Nitro Node, Nginx et systemd, /api/healthz vérifie l'accès DB. Les EC2 ne restaurent pas la base et n'exécutent pas les migrations. Préparer le schéma une fois depuis un accès d'administration autorisé, après sauvegarde et validation en base isolée. Ne pas publier l'application avant certificat et tests de sécurité.

Validation : `terraform fmt -check -recursive`, `terraform init -backend=false`, `terraform validate`. Le CLI Terraform était absent pendant cette intervention ; aucun plan, apply ou destroy exécuté. Un plan nécessite une session AWS autorisée et les variables réelles, et doit rester privé. Examiner tout remplacement de l'EC2, suppression d'objet S3, modification de route et protection RDS. Conserver hors Terraform une copie privée de l'ancien ZIP pour rollback. Tester SSM, HTTPS, deux cibles saines, Redis distribué et restauration. CloudWatch optionnel : dashboard/alarme ALB et RDS ; logs/agent et SNS restent à compléter.

---

# Documentation historique (à ne pas appliquer telle quelle)

# SmartCafé — L5 AWS avec Terraform (livrable exécutable, AWS non déployé ici)

## IMPORTANT

- Ce dossier **décrit et provisionne** VPC, ALB, EC2 application privée, **instance NAT** (moins chère qu'une NAT Gateway mais point unique de panne), RDS MySQL privée, sauvegardes automatiques et 2 buckets S3 privés. Il déploie l'app depuis l'archive créée localement.
- **Non exécuté sur le compte AWS Academy**. Les profils IAM disponibles, quotas et coûts varient. `terraform apply` peut être refusé par les permissions AWS Academy ; les preuves demandées au professeur doivent être capturées pendant une véritable exécution.
- Il s'agit d'un **prototype universitaire HTTP**, avec Vite dev server, base RDS Single-AZ et mots de passe présents dans **Terraform state et user-data**. Ne pas considérer comme un système prêt à être exposé publiquement. HTTPS/ACM, vrai runtime SSR production, secret manager et tests sécurité restent requis pour production.
- AWS Academy peut utiliser `LabInstanceProfile`/`LabRole`, vérifier avant. Ne crée pas de nouveaux IAM roles.
- Vérifier le budget avant `apply`: **ALB + 2 EC2 + RDS + snapshots + S3** peuvent dépasser les crédits du lab. La NAT instance peut créer des frais même hors séance.

## Architecture

```text
Internet (IP autorisée uniquement)
  |
  +--> ALB HTTP :80  [2 subnets publics, AZ 1 et AZ 2]
          |
          v
       EC2 APP :8080 (privé 10.20.11.0/24)
          |    \-> NAT instance publique --> Internet (npm/installation)
          |    \-> S3 privé (photos via IAM instance profile)
          v
       RDS MySQL :3306 (privé 10.20.21/24 + 10.20.22/24)
            publicly_accessible=false; backup_retention_period=1
```

Le groupe de sous-réseaux RDS couvre deux AZ mais l'instance reste **Single-AZ**, ce n'est pas une haute disponibilité Multi-AZ.

## Prérequis Windows

1. Terraform, AWS CLI, PowerShell, AWS Academy credentials temporaires actifs.
2. Clé privée EC2 locale (`.pem`) + Key Pair préexistant côté AWS.
3. Accès IAM `LabInstanceProfile` pour l'EC2 privée et droit S3 Put/Get sur les buckets générés.
4. Région `us-east-1` si c'est la région autorisée par votre lab.
5. Sauvegarder localement le projet MySQL et **ne jamais publier .env/.tfvars/.tfstate**.

## Commandes dans PowerShell depuis la racine SmartCafe

```powershell
aws configure list
powershell -File .\terraform-l5\scripts\01-preflight.ps1
powershell -File .\terraform-l5\scripts\02-package-app.ps1
cd terraform-l5
Copy-Item terraform.tfvars.example terraform.tfvars
# éditer terraform.tfvars : allowed_demo_cidr = 'VOTRE_IP_PUBLIQUE/32'; ssh_key_name
$env:TF_VAR_db_password = 'UneChaineAleatoire16CharsMin' # remplacer
$env:TF_VAR_jwt_secret = 'UneAutreValeurAleatoireLongue' # remplacer
terraform init
terraform fmt -check
terraform validate
terraform plan -out=smartcafe-l5.tfplan
terraform apply smartcafe-l5.tfplan
terraform output
```

La variable `allowed_demo_cidr` limite l'accès HTTP au navigateur de démonstration ; depuis un autre réseau/mobile il faut l'actualiser avec `terraform apply` (éviter d'ouvrir 0.0.0.0/0).

**AWS Academy credentials**: temporaires, recharger si expirées. Les variables TF_VAR_ sont sensibles et ne doivent pas être enregistrées dans un historique publié.

## Dépannage bootstrap (l'app ne répond pas immédiatement)

Le lancement installe Node, Bun, NestJS et les dépendances. Sur une EC2 privée, utiliser le NAT comme bastion SSH :

```powershell
terraform output nat_public_ip_for_ssh_bastion
terraform output private_app_ip
ssh -i "C:\chemin\LabKey.pem" -J ec2-user@IP_NAT ec2-user@IP_APP_PRIVEE
sudo tail -100 /var/log/smartcafe-bootstrap.log
sudo systemctl status smartcafe-api smartcafe-frontend nginx
sudo journalctl -u smartcafe-api -n 80
```

Pour ProxyJump, configurer les deux hôtes avec la clé privée SSH dans `~/.ssh/config` ; ne pas envoyer cette clé dans les artefacts. `t3.small` peut manquer de RAM lors de l'installation du frontend ; augmenter avec prudence ou compiler hors EC2.

L'app utilise ici le serveur Vite **de développement**, en HTTP, parce que le projet utilise TanStack Start et exige une adaptation dédiée pour SSR en production. Cela suffit pour un prototype de labo à accès IP restreint seulement, pas pour un service ouvert au public.

## Utilisation réelle du bucket S3

Dans le gérant, choisir `Importer une image` : l'API NestJS stocke le fichier dans S3 `products/<uuid>.jpg`, puis `GET /api/product-media/<uuid>.jpg` récupère l'image depuis S3 avec le profil IAM EC2. Le bucket **reste privé** et bloque l'accès public. Avant l'essai, vérifier l'autorisation S3 du rôle Academy sur ce bucket et que la nouvelle image est visible dans la console S3.

## RDS, sauvegarde et restauration (OBLIGATOIRE pour la note)

1. Vérifier `aws rds describe-db-instances --db-instance-identifier smartcafe-l5-mysql --region us-east-1` : `PubliclyAccessible=false` et `BackupRetentionPeriod>=1`.
2. Créer une donnée de test dans l'application (ex. un produit), puis lancer un snapshot manuel :

```powershell
aws rds create-db-snapshot --db-instance-identifier smartcafe-l5-mysql --db-snapshot-identifier smartcafe-preuve-YYYYMMDD --region us-east-1
aws rds wait db-snapshot-completed --db-snapshot-identifier smartcafe-preuve-YYYYMMDD --region us-east-1
powershell -File .\scripts\03-snapshot-restore.ps1 -SnapshotId smartcafe-preuve-YYYYMMDD
```

3. Le script **restaure dans une NOUVELLE instance** privée, sans toucher à la source ; connectez-vous depuis l'EC2 privée avec le nouveau RDS endpoint et vérifiez `SELECT COUNT(*) FROM products;` (puis la présence de la donnée témoin). **Cela n'est pas automatique, c'est une preuve à réaliser réellement.**
4. Détruire l'instance restaurée de démo après vérification :
`aws rds delete-db-instance --db-instance-identifier smartcafe-l5-restored-demo --skip-final-snapshot --region us-east-1`

Les sauvegardes RDS natives sont gérées par AWS : **elles ne sont pas dans votre bucket de photos S3**. Ne pas confondre ces deux usages.

## Reconstruction complète depuis zéro

**Séquence de preuve :** photographier état initial → `terraform plan/apply` → application accessible → RDS privé et backups → photo uploadée en S3 → snapshot/restauration test → `terraform destroy` après sauvegarde/export → vérifier ressources supprimées → reconstruire `terraform apply` à partir du même Terraform et importer une sauvegarde **sanitisée** pour rétablir des données de test. Le nouvel environnement recrée l'infrastructure et un schéma vide ; **les données historiques ne reviennent pas automatiquement** sans restauration/import explicite.

`force_destroy=false` sur les buckets S3 empêche volontairement la destruction tant qu'ils contiennent des fichiers : sauvegarder puis vider les buckets de démonstration avant destruction. RDS crée un snapshot final et son nom peut rester réservé : le supprimer/renommer après sauvegarde avant une reconstruction avec les mêmes noms. Ne pas détruire la base sans double sauvegarde validée.

## Captures obligatoires

- Terminal : `terraform validate`, `terraform plan`, `apply complete`, `terraform output`.
- VPC > Subnets / Route Tables et SG (public, app privé, DB privé).
- RDS > Connectivity & security : Publicly accessible No, DB subnet group, Security Group 3306 depuis SG app.
- RDS > Maintenance & backups : Backup retention et snapshot `available`.
- RDS instance restaurée : Status Available + requête SQL sur données restaurées.
- S3 bucket + vraie image du produit créée depuis le gérant.
- Application accessible via ALB + formulaire/produit/commande fonctionnels.
- Reconstruction : nouvelle exécution Terraform plan/apply et nouveau résultat.

## Sources

- https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_WorkingWithAutomatedBackups.Enabling.html
- https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_VPC.WorkingWithRDSInstanceinaVPC.html
- https://registry.terraform.io/providers/hashicorp/aws/latest/docs/resources/db_instance

## Version 049 — corrections ciblées

Disponibilité publique Socket.IO sans données privées, encaissement explicite principal/pourboire/espèces, scroll indépendant et arômes configurables pour les cafés. Migration additive 049, aucune suppression métier. Voir `terraform-l5/GUIDE_HEBERGEMENT_049.md` et `terraform-l5/SECURITY_GROUP_TRANSITION.md` pour les prérequis AWS et la transition des règles existantes. La validation réelle MySQL, navigateur, Gmail et AWS reste à faire.
