# SmartCafé — guide HA / DevSecOps (candidat non déployé)

## Architecture et profils

Terraform est le propriétaire des ressources permanentes. Les buckets S3 et le SecureString SSM sont des prérequis externes existants : ne pas les recréer ou importer sans revue du state. Vault fournit les credentials de l'opérateur, jamais ceux des EC2. Les EC2 utilisent leur Instance Profile.

```mermaid
flowchart TD
  U[Utilisateurs] --> ALB[ALB public HTTP ou HTTPS]
  ALB --> A1[EC2 app privée AZ1]
  ALB --> A2[EC2 app privée AZ2]
  A1 --> DB[(RDS MySQL privé)]
  A2 --> DB
  A1 --> R[(Redis TLS partagé)]
  A2 --> R
  A1 --> N1[NAT AZ1]
  A2 --> N2[NAT AZ2]
  N1 --> IGW[Internet Gateway]
  N2 --> IGW
  A1 -. secours .-> N2
  A2 -. secours .-> N1
  CW[CloudWatch] --> SNS[SNS email]
  CW --> EB[EventBridge]
  EB --> L[Lambda failover]
  L --> RT[Routes privées]
```

| Profil | App | Egress | RDS | Particularités |
|---|---|---|---|---|
| DEMO | 1 EC2 | 1 NAT EC2 | Single-AZ | HTTP limité au CIDR autorisé, SNS opt-in |
| HA-LEARNER | ASG 2/2/4 | 2 NAT EC2 | Single-AZ par défaut | Redis TLS requis, failover automatique opt-in |
| PRODUCTION | ASG 2/2/4 | 2 NAT Gateway | Multi-AZ | ACM/DNS, Redis TLS, métriques hôte |

Le profil HA/PRODUCTION contient volontairement `multi_instance_validation_ack=false` : le code métier n'a pas été validé avec deux EC2, MySQL et Redis réels. Ne pas contourner ce garde-fou avant les tests. L'ASG peut coexister temporairement avec l'ancienne EC2 pour une migration contrôlée ; le retrait de l'ancienne EC2 exige un plan approuvé. Les deux NAT EC2 distribuent par subnet/AZ, pas par connexion. Une NAT Gateway par AZ est la solution managée pour la montée en charge ; l'ALB ne traite que le trafic entrant.

## Préparation Windows (futur environnement autorisé)

Ne pas remplacer le dossier Terraform actuel ni son state. Installer Terraform >=1.6, AWS CLI, Python, PowerShell, Node 22 et Bun. Copier le ZIP dans un dossier neuf. Vérifier la région et les droits Learner Lab avec `aws sts get-caller-identity` (ne pas partager la sortie). Préparer le snapshot RDS manuel compatible 049, les deux buckets privés, l'Instance Profile, le SecureString runtime et le keypair existants. Ne jamais copier de secrets dans le dépôt. Pour un nouveau déploiement, choisir un préfixe et des ressources externes dédiés ; certains noms ALB/Target Group existants sont encore fixes, donc ne pas déployer un deuxième stack dans le même compte/région sans revue de nommage. Ne pas utiliser le state de production pour une démonstration isolée.

```powershell
cd terraform-l5
Copy-Item terraform.tfvars.example terraform.tfvars
Copy-Item profiles/demo.tfvars.example profiles/demo.tfvars
# Editer les deux fichiers localement, remplacer les placeholders et renseigner les emails.
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/02-package-app.ps1
python -m pip install -r scripts/python/requirements.txt
python scripts/python/package_lambda.py
terraform fmt
terraform init -backend=false
terraform validate
python -m unittest discover -s scripts/python/tests -v
```

Le fichier `zz-demo.auto.tfvars.json` a été déplacé vers `profiles/legacy-public-demo.tfvars.json.example`. Il ne doit plus écraser silencieusement les choix de profil. La protection RDS est vraie dans les exemples et le CIDR ALB est explicite. Pour HA, copier le fichier HA correspondant, vérifier Redis et permissions, puis choisir le profil avec `-var-file=profiles/ha-learner.tfvars`. Pour production, fournir ACM dans la région et créer/valider le DNS correspondant à l'ALB (DNS externe préexistant, pas de zone Route53 créée automatiquement).

