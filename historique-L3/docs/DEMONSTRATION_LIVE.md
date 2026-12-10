# Démonstration L3 en 15 minutes (partie infrastructure)

1. Démarrer AWS Academy Learner Lab. Vérifier région **us-east-1** et crédits restants.
2. Montrer le dossier `infra` et ses ressources Terraform (aucun AWS Console click-to-create).
3. Afficher `aws sts get-caller-identity` (ne jamais publier access keys/session token), puis `scripts/02-plan.ps1`.
4. Expliquer les 2 AZ, 2 publics, 2 privés, table de routage publique par IGW, table privée sans route Internet.
5. `scripts/03-apply.ps1`, confirmer `DEPLOYER`, puis montrer les IDs dans la sortie.
6. Dans AWS Console : VPC, 4 subnets, les 2 AZ, IGW, route tables, 2 SG, EC2 `running` (1 instance).
7. Récupérer `terraform output -raw demo_url`. Depuis l'ordinateur dont l'IP correspond à `allowed_demo_cidr`, ouvrir la page HTTP temporaire SmartCafé L3.
8. Justifier : EC2 publique temporaire avec outbound IGW; pas de NAT Gateway, pas d'ALB ou RDS à L3. Inbound HTTP limité à IP d'équipe /32, aucun SSH.
9. `scripts/04-destroy.ps1`, confirmer `DETRUIRE`. Montrer plan de destruction et vérifier absence de ressources facturées à l'heure.
10. Conserver les captures d'écran horodatées et le journal d'exécution (sans secrets).

> L'EC2 est uniquement une **preuve Terraform L3**, pas l'hébergement final SmartCafé. L'architecture cible utilisera des EC2 privées derrière ALB pour L4.
