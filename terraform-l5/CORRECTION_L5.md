# SmartCafé L5 — correctif de déploiement V25

## Ce qui a changé
- Bootstrap : retries réseau/S3/npm/Bun, AWS CLI de secours, swap 2 Gio, vérification de l’API et du frontend, logs d’erreur, CORS avec le DNS ALB, proxy Vite local.
- NAT : installation de iptables si absent, association de la route publique avant démarrage ; l’application attend les associations et l’objet S3.
- Les changements de user_data déclenchent le remplacement des EC2 afin de rejouer cloud-init. Les buckets et RDS gardent leurs adresses Terraform et leurs protections initiales.
- Les fichiers HCL compacts ont été normalisés. Exécuter terraform fmt et validate localement.

## Application sur le déploiement déjà existant
Ne jamais remplacer ou effacer terraform.tfstate, terraform.tfvars, ni .terraform.lock.hcl. Sauvegarder le state dans un emplacement privé. Copier seulement app.tf, network.tf et cloud-init-app.sh.tftpl (ou tous les .tf fournis si souhaité après comparaison avec les adaptations locales). Les EC2 peuvent être remplacées ; prévoir une interruption. Le frontend/backend du ZIP restent identiques.

```powershell
terraform fmt
terraform init
terraform validate
terraform plan
```

Si le 403 persiste : demander à l’administrateur du Learner Lab d’autoriser `s3:GetBucketObjectLockConfiguration` sur les deux buckets du projet. Le provider AWS 5.100.0 appelle cette API même sans Object Lock. Ne pas modifier IAM ou SCP sans autorisation. Une fois la permission accordée, vérifier le plan avant `terraform apply`. Aucun remplacement S3/RDS ne doit être accepté sans justification et sauvegarde.

Pour le déploiement existant uniquement, si le professeur autorise l'absence de refresh et si les ressources ont été contrôlées dans AWS :

```powershell
terraform --% plan -refresh=false -out=correctif-l5.tfplan
terraform show correctif-l5.tfplan
terraform apply correctif-l5.tfplan
```

Cette option ne corrige PAS le 403 lors d’une création neuve et ignore les changements hors Terraform. Ne pas l'utiliser pour masquer le résultat de validation. Ne pas détruire l’infrastructure avant résolution de la permission et sauvegarde. Les buckets non vides peuvent également bloquer destroy (force_destroy=false est volontaire).

## Contrôler l’application
Après le démarrage de la nouvelle EC2, vérifier Target Groups / smartcafe-l5-app-tg / Targets. En SSH via le NAT :

```bash
sudo cloud-init status --long
sudo tail -n 100 /var/log/smartcafe-bootstrap.log
sudo systemctl status smartcafe-api smartcafe-frontend nginx --no-pager
sudo journalctl -u smartcafe-frontend -u smartcafe-api -n 80 --no-pager
curl -i http://127.0.0.1:3000/api
curl -i http://127.0.0.1:8080/
```

Puis ouvrir l'URL produite par `terraform output -raw application_url`.

## Limites
Syntaxe Bash vérifiée hors AWS ; Terraform et les dépendances npm/Bun n’ont pas pu être exécutés ici. La cause exacte du 502 initial nécessite les logs EC2. L’installation reste un prototype de laboratoire en HTTP, non destiné à la production. Aucune promesse de réussite sur le Learner Lab sans vérification réelle des permissions, quotas et logs.