Après autorisation seulement, effectuer un plan privé dans le bon dossier/state avec le profil choisi ; examiner tous les remplacements, notamment NAT, routes, app, RDS, S3 et groupes de sécurité. Ne jamais appliquer un plan non relu. Aucun plan/apply/destroy n'a été exécuté pendant cet audit. Les scripts de readiness utilisent PowerShell Windows et l'AWS CLI lors d'un futur apply autorisé. Les anciens tests L6 perturbateurs refusent le mode ASG ; le nouveau contrôle Python est en lecture seule.

## SNS et CloudWatch

Les quatre alarmes historiques sont conservées. CPU EC2 utilise la dimension InstanceId en singleton ou AutoScalingGroupName en ASG ; période 60s si detailed monitoring, sinon 300s. Les alarmes additionnelles sont optionnelles : CPU RDS, mémoire RDS, perte de cible, 5xx ALB/target, latence, statut EC2, perte de redondance, CPU NAT, erreurs/paquets NAT Gateway, RAM/disque via CloudWatch Agent. Les métriques custom coûtent et exigent PutMetricData. Les dimensions RAM/disque doivent être vérifiées dans CloudWatch après installation. Les alarmes EC2 status groupées ne remplacent pas une inspection individuelle ; le contrôle ALB/ASG complète le diagnostic. Le dashboard conserve les logs L6 et ajoute le trafic NAT. Les seuils sont des valeurs de départ à calibrer ; pas de promesse de SLA.

Configurer `enable_alerts=true`, `alert_emails=["adresse-a-renseigner"]` dans un tfvars privé. Si création SNS interdite, fournir `existing_alert_topic_arn` et faire vérifier la politique du topic (CloudWatch Publish) par l'administrateur. Confirmer chaque email reçu. ALARM et OK sont raccordés, INSUFFICIENT_DATA optionnel. Une subscription PendingConfirmation n'est pas opérationnelle. Un test Publish direct ne prouve pas une transition d'alarme.

```powershell
# Après déploiement autorisé, dans le bon dossier Terraform :
terraform output -json | Out-File -Encoding utf8 outputs-private.json
python scripts/python/cloudwatch_test.py --outputs outputs-private.json --report ha-report.json
# Envoi unique, volontaire, uniquement vers un topic confirmé :
python scripts/python/cloudwatch_test.py --outputs outputs-private.json --send-test --confirm
```

Codes de sortie : 0 contrôles d'alarmes/notifications OK, 1 état non nominal ou SNS non confirmé, 2 contrôle bloqué/alarme manquante. Le rapport contient des identifiants d'infrastructure : garder privé. Les tests réels de charge/panne ne sont pas exécutés. Ne jamais remplir RDS. Pour tester RDS CPU/stockage, préférer une simulation temporaire d'état d'alarme dans un environnement isolé autorisé ; elle ne prouve pas la mesure réelle. Les scripts L6 existants ont des protections de récupération, mais restent réservés au singleton et à une fenêtre de démonstration.

## Failover NAT

Mode `dual_instance_ha` : NAT EC2 dans chaque subnet public, source/destination check désactivé, IP forwarding et iptables persistants, SSM installé avec retries. Routes privées indépendantes. Mode manuel par défaut. Activer `enable_nat_failover=true` seulement après validation des permissions IAM, Lambda, EventBridge, SNS et SSM. Un rôle Lambda dédié peut être créé par Terraform ou fourni par ARN ; ne pas utiliser un rôle administrateur. Lambda est sérialisée (concurrence réservée 1), relit l'état des alarmes et les routes, exige un backup EC2 OK et une preuve de sortie HTTPS depuis une app de l'autre subnet via SSM, puis modifie uniquement les routes autorisées. Elle vérifie le résultat et publie SNS. Si aucune preuve n'est disponible, elle ne bascule pas. L'alarme Lambda Errors complète la surveillance. Détection automatique fondée sur StatusCheckFailed/missing data ; une panne de forwarding sans panne EC2 n'est pas détectée automatiquement dans cette version. Le contrôle de sortie depuis une app est effectué lors du basculement, pas en continu. En option `enable_nat_guest_metrics=true` publie chaque minute ConntrackPercent et NatHostEgressOk depuis les NAT elles-mêmes ; cela ne prouve pas le forwarding privé. Activer aussi le monitoring étendu et vérifier les droits PutMetricData. Pas de failback automatique, ni de garantie de continuité des connexions TCP. Après une panne AZ complète, l'app survivante reste la priorité ; le backup peut être saturé. Prévoir capacité et quotas.

