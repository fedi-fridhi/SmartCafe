# SmartCafé — Livrable L3 (AWS Academy + Terraform)

## Périmètre du professeur
VPC dédié, sous-réseaux multi-AZ, Security Groups, première EC2 créée par Infrastructure as Code, connectivité sortante justifiée, script de destruction et démonstration live.

## Inventaire à créer
- Région `us-east-1`, VPC `10.0.0.0/16`.
- 2 sous-réseaux publics (`10.0.1.0/24`, `10.0.2.0/24`) dans 2 AZ différentes.
- 2 sous-réseaux privés (`10.0.11.0/24`, `10.0.12.0/24`) dans ces 2 AZ.
- 1 IGW, 1 route table publique et 1 route table privée, associations explicites.
- 2 Security Groups : SG démo (port 80 depuis IPv4 équipe `/32`, egress 80/443), SG futur privé sans accès public.
- 1 instance EC2 `t3.micro` (ou `t2.micro` si Academy bloque), Amazon Linux 2023, EBS gp3 8 Go chiffré, IMDSv2 requis.
- Une simple page HTML installée par user_data sans dépendance extérieure.

## Pourquoi l'EC2 de L3 est publique ?
**Décision pédagogique TEMPORAIRE.** L3 doit prouver l'instance Terraform et justifier l'accès sortant. Cette instance a une IPv4 publique et une route `0.0.0.0/0` vers IGW, sans NAT Gateway payante. Seul le port 80 depuis l'IP `/32` de démonstration est ouvert, aucun SSH.

Les **subnets privés n'ont aucune route internet sortante** à L3 : ce n'est PAS une solution NAT privée. Au livrable L4/L5, les instances applicatives passeront en subnets privés derrière l'ALB; leur bootstrap / egress devra être traité avant le passage en production. Ne jamais prétendre que l'EC2 L3 est déjà privée ou que les privés ont internet.

## Pré-requis sur Windows
1. Terraform et AWS CLI installés dans PATH.
2. AWS Academy Learner Lab démarré, credentials temporaires valides dans le terminal, permissions EC2/VPC suffisantes.
3. Ne jamais enregistrer AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY ou AWS_SESSION_TOKEN dans Git ou dans les captures.
4. Vérifier que l'Academy permet `t3.micro` et les opérations VPC/EC2 prévues.
5. Choisir un poste de démonstration dont l'IP publique IPv4 est connue.

## Usage
Depuis PowerShell dans le dossier racine du livrable :

```powershell
Copy-Item .\infra\terraform.tfvars.example .\infra\terraform.tfvars
notepad .\infra\terraform.tfvars
# Remplacer 198.51.100.25/32 par votre IPv4 publique /32
.\scripts\01-check.ps1
.\scripts\02-plan.ps1
.\scripts\03-apply.ps1
# Montrer les ressources et la page web temporaire
.\scripts\04-destroy.ps1
```

Ne PAS exécuter l'`apply` si le plan contient des services hors périmètre, ou si les permissions Academy ne sont pas vérifiées.

**Remarque:** AWS facture désormais certaines IPv4 publiques même si une instance est petite; détruisez après la démo. Les frais exacts et éventuels crédits sont à confirmer dans Learner Lab.

## État et collaboration
Ce paquet utilise **Terraform local state** pour fournir un socle L3 reproductible simple : `.tfstate` est exclu de Git. C'est acceptable pour une démonstration locale individuelle, **mais ne satisfait pas encore l'exigence du cahier des charges sur l'état partagé survivant aux sessions**. Avant travail multi-personnes, configurer et tester un backend distant approuvé et accessible aux membres, ou utiliser un processus de transmission sécurisé sans commits de state dans Git. S3 est possible seulement si les permissions Academy le permettent; aucune ressource S3 n'est créée par ce L3.

## Limitations connues
- Ni ALB, ASG, RDS, S3 applicatif, CloudWatch ni installation de React/NestJS à L3.
- Aucun déploiement AWS effectué au moment de la remise de ce ZIP.
- Tests `terraform init/validate/plan` dépendants d'une installation Terraform et d'un compte Academy; aucun succès n'est présumé.
- L'exemple `terraform.tfvars.example` contient une IPv4 réservée à la documentation, à remplacer impérativement.

## Sources d'appui
- Cahier des charges AWS fourni par l'utilisateur, Fiche L1 SmartCafé, consigne L3 du professeur.
- [Terraform AWS Provider](https://registry.terraform.io/providers/hashicorp/aws/latest/docs) et [Terraform CLI](https://developer.hashicorp.com/terraform/cli).
