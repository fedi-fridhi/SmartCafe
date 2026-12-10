# Mise à jour infrastructure V30 / 048 — configuration candidate non déployée

Voir `terraform-l5/README.md` pour les paramètres et prérequis. Profil par défaut conserve une EC2 (enable_legacy_app=true, enable_asg=false), NAT EC2 unique, RDS Single-AZ, pas de CloudWatch optionnel. ASG opt-in min/desired 2, max 3 par défaut, LT, deux subnets, health check /api/healthz, scaling CPU. Si activé, ElastiCache TLS obligatoire ; une troisième cible peut exister durant transition. Les NAT Gateway par AZ sont optionnels, facturables, et la NAT EC2 est conservée pour rollback explicite. Aucun deuxième ALB.

HTTPS ACM/domaine et paramètre SSM SecureString requis, HTTP redirigé, runtime NODE_ENV=production, proxy 2 hops sous topologie stricte. JWT/SMTP/MAIL_OUTBOX_SECRET/REDIS_URL/DB_PASSWORD obtenus en instance, pas dans user_data. Le mot de passe RDS déclaré et le token ElastiCache généré restent dans state Terraform ; protéger et envisager gestion des secrets par RDS/SSM séparément. Anciennes versions du state/user_data peuvent contenir des secrets : rotation à organiser, sans divulgation.

Démarrage Nitro Node et vérification hash d'archive S3, aucune restauration/migration par EC2. La clé de release contient son hash ; conserver une copie privée du ZIP précédent avant plan (Terraform peut supprimer l'ancien objet). RDS destruction protégée par défaut, Multi-AZ optionnel, changements non immédiats. Dashboard/alarmes CloudWatch optionnels pour ALB/RDS, sans SNS ni collecte de logs. SSM agent et endpoints optionnels existants, aucun accès réel. Le cache TLS mono-nœud demeure un point unique de panne.

**Bloqué :** Terraform et AWS CLI absents, build Linux bloque lightningcss, pas d'identifiants ou session AWS autorisée. Pas de fmt/init/validate/plan/apply/destroy effectués. Avant tout déploiement : valider IAM/SSM/ACM, DNS, secrets, schéma sur base isolée, build, coûts, plan et risques de remplacement. Aucun chiffre de disponibilité ni de coût garanti.


---

## Annexe historique — état constaté à la migration 043 (ne pas confondre avec 048)

# Audit infrastructure AWS / Terraform — état déclaré, non état déployé

