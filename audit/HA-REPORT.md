# Rapport d'audit HA / DevSecOps — 10 décembre 2026

## Périmètre

Source locale : SmartCafe-Nettoye.zip, 464 fichiers, SHA-256 43c4b178bea84263d092b22fe4befa9b16f71472f5dd884c9449e7a229c4bf47. Source distante : fedi-fridhi/SmartCafe, smartcafe-final, commit 034efc380cc6d4bc6b2635b29c2104dd5cdec099, 496 blobs, arborescence Git non tronquée. Le ZIP a été extrait dans une copie indépendante. Aucun accès AWS, aucun plan/apply/destroy, aucune migration ni test de panne. Les fichiers métier backend et frontend sont identiques octet pour octet à l'archive nettoyée ; les corrections React et la création de récompense de cette archive sont conservées.

## Comparaison GitHub / archive

La lecture GitHub via connecteur a fourni l'arborescence récursive, les empreintes Git des blobs et sous-arbres, les fichiers Terraform et le dernier commit. Le clone Git dans l'environnement local échoue (DNS indisponible). Comparaison par empreintes de sous-arbres identiques et revue des feuilles divergentes ; pas de diff Git complet automatisé entre deux clones, ni scan de l'historique entier. Le script de préparation GitHub exige le commit exact, liste les suppressions et permet la revue complète du diff avant publication.

- Sous-arbres identiques : backend/public, backend/scripts, auth, client, complaints, notifications, orders, products, reservations, shared, tables, users ; docs/evolution-20261204 ; documentation/audit et diagrams ; frontendcafe/public, .lovable, src/assets ; rapport-latex ; terraform-l5/l6 et scripts. Le sous-arbre L3 imbriqué distant est identique au L3 fusionné local (Git tree 9214d11858c5...).
- Les migrations backend 005–012, plusieurs fichiers de configuration et quelques fichiers backend diffèrent par CRLF/LF : empreintes Git après normalisation identiques. Les migrations 039–049 et le script runtime du dernier commit sont présents. Les 51 migrations canoniques sont conservées. Les 9 patches distants correspondent aux patches de l'archive originale après normalisation CRLF/LF. Les 13 agrégats SQL racine ont été comparés dans l'audit précédent ; le fichier V22 est un 14e doublon exact de backend/migrations/022_reservations_sans_telephone.sql. Le nettoyage local antérieur les a retirés.
- Les corrections React de l'archive (séparation providers/hooks, CreateRewardForm, tests et imports) ne sont pas toutes sur GitHub. Le dernier commit distant `cloud watch` contient aussi des modifications métier et L6 ; les sous-arbres correspondants et les fichiers L6 ont été comparés, sans réintroduire les anciens patches. Le README, les rapports et AGENTS diffèrent ; le candidat rétablit un AGENTS actuel, conserve l'historique fusionné et les livrables. Les deux PPTX distants ont exactement le même blob Git ; un exemplaire est conservé localement.
- GitHub n'a pas les correctifs locaux SSM et AMI dans la même forme ; le candidat conserve le correctif de l'archive, centralise l'AMI configurable, et ne remplace pas les migrations ni le métier. Les fichiers Terraform `.before-*` et `.http-backup` distants sont historiques, absents du candidat.
- La branche distante est restée au même SHA après tentative de création de la branche de travail. L'intégration GitHub a retourné 403 Resource not accessible by integration sur create-reference. Aucun commit, push, branche ni PR créé. Aucun workflow de déploiement n'était présent dans l'arborescence distante examinée. Le nouveau workflow local ne contient aucune action AWS.

## Corrections et décisions

| Domaine | Changement | Limite / risque restant |
|---|---|---|
| SNS | Quatre alarmes historiques, actions ALARM/OK, topic créé ou existant, emails paramétrables, policy CloudWatch | Abonnement à confirmer ; droits et livraison non testés |
| Monitoring | CPU EC2 mode singleton/ASG, période 60/300, alarmes étendues, dashboard NAT, RAM/disque et conntrack optionnels | Métriques réelles et dimensions à vérifier ; coûts supplémentaires |
| ASG | ALB précondition corrigée, Launch Template, 2/2/4, warmup, rolling refresh, dimensions ASG, readiness 2 cibles | Garde-fou multi_instance_validation_ack=false ; tests MySQL/Redis et événements inter-instances obligatoires |
| NAT | Trois modes, NAT EC2 indexée, routes par AZ, gateway mode sans EC2 inutile, endpoint S3 optionnel | `moved` singleton, migration de routes et remplacements à vérifier sur plan privé |
| Failover | Lambda/SSM/Boto3, rôle dédié optionnel, preuve egress backup, sérialisation, journalisation, SNS, contrôle de route | Pas de test réel ; pas de failback automatique, détection EC2 status seulement ; sessions peuvent être coupées. Si SSM/permissions refusés, manuel |
| Vault | Wrapper CLI, injection dans processus Terraform enfant, policies exemples STS et KV v2 | Vault non installé, AWS Secrets Engine non provisionné ; TTL et rôle à configurer par administrateur |
| RDS | Privé, protection, Multi-AZ et storage autoscaling optionnels | Snapshot externe obligatoire ; aucune restauration testée |
| HTTPS | Listener ACM 443 et redirection 80, SG, domaine configurable | Certificat et DNS préexistants ; non validé en réel |
| Sécurité | Suppression du profil auto public implicite, CIDR explicite, scan fichiers suivis, CI sans credentials AWS | Changement volontaire des defaults de sécurité ; ne pas appliquer au stack actuel sans revue |

