# Matrice de sécurité L6 (profil HTTP, une EC2, NAT instance)

Le site reste HTTP sur 80. Les communications sortantes AWS et SMTP restent chiffrées lorsque le protocole l'exige. Ne jamais assimiler le HTTP public à un environnement de production sécurisé.

| SG | Sens | Protocole/port | Source/destination | Justification/décision |
|---|---|---|---|---|
| ALB | Entrée | TCP 80 | IP publique détectée /32 + IP participants /32 | Accès HTTP; conserver. Le wildcard est retiré par défaut à l'installation L6, option KeepPublicHttp seulement pour données/comptes fictifs. |
| ALB | Sortie | TCP 8080 | SG application | Proxy et health checks; conserver |
| App | Entrée | TCP 8080 | SG ALB uniquement | Aucun accès direct depuis Internet; conserver |
| App | Sortie | TCP 3306 | SG RDS | MySQL privé; conserver |
| App | Sortie | TCP 443 | IPv4 Internet via NAT | APIs S3, SSM, CloudWatch et téléchargements; nécessaire |
| App | Sortie | TCP 587 (ou 465 selon config) | IPv4 Internet via NAT | SMTP TLS configuré; conserver si utilisé |
| App | Sortie | TCP 80 | IPv4 Internet via NAT | Bootstrap existant; conserver tant que le démarrage sans ce port n'est pas testé. Désactiver enable_bootstrap_http après essai réussi. |
| RDS | Entrée | TCP 3306 | SG application | MySQL depuis App uniquement |
| RDS | Sortie | aucune | aucune | Réponses autorisées via stateful SG; pas de sortie générale |
| NAT | Entrée | TCP 80/443/SMTP configuré | CIDR des deux sous-réseaux applicatifs | Transit des ports nécessaires, aucun trafic entrant public |
| NAT | Sortie | TCP 80/443/SMTP configuré | IPv4 Internet | Transit et installation; même justification que App |

Port SSH 22 désactivé, port 443 entrant ALB supprimé en V050 HTTP. EC2 app sans IP publique, IMDSv2 obligatoire, volume EBS chiffré, RDS non publique et chiffrée. Les SG optionnels SSM endpoints et ElastiCache restent désactivés dans le profil actuel, mais ne sont pas supprimés. Les SG ne filtrent pas par domaine DNS; sorties 443/SMTP sont nécessaires et limitées par ports. Un test de nouveau bootstrap sans sortie 80 est requis avant sa suppression permanente; aucune promesse de compatibilité non testée. S3 externe: blocage public, versioning, chiffrement à contrôler dans la console/CLI avec permissions du Lab. Aucun changement à S3, RDS ou IAM dans le patch.

`10-verifier-l6.ps1` exporte les règles effectives des quatre SG et compare aux contraintes. Les IP peuvent être présentes dans le rapport; le conserver privé ou les masquer dans le rapport partagé. Les captures doivent montrer les règles réelles, pas uniquement la configuration déclarative. Pour limiter HTTP à des participants, ajouter leurs IPv4 /32 dans `demo_extra_cidrs` puis plan/apply; ne pas utiliser des comptes/mots de passe réels, même avec IP limitée.