## Topologie lue dans terraform-l5
| Composant | Déclaration | Évaluation |
|---|---|---|
| VPC | 10.20.0.0/16, DNS activé (network.tf:7–12) | Conforme structurellement |
| Public | 10.20.1.0/24 et 10.20.2.0/24, deux AZ | ALB sur les deux, NAT dans premier |
| App | 10.20.11.0/24 et 10.20.12.0/24 | EC2 app seulement app[0] (app.tf:30–36) |
| Data | 10.20.21.0/24 et 10.20.22.0/24 | RDS subnet group deux AZ, DB Single-AZ |
| Routes | Public 0/0→IGW; App 0/0→ENI NAT unique; data route locale uniquement (network.tf:40–72) | NAT point unique de panne pour sorties |
| NAT | EC2 publique, source_dest_check=false, ip_forward et masquerade (network.tf:167–190) | Pas de basculement déclaré |
| ALB | application, externe, HTTP80, target 8080, check /api, un attachement (app.tf:1–67) | WebSocket Nginx prévu; pas de TLS ni deuxième cible |
| SG | ALB80 CIDR démo; app8080 SG ALB; SSH app CIDR VPC si recovery; DB3306 SG app; NAT sortie Internet | Isolation de base; restreindre SSH, egress et TLS |
| ASG/LT/NLB | Aucun bloc dans terraform-l5/*.tf | Non implémentés dans la version active |
| RDS | MySQL, gp3, storage_encrypted, publicly_accessible=false, multi_az=false, backup 1–7 jours, final snapshot, deletion_protection=false | Sauvegarde déclarée, restauration non prouvée; apply_immediately=true |
| S3 | Buckets externes, public access block, photos versioning/SSE, release ZIP | Création externe: prérequis, pas reconstruction entièrement autonome |
| Redis | enable_elasticache=false et enable_secure_elasticache=false par défaut; single node chacun; TLS/auth option secure | Cache déclaré optionnel, pas HA ni fonctionnement confirmé |
| SSM | LabInstanceProfile; agent démarré sur app; endpoints optionnels ssm/ssmmessages/ec2messages sur app subnets | Permissions et accès réels non vérifiés |
| CloudWatch | Pas de ressource aws_cloudwatch* déclarée dans terraform-l5/*.tf | Logs/alarms/dashboard à mettre en place si exigés |

## Flux réseau
Entrant: navigateur → ALB public :80 → SG app :8080 → Nginx → NestJS :3000 ou Vite :5173. Le chemin de réponse utilise le réseau VPC, pas le NAT. Sortant: EC2 privée → route ENI NAT → IGW → Internet (SMTP, téléchargement packages, services AWS si pas d’endpoint). RDS accessible via SG app, réseau privé. `cloud-init-app.sh.tftpl:176–181` prévoit Upgrade WebSocket et proxy API; ALB prend en charge WebSockets nativement. Aucun deuxième LB requis pour cette fonction.

## Deuxième Load Balancer / haute disponibilité
Un ALB supplémentaire ne change pas la route par défaut des subnets vers l’ENI NAT. La NAT unique peut interrompre les sorties, tandis que l’EC2 unique rend le service indisponible en cas de panne. RDS Single-AZ et Redis mono-nœud constituent d’autres limites. Si le professeur impose un deuxième LB, demander l’objectif concret (service interne distinct, exercice NLB, appliance GWLB); ne pas inventer une nécessité technique. Alternatives: NAT géré redondant (par AZ ou mode régional si disponible et adapté au budget), ou NAT instances par AZ avec routes séparées et mécanisme de basculement testé. ASG min/desired 2 réparties, launch template et health checks, déploiement reproductible. Multi-AZ RDS et Redis répliqué selon budget. Les endpoints S3/SSM réduisent la dépendance NAT pour ces services; SMTP externe nécessite encore sortie appropriée. Pas de garantie de continuité sans test autorisé.

## Sécurité et déploiement
`cloud-init-app.sh.tftpl:64–85` écrit DB/JWT dans .env depuis user_data (base64 ≠ chiffrement); état Terraform également sensible. NE PAS exposer état ni user_data; variables sensitive ne protègent pas le state. Utiliser SSM SecureString/Secrets Manager avec IAM minimal, clés identiques entre instances, secrets SMTP et MAIL_OUTBOX_SECRET et URL publique. HTTP seul et NODE_ENV=development ne protègent pas un environnement public; prévoir ACM/HTTPS, redirect 80, Secure cookies, CORS exact et TRUST_PROXY_HOPS justifié par Nginx/ALB. Le proxy et réseau empêchent accès direct avant confiance X-Forwarded-For. Pas de TLS RDS explicite dans app.module.ts. Prévoir comptes DB à privilèges minimaux, certificats CA, pools et timeout.

Packaging `scripts/02-package-app.ps1` vérifie migrations, inclut dump privé uniquement sur option; `cloud-init-app.sh.tftpl:109–128` restaure uniquement base vide puis migrations. Avec ASG, deux instances peuvent constater vide simultanément: migration/restauration unique verrouillée avant lancement des workers. Le script reste en mode Vite dev (ligne 136). Build production reproductible, artefact immuable versionné et contrôle readiness. Le user_data_replace_on_change (app.tf:61) peut remplacer l’unique EC2; `terraform plan` doit être revu avant tout changement. RDS deletion_protection=false et apply_immediately=true: risques opérationnels à arbitrer. Ne pas supposer que snapshot final est une restauration testée.

## SSM / preuves à obtenir
Agent, IAM, accès réseau HTTPS (NAT ou endpoints). Vérifier depuis AWS Academy avec session autorisée: `aws sts get-caller-identity` (ne pas partager sortie sensible), `aws ssm describe-instance-information`, puis connexion Session Manager à l’instance privée via console. Contrôler Online, rôle effectif et journaux. Désactiver enable_ssh_recovery seulement après succès. Aucun test effectué aujourd’hui.

## Validation Terraform et coût
Binaire Terraform et AWS CLI indisponibles dans cet environnement. Aucun `terraform init`, `plan`, `apply`, `destroy` exécuté. Après accord, sur copie locale: `terraform fmt -check -recursive`, `terraform init -backend=false`, `terraform validate`, puis `terraform plan` en session lab et vérifier actions replace/delete. Ne pas utiliser ancien plan ou credentials expirés. La haute disponibilité, NAT géré, endpoints, Redis, RDS Multi-AZ et monitoring sont potentiellement facturables: chiffrer avant choix, ne pas supposer Free Tier.

## Sources externes consultées (recommandations, non preuves de déploiement)
- AWS NAT instances: https://docs.aws.amazon.com/vpc/latest/userguide/VPC_NAT_Instance.html
- AWS NAT gateway basics: https://docs.aws.amazon.com/vpc/latest/userguide/nat-gateway-basics.html
- AWS ALB listeners / WebSocket: https://docs.aws.amazon.com/elasticloadbalancing/latest/application/load-balancer-listeners.html
- AWS Session Manager troubleshooting: https://docs.aws.amazon.com/systems-manager/latest/userguide/session-manager-troubleshooting.html

## Version 049 — corrections ciblées

Disponibilité publique Socket.IO sans données privées, encaissement explicite principal/pourboire/espèces, scroll indépendant et arômes configurables pour les cafés. Migration additive 049, aucune suppression métier. Voir `terraform-l5/GUIDE_HEBERGEMENT_049.md` et `terraform-l5/SECURITY_GROUP_TRANSITION.md` pour les prérequis AWS et la transition des règles existantes. La validation réelle MySQL, navigateur, Gmail et AWS reste à faire.
