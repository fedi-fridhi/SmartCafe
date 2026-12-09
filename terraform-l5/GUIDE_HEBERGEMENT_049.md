# SmartCafé 049 — installation et hébergement AWS Academy

**Statut : code préparé, pas déployé.** Terraform et AWS n'ont pas été exécutés dans l'environnement de correction. Ne pas appliquer avant validation du plan, du budget et des autorisations. Le mode économique (une EC2 applicative, une NAT Instance, RDS Single-AZ) est recommandé pour la première démonstration. L'ASG exige Redis TLS et des secrets partagés. Une NAT Instance seule n'est pas hautement disponible.

## 1. Windows : vérifier d'abord l'application

Installer le correctif avec `-CheckOnly`, puis sans cette option. Sauvegarder MySQL et appliquer 049 dans Workbench à la bonne base. Vérifier `coffee_flavors`, `coffee_flavor_products`, `order_items.flavor_name`, `order_items.flavor_price`, et `guest_tracking_sessions.scope_kind` (booking, order, approval). Aucun DROP, DELETE métier ou réinitialisation. Les anciennes lignes restent inchangées. Réutiliser les valeurs historiques des trois options existantes; configurer les nouvelles options et prix avec le Gérant.

PowerShell, dossier projet :
```powershell
cd backend
npm ci
npm run build
node --test scripts/test-v30-049.mjs
cd ../frontendcafe
bun install --frozen-lockfile
bun run test
bun run build
```
En cas d'erreur native lightningcss, réinstaller les dépendances pour l'OS et l'architecture en question à partir des lockfiles existants (ne pas recopier node_modules Windows vers Linux). Ne pas poursuivre vers AWS si build impossible. Démarrer localement avec `npm run start:dev` et `bun run dev` dans leurs dossiers. Tester les cinq rôles, deux navigateurs, la table libre/propre, les demandes d'accès, la réception OTP, les deux moyens de paiement, la commande avec arôme et le reçu. Le build Linux doit être vérifié en environnement Linux propre avant déploiement; le bootstrap existant réalise le build Nitro sur EC2, pas Vite dev.

## 2. Vérifier la session AWS et le domaine

Dans PowerShell, `aws sts get-caller-identity --region us-east-1`, `aws configure list`, `terraform version`, `terraform workspace show` dans terraform-l5. Comparer l'identité et le workspace avec ceux des ressources existantes. Ne pas afficher les clés. Si Lab expiré, renouveler la session dans Academy. Ne pas modifier les identifiants de ressources à l'aveugle.

Obtenir un domaine contrôlé, un certificat ACM validé dans us-east-1 et configurer le DNS vers l'ALB. Le code 048/049 exige `public_app_url=https://votre-domaine` sans port ni chemin, `acm_certificate_arn` correspondant et `runtime_parameter_name`. Un DNS ALB seul ne suffit pas pour HTTPS public. À défaut, faire les tests locaux ou via tunnel privé SSM, sans exposer des données réelles en HTTP. Le tunnel ne remplace pas la validation du profil HTTPS.

## 3. Secrets et artefacts

Utiliser un paramètre SSM SecureString externe contenant un JSON avec DB_PASSWORD, JWT_SECRET, MAIL_OUTBOX_SECRET, SMTP_HOST, SMTP_USER, SMTP_PASSWORD, SMTP_FROM, SMTP_PORT et SMTP_SECURE. Réutiliser les secrets historiques requis. Ne pas les inscrire dans les commandes partagées, fichiers de version ou logs. Renseigner 587/false (STARTTLS) ou 465/true (TLS direct) et le même `smtp_egress_port` dans tfvars. Pour ASG, fournir `REDIS_URL` TLS authentifiée. S'assurer que LabInstanceProfile autorise SSM GetParameter, déchiffrement si nécessaire et S3. Si permissions manquantes, arrêter et consulter l'enseignant; ne pas contourner IAM. Le mot de passe RDS et le token Redis gérés par Terraform peuvent encore figurer dans le state : protéger et restreindre ce state.

Depuis la racine :
```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\terraform-l5\scripts\02-package-app.ps1
```
Le script prépare `terraform-l5/app_artifacts/smartcafe-app.zip` sans sauvegarde privée ni .env. Il exige un lockfile backend contenant le SDK S3. Vérifier les buckets privés de l'actuel compte (`aws s3api head-bucket --bucket NOM_REEL`), les paramètres réels et les permissions avant transfert. Ne pas lancer la création d'un bucket identique ni publier les données. Le mécanisme Terraform existant transfère l'artefact prévu par app.tf; examiner le plan. Le bootstrap ne doit pas restaurer une base. Les URLs navigateur doivent rester relatives `/api` et `/api/socket.io`, et le lien Gmail doit utiliser le domaine HTTPS.