Les routes `aws_route.dual_automatic` ignorent uniquement la cible ENI modifiée dynamiquement ; les routes manuelles restent gérées intégralement par Terraform. Après remplacement d'une NAT, contrôler et réconcilier explicitement les ENI avant toute nouvelle opération. Ne pas passer de mode manuel à automatique sans plan de migration : les adresses des routes diffèrent. Les anciens singleton NAT et route table sont migrés par `moved` vers index 0. Pour basculement manuel autorisé : relever les IDs via outputs, vérifier la NAT de secours (EC2 status + SSM curl checkip depuis app de secours), puis `aws ec2 replace-route --route-table-id <TABLE> --destination-cidr-block 0.0.0.0/0 --network-interface-id <ENI_SECOURS> --region us-east-1`. Vérifier les routes, SSM et l'egress, puis restaurer la route nominale seulement après validation de la NAT rétablie. En mode manuel, un prochain plan Terraform cherchera à restaurer la route déclarée. En mode automatique, le plan n'imposera pas la cible : documenter l'état et réconcilier manuellement. Ne pas lancer cette commande sur l'infrastructure actuelle.

## Vault

Mode professionnel : administrateur configure AWS Secrets Engine, rôle `smartcafe-terraform` de type assumed_role avec permissions adaptées, TTL couvrant l'opération, et politique read-only `vault/terraform-aws-policy.hcl`. Authentifier Vault via méthode approuvée ; ne pas placer VAULT_TOKEN dans un fichier partagé. `vault read aws/sts/smartcafe-terraform` fournit access/secret/session token ; ne pas afficher la sortie. Utiliser le wrapper qui capture le JSON et injecte uniquement dans le processus Terraform enfant :

```powershell
python scripts/python/vault_terraform.py --path aws/sts/smartcafe-terraform -- validate
```

Learner Lab : si IAM/STS dynamique interdit, utiliser un KV v2 privé `secret/data/smartcafe/learner` avec les trois champs AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, AWS_SESSION_TOKEN. Les saisir via l'interface Vault sécurisée, pas dans l'historique du terminal. Politique exemple `vault/learner-policy.hcl`. Le wrapper lit ces credentials temporaires. Renouveler manuellement à chaque expiration Learner Lab ; Vault ne prolonge pas une session expirée. Aucun serveur Vault n'a été créé. Un Vault dev local est une démonstration non production. `sensitive=true` ne retire pas les secrets du state ; ElastiCache AUTH généré par Terraform peut rester dans le state, protéger et chiffrer ce dernier. Préférer un Redis TLS externe déjà configuré si le Lab ne permet pas la création ou la configuration sécurisée. Les secrets applicatifs restent dans SSM ; le runtime Redis doit être configuré avant lancement ASG.

## RDS et restauration

Conserver RDS privé, chiffrement, snapshots, deletion protection. Le snapshot manuel compatible doit exister dans le compte/région et correspondre au runtime SSM. Ne jamais supprimer le snapshot ou les buckets. Les migrations sont opérateur-only, jamais lancées en parallèle par cloud-init. Restaurer un snapshot dans une base isolée, vérifier schéma, droits, secrets et données, effectuer les migrations manquantes avec sauvegarde et validation ; tester la reconnexion du backend. Multi-AZ classique = standby de disponibilité, pas une read replica. Voir audit/GUIDE_DEPLOIEMENT_RESTAURATION.md pour les détails historiques ; les nouveaux profils et le garde-fou RDS prévalent.

## Coût (illustration, pas un devis AWS actuel)

Hypothèse 730 h/mois, hors crédits, taxes, ALB/RDS/S3/Redis, IPv4, trafic, logs et alarmes. Si une NAT EC2 coûte 0,0104 USD/h, 1 ≈ 7,59 USD/mois et 2 ≈ 15,18 USD/mois. Si une NAT Gateway coûte 0,045 USD/h, 2 ≈ 65,70 USD/mois + traitement des données (hypothèse 0,045 USD/GB). Vérifier les tarifs et limites réels avant choix. Les NAT EC2 ont aussi des coûts EBS, IPv4 et trafic ; les NAT Gateway gèrent la scalabilité, pas les coûts. S3 Gateway Endpoint optionnel évite une partie du trafic NAT. Le profil production augmente aussi les coûts ASG, RDS Multi-AZ et Redis. Aucun service n'a été créé.