## Risques de sécurité et de disponibilité

- High (confirmé dans ancienne config) : HTTP public et deletion protection désactivée par zz-demo.auto.tfvars.json. Déplacé en exemple historique, pas chargé automatiquement. Le profil DEMO HTTP doit utiliser données fictives ; HTTPS requis pour usage réel.
- High (potentiel) : ASG avec Redis TLS indisponible. Le backend vérifie la présence de rediss:// au bootstrap mais Socket.IO peut fonctionner localement si l'adapter Redis échoue. Les workers de réservation et d'email utilisent des transactions SKIP LOCKED ; les autres timers, cache, événements et droits doivent être testés sur deux instances. Le profil HA reste bloqué par un garde-fou explicite. Pas de modification métier risquée sans validation.
- High (potentiel) : route dynamique divergente du state après failover ou remplacement NAT. Ignorer uniquement la cible ENI en mode automatique ; procédure de réconciliation obligatoire. Pas de garantie de failover si la NAT de secours n'a pas d'app accessible par SSM.
- High (potentiel) : secrets dans state (notamment random_password Redis), plans, historique Git. Aucun secret-pattern trouvé dans le scan limité du candidat suivi ; ne prouve pas absence de secrets. Historique Git non scanné (clone impossible). Faire un scan Gitleaks local avant push, révoquer/rotater tout secret confirmé ; pas de purge automatique.
- Medium : AWS Academy peut refuser IAM, Lambda, SNS, ElastiCache, RDS Multi-AZ, PutMetricData, quotas et coûts. Les rôles externes doivent être dédiés, pas LabRole large sans revue. Aucun test de permissions exécuté.
- Medium : AMI fixée pour reproductibilité, peut être retirée ; mettre à jour explicitement et tester SSM. Dépendances npm/Bun/OS restent à valider avec installation fraîche. Noms ALB/TG fixes limitent un second stack dans le même compte.
- Medium : CI Terraform et IaC scanner non exécutés ; HCL n'est pas certifié. Le format peut nécessiter terraform fmt. Le code est un candidat, pas un déploiement prêt production.

## Tests réellement exécutés dans ce tour

| Contrôle | Résultat |
|---|---|
| TypeScript backend / frontend | PASS / PASS |
| NestJS build | PASS |
| ESLint frontend --max-warnings 0 | PASS |
| Vitest frontend | PASS 63/63, 14 fichiers |
| Node sécurité/réservation | PASS 15/15 |
| Node tarifs | PASS 6/6 |
| check-static.cjs | FAIL 12/13 : panier serveur absent, exigence métier à confirmer (non masquée) |
| Python mocks | PASS 9/9 |
| Bash -n | PASS NAT, NAT métriques, app et L6 avec substitutions factices |
| ZIP applicatif | PASS CRC, 318 entrées, 51 migrations, 0 divergence des entrées avec sources |
| YAML workflow | PASS parsing YAML, pas d'exécution Actions |
| Scan fichiers suivis (motifs limités) | PASS 0 finding |
| Build SSR | BLOCKED lightningcss natif Linux absent |
| Jest backend | BLOCKED résolution ts-jest |
| Terraform fmt / validate / analyse HCL provider | NOT RUN binaire absent et DNS indisponible |
| PowerShell / Vault | NOT RUN binaires absents |
| Installation fraîche npm/Bun, audit CVE, MySQL/Redis intégration, navigateur | NOT RUN ou BLOCKED environnement |
| AWS, SNS email réel, failover, plan, apply, destroy | NOT RUN conformément aux contraintes |
| GitHub branche / PR | BLOCKED 403, aucune mutation confirmée |

Dépendances de test réutilisées depuis la copie de travail précédente ; pas de preuve d'installation fraîche. Le test statique du panier serveur reste en échec : ne pas inventer un nouveau parcours métier sans confirmation. Les tests précédents sont archivés, pas réinterprétés comme résultats actuels.

## Publication et soutenance

Consulter docs/HA-DEVSECOPS.md. Le script scripts/prepare-github-branch.ps1 clone dans un nouveau dossier, vérifie le SHA distant, demande validation des suppressions, copie le candidat sans secrets/artefacts, prépare un diff. Il ne pousse rien. Après revue, tests et scan historique, committer et pousser la branche dédiée, puis ouvrir une PR brouillon vers smartcafe-final. Ne pas fusionner automatiquement. Les fichiers ZIP générés restent locaux et sont reconstruits par le packaging.

Soutenance : Terraform décrit l'infrastructure ; ALB distribue les requêtes entrantes ; NAT gère l'egress ; ASG remplace/scale les apps ; CloudWatch mesure et SNS notifie ; Lambda gère une mutation opérationnelle limitée ; Vault injecte des credentials temporaires ; RDS Multi-AZ améliore la disponibilité, pas la capacité de lecture. Présenter la HA comme architecture candidate non validée sur AWS.