## 4. Terraform : transition indispensable sur une infrastructure déjà créée

Consulter SECURITY_GROUP_TRANSITION.md AVANT le plan. Ne pas modifier le vrai terraform.tfvars avec l'exemple. Pour un lab neuf, remplir les valeurs requises dans une copie locale de l'exemple; pour un lab existant conserver les paramètres, noms de buckets et état. Vérifier le coût des options avant activation.
```powershell
cd terraform-l5
terraform fmt -recursive
terraform fmt -check -recursive
terraform init -backend=false
terraform validate
```
Après vérification de l'identité et du backend d'état réel, `terraform init` puis `terraform plan -out=smartcafe-049.tfplan` (pas d'apply). Examiner les modifications et remplacements. Le plan peut contenir des secrets, ne pas l'envoyer. STOP si RDS/S3 supprimés ou remplacés, si SG dupliqués, ou si accès de secours perdu. La version ne certifie aucun plan AWS. Toute application requiert l'autorisation explicite du propriétaire.

## 5. MySQL RDS séparé du bootstrap

Sauvegarder la base locale via Workbench (export structure/données, pas de secrets dans l'artefact). Sur une base isolée, tester la restauration et les migrations. Après création autorisée d'une EC2 gérée SSM, utiliser le plugin Session Manager :
```powershell
aws ssm start-session --target i-REMPLACER --document-name AWS-StartPortForwardingSessionToRemoteHost --parameters 'host=ENDPOINT_RDS_REEL,portNumber=3306,localPortNumber=3307' --region us-east-1
```
Workbench se connecte à 127.0.0.1:3307 avec compte autorisé. Vérifier l'identité TLS RDS avec le certificat CA approprié et le nom RDS (adapter le client/tunnel si nécessaire). Ne pas désactiver la vérification TLS pour la production. Importer uniquement dans la base cible autorisée, jamais dans une base existante sans sauvegarde et vérification. Appliquer 039–049 uniquement si requis, une seule fois par opérateur. Vérifier l'intégralité du schéma; les tests de migration MySQL n'ont pas été réalisés ici. La configuration de connexion TLS RDS et l'élimination complète des secrets state restent à valider.

## 6. Après un déploiement expressément autorisé

Session Manager : `aws ssm describe-instance-information --region us-east-1`, puis `aws ssm start-session --target i-REMPLACER`. Sur Linux, `sudo systemctl --failed`, `sudo nginx -t`, `sudo ss -lntp`, `curl -fsS http://127.0.0.1:8080/api/healthz`. Consulter `systemctl list-units --type=service` pour les noms réels et `sudo journalctl -u NOM_SERVICE -n 100 --no-pager`. Ne pas publier les logs contenant des données privées. `curl -fsS https://DOMAINE/api/healthz` depuis le poste, vérifier les targets dans la console ALB. Pour Gmail, `openssl s_client -starttls smtp -connect smtp.gmail.com:587 -brief` (465 : sans -starttls smtp). Tester réellement l'envoi OTP, la réception et le suivi sans partager les codes. Vérifier accès S3, RDS et Redis configurés, puis tester la synchronisation sur deux appareils. En ASG, vérifier que deux connexions sur instances différentes reçoivent les événements.

Ne désactiver SSH de récupération qu'après une vraie connexion SSM sur NAT et App. Les SG doivent bloquer toute entrée publique autre que l'ALB. Les flux retour des connexions autorisées sont stateful. Pour la récupération, restaurer les fichiers sauvegardés, revoir le plan et rétablir seulement la règle exacte requise après autorisation; ne jamais réinitialiser le state, RDS ou S3.

## 7. Critères d'acceptation

- Table sale jamais proposée; propre/libre affichée sans F5, formulaire conservé. Test navigateur réel encore nécessaire.
- CASH 25 + 3 sur 50 => 22 de monnaie. TPE 25 + 3 => 28 à confirmer sur terminal physique. Tester deux paiements partiels et deux comptes Serveur; aucune duplication du pourboire.
- Popup, panier, réservation : tester 320x568, 375x667, 390x844, 768x1024, 1280x720, 1366x768, 1920x1080, clavier virtuel. Tests graphiques non exécutés ici.
- Café sans arôme, plusieurs variantes, désactivation et prix historique; rejeter arôme sur non-café et dépassement de quantité. Configurer les nouveaux prix avec le Gérant.
- Vérifier après archivage que reçus, chiffres et suivi Gmail restent accessibles. Aucun déploiement ou test AWS n'a été exécuté dans la correction 049.
