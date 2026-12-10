# SmartCafé — guide de déploiement et de restauration (candidat)

## 0. Soutenance actuelle : lecture seule

Ne pas exécuter plan/apply/destroy, migrations, scripts de restauration, tests d'alarme ou anciens installateurs. Le projet original fonctionne et cette copie n'a pas été déployée. Utiliser les consoles AWS et les sorties existantes pour la présentation. Ne pas afficher les valeurs SSM ni les fichiers sensibles.

Dans le dossier original, commandes de lecture (uniquement si autorisées et session AWS active) :

```powershell
terraform output application_url
terraform output rds_publicly_accessible
terraform output l6_log_groups
aws ssm describe-instance-information --region us-east-1 --output table --no-cli-pager
$tg = aws elbv2 describe-target-groups --names smartcafe-l5-app-tg --region us-east-1 --query 'TargetGroups[0].TargetGroupArn' --output text
aws elbv2 describe-target-health --target-group-arn $tg --region us-east-1 --output table --no-cli-pager
```

## 1. Préparer une future livraison (après soutenance)

- Conserver le dossier original et son état Terraform privé. Créer une branche ou une copie de test. Ne pas écraser l'état avec cette archive, qui ne contient pas d'état.
- Vérifier l'identité AWS Academy, région us-east-1, budget, quotas et autorisations. L'AMI épinglée doit encore être disponible dans le compte/région. L'AMI ne garantit pas la disponibilité des dépôts npm/DNF/Bun ; mettre à jour périodiquement après test.
- Vérifier LabInstanceProfile, clé EC2 existante, buckets S3 privés de déploiement et photos, accès S3/SSM/CloudWatch. Ne pas créer un rôle ou ouvrir des permissions sans autorisation.
- Préparer un snapshot RDS manuel `available` associé à l'identifiant `${project_prefix}-mysql` et contenant le schéma 049. Le code `data.aws_db_snapshot.demo_latest` sélectionne le dernier snapshot manuel correspondant, pas un snapshot arbitraire. Contrôler sa date et sa compatibilité avant tout plan.
- Préparer le SecureString SSM externe : JSON avec DB_PASSWORD (celui du snapshot), JWT_SECRET et MAIL_OUTBOX_SECRET (au moins 32 caractères chacun), SMTP_HOST, SMTP_USER, SMTP_PASSWORD, SMTP_FROM ; SMTP_PORT et SMTP_SECURE cohérents avec 587/STARTTLS ou 465/TLS. Ne jamais écrire les valeurs dans Terraform, les arguments de commande ou la documentation.
- Recréer `terraform.tfvars` localement à partir de l'exemple ou conserver les valeurs privées existantes. Vérifier `zz-demo.auto.tfvars.json` : ce fichier a priorité sur terraform.tfvars pour les variables communes ; l'exception 0.0.0.0/0 et la désactivation de protection RDS sont des choix de démo à revoir. Ne pas activer ASG : la précondition ALB du profil HTTP l'interdit.
- Réinstaller les dépendances natives sur le système cible, pas à partir des node_modules Windows. Tester backend/frontend et migrations sur base isolée. Les scripts historiques de migration ne suffisent pas à initialiser toutes les tables depuis zéro ; utiliser un snapshot compatible ou une procédure complète validée.

## 2. Packaging et validation

Depuis la racine de la copie de test, puis dans Terraform :

```powershell
cd terraform-l5
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\02-package-app.ps1
terraform init
terraform fmt -check -recursive
terraform validate
```

Le packaging doit être refait après toute modification applicative ; Terraform calcule filemd5 du ZIP, charge un objet S3 versionné par checksum, puis utilise ce checksum dans user_data. La copie nettoyée inclut un ZIP régénéré localement avec Python selon les exclusions du script PowerShell, vérifié fichier par fichier contre les sources. Le script PowerShell doit être revalidé sur Windows.

**Seulement après autorisation**, produire et examiner un plan privé (`terraform plan -out=review.tfplan`). Ne pas partager ce fichier. Vérifier : aucun remplacement inattendu RDS/VPC/ALB, routes et SG corrects, changements EC2 et objet S3 attendus, aucune ressource payante optionnelle ajoutée. Ne pas utiliser `-auto-approve`. Un changement de user_data ou de ZIP peut remplacer l'EC2 applicative ; un changement du NAT peut interrompre temporairement les sorties. Prévoir une fenêtre de maintenance. Le plan ne prouve pas la réussite du bootstrap.

Après accord explicite seulement, appliquer le plan revu (`terraform apply review.tfplan`). Attendre le contrôle demo_ready et l6_ready. Vérifier le nouvel ALB, `/api/healthz`, `/`, SSM Online, les groupes de logs, puis des parcours métier fictifs. Ne pas lancer une migration implicite depuis EC2.

## 3. Restauration après une destruction déjà autorisée et effectuée

Ce guide ne demande pas de détruire l'environnement. Avant toute destruction future, faire une sauvegarde indépendante RDS et une copie privée des données S3 nécessaires, vérifier une restauration isolée, conserver le ZIP précédent et les preuves CloudWatch. Le snapshot final doit avoir un identifiant disponible ; la protection RDS peut empêcher la suppression. Ne pas la désactiver sans autorisation. Les snapshots manuels, buckets externes et paramètre SSM ne sont pas créés par ce Terraform et doivent rester disponibles ; l'objet release S3 et les groupes CloudWatch gérés par Terraform peuvent être supprimés.

Après destruction effective : vérifier les snapshots manuels et la disponibilité du schéma, S3/SSM/IAM/AMI, reconstruire l'artefact, refaire init/validate/plan et appliquer uniquement après accord. Le nouvel ALB aura généralement une autre URL ; le bootstrap calcule CORS et PUBLIC_APP_URL depuis son DNS. Les données proviennent du snapshot choisi, pas d'un seed automatique. Une restauration peut perdre les modifications postérieures au snapshot. Si le compte Lab a changé, les ressources externes doivent être recréées ou restaurées par une procédure autorisée.

## 4. Diagnostic de bootstrap

Si cible ALB unhealthy, ne pas détruire. Vérifier EC2 status checks, route NAT et console EC2. Si SSM est Online, ouvrir Session Manager puis :

```bash
sudo cloud-init status --long
sudo tail -n 100 /var/log/smartcafe-bootstrap.log
sudo systemctl status amazon-ssm-agent smartcafe-api smartcafe-frontend nginx --no-pager
sudo ss -lntp
curl -i http://127.0.0.1:3000/api/healthz
curl -i http://127.0.0.1:8080/api/healthz
```

Le script installe SSM Agent si absent, avec retry, avant les dépendances applicatives. Le NAT active d'abord ip_forward et iptables. Si l'agent est absent et SSM indisponible, utiliser la sortie console EC2 (lecture seule) et les accès de récupération autorisés. Si schema-readiness échoue, corriger le schéma dans une base sauvegardée et avec une procédure validée. Ne pas publier les logs bruts.

## 5. Conditions de mise en production (non réalisées)

HTTPS avec ACM/domaine, restriction des accès, cookies Secure, chiffrement des connexions MySQL si compatible, politique IAM minimale, état distant protégé et verrouillé, audit des secrets et des dépendances, tests E2E/charge/restauration, surveillance et stratégie de rollback. La haute disponibilité nécessite une architecture et des contrôles distincts ; ne pas activer les options expérimentales en soutenance.
