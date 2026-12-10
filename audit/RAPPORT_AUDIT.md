> Rapport de phase 1, conservé pour traçabilité. Les résultats actuels et décisions de phase 2 figurent dans [NETTOYAGE_FINAL.md](NETTOYAGE_FINAL.md).

# Rapport d'audit technique — SmartCafé

**Périmètre :** archive SmartCafe.zip reçue le 10 décembre 2026. Audit statique et tests locaux, sans connexion AWS/MySQL/SMTP réelle. Copie candidate uniquement, non certifiée production. Le ZIP original reste inchangé.

## 1. Inventaire et méthode

58 186 fichiers (64 544 entrées avec répertoires), 1 300 973 316 octets décompressés. 57 676 fichiers dans les principaux dossiers générés/historique Git, 510 hors de ces dossiers. 8 fichiers locaux sensibles exclus dès extraction. 502 autres fichiers copiés pour inspection. Le CSV détaillé classe chaque fichier original ; la version exhaustive inclut les dépendances et l'historique, la version courte se limite aux 510 fichiers. Les fichiers binaires et documents historiques n'ont pas tous fait l'objet d'une lecture sémantique intégrale. Les dépendances tierces n'ont pas été auditées ligne par ligne.

Analyse des manifestes et lockfiles, fichiers Terraform actifs, scripts de packaging et bootstrap, configuration réseau et sécurité, état Terraform en lecture locale (sans valeurs sensibles), modules/points d'entrée, graphe d'imports TS, migrations et documents de déploiement, comparaison des empreintes des doublons et du ZIP applicatif. Contrôles de syntaxe, compilation et tests hors ligne. Les anciens rapports ne sont pas considérés comme des preuves de nouveaux tests.

### Structure initiale (hors caches)

- backend : 229 fichiers ; 122 TS sous src, 51 migrations SQL ; scripts et tests, images, configuration locale.
- frontendcafe : 91 fichiers ; 73 sous src dont 70 TS/TSX ; React/TanStack, tests.
- terraform-l5 : 61 fichiers ; HCL actif, scripts, L6, artefact, état/plans, backups, preuves.
- docs (35), documentation (23), rapport-latex (4) : livrables et historique.
- SmartCafe_L3_Terraform (13), historique-L3 (8) : versions L3 distinctes avec 8 fichiers identiques.
- scripts (7) et fichiers racine : anciens correctifs, migrations cumulatives, rapports et guides.

## 2. Architecture vérifiée

```mermaid
flowchart TD
  U[Utilisateurs] -->|HTTP 80| ALB[ALB public - 2 AZ]
  subgraph VPC[10.20.0.0/16]
    ALB -->|8080| NG[Nginx EC2 privée t3.small]
    NG -->|5173| FE[TanStack SSR Node]
    NG -->|3000| API[NestJS]
    API -->|3306| DB[RDS MySQL privée]
    NG -. sorties .-> NAT[EC2 NAT t3.micro]
    NAT --> IGW[Internet Gateway]
  end
  API --> S3[S3 images externe]
  NAT -. HTTPS .-> SSM[SSM SecureString et agent]
  NAT -. HTTPS .-> CW[CloudWatch L6]
  NAT -. HTTPS .-> DEP[S3 ZIP externe]
```

Sous-réseaux publics 10.20.1.0/24 et 10.20.2.0/24 ; app 10.20.11.0/24 et 10.20.12.0/24 ; data 10.20.21.0/24 et 10.20.22.0/24. Les tables data n'ont que la route locale ; app sort via NAT ; public via IGW. ALB et app communiquent par règles SG référencées sur 8080 ; DB 3306 depuis SG app seulement. L'état fourni contient 53 instances de ressources gérées, 2 EC2, 1 RDS, 1 listener HTTP, 6 groupes CloudWatch à rétention 7 jours. RDS chiffrée, privée, Single-AZ, rétention backup 1 jour, protection suppression désactivée. État local historique, non interrogé en direct.

| Fichier actif | Rôle et dépendances |
|---|---|
| versions.tf, .terraform.lock.hcl | Terraform >=1.6 ; AWS 5.100.0, random 3.9.1, HTTP 3.6.3 verrouillés. HTTP déclaré explicitement dans le candidat. |
| variables.tf | Région us-east-1 imposée ; profil LabInstanceProfile, options, coûts. |
| network.tf | VPC, 6 subnets, IGW, routes, NAT EC2, SG, AMI AL2023 épinglée. |
| security-group-rules.tf | Règles ALB/app, DB, Redis, SSM, egress HTTP/HTTPS/SMTP. |
| app.tf | ALB, listener, TG, EC2 privée, template/ASG optionnels, user_data, moved blocks. |
| data.tf | RDS restaurée, subnet group, random ID snapshot final, objet S3 release. |
| s3-external.tf | Noms de deux buckets préexistants ; pas de création ni de politique S3 ici. |
| demo-automation.tf | Snapshot manuel le plus récent, IP poste via HTTP, URL ALB, readiness PowerShell. |
| ssm.tf | Endpoints interface optionnels ; secrets runtime externes, pas de création de rôle IAM. |
| egress-ha.tf, elasticache.tf | NAT Gateways et Redis optionnels, non activés dans l'état fourni. |
| cloudwatch-logs.tf, monitoring.tf | Logs filtrés, dashboard, alarmes, readiness L6. |
| outputs.tf | URL, IDs, endpoint privé et métadonnées ; ne pas publier l'état complet. |
| cloud-init-app.sh.tftpl, l6/ | Installation, services Linux, Nginx, export filtré journald. |

Le ZIP applicatif initial contient 314 fichiers. Tous les fichiers src, migrations et manifestes comparés correspondent octet pour octet aux sources de l'archive originale ; aucun manquant dans cette comparaison. Le candidat régénère l'artefact après modifications. Le bootstrap attend la connectivité NAT, installe SSM si absent (retry), Node.js 22, Bun, Nginx, client MariaDB, swap, télécharge le ZIP S3, vérifie MD5, compile NestJS et frontend, récupère la configuration SSM, crée services systemd et contrôle la santé. L6 installe agent et exporteur ; son échec est visible via l6_ready. Le backend vérifie le schéma et SELECT 1 avant santé. L'AMI fixe est commune à NAT, app et launch template ; ne pas la considérer comme garantie de disponibilité future.

## 3. Audit applicatif

### Backend

Entrée `backend/src/main.ts` → `AppModule`, TypeORM MySQL (synchronize=false), modules Auth/Users/Products/Tables/Reservations/Orders/Client/Loyalty/Notifications/Live. Les contrôleurs complémentaires sont enregistrés dans les modules métier. `schema-readiness.ts` refuse un schéma incomplet ; migrations opérateur, pas de DDL automatique au bootstrap. JWT en cookie HttpOnly, garde de rôle et relecture utilisateur, révocation, contrôle d'origine des mutations, DTO ValidationPipe, vérification e-mail, quotas et mécanismes de concurrence. Socket.IO et Redis optionnel ; S3 pour images, PDFKit pour reçus, Nodemailer/outbox. Ces mécanismes existent dans le code ; leur efficacité intégrale n'est pas certifiée sans E2E et revue de toutes les routes.

Graphe d'imports statiques : 122 fichiers TS sous src ; aucune référence locale non résolue dans ce contrôle, seul main.ts sans import entrant hors tests. Cela ne prouve pas l'absence de code mort à l'échelle des fonctions. Pas de suppression de contrôleur, service, entité, migration ou dépendance métier. Dépendance directe dotenv manquante alors que des scripts l'importent ; elle était résolue transitivement à 18.0.3. Déclarée explicitement dans package.json et lockfile, sans mise à niveau.

### Frontend

Entrées `src/start.ts`, `src/server.ts`, `src/router.tsx`, `src/routeTree.gen.ts` ; routes TanStack, `src/services/api.ts`, store, composants, hooks et tests. React 19, Vite 8, Tailwind 4, Bun lock. Le graphe statique de 70 TS/TSX ne montre pas de module métier isolé ; server.ts et test/setup.ts sont des points d'entrée configurés. L'import CSS `?url` est géré par Vite. `src/data/mock.ts` est réellement importé pour types, libellés et créneaux ; ne pas supprimer sur son nom. Les deux fichiers hero.jpg identiques sont dans deux chemins de distribution distincts : conserver. 2 140 erreurs Prettier corrigées par ESLint --fix sur la copie ; une clause catch vide documentée. Les 39 avertissements React restent à examiner individuellement (27 dépendances de hooks, 12 Fast Refresh), pas de désactivation de règles. 58 tests Vitest réussis avant et après.

### Tests structurels en échec

`node scripts/check-static.cjs` s'arrête au troisième contrôle. Vérification manuelle des 11 prédicats : 9 satisfaits, 2 non satisfaits. Le gérant peut éditer/supprimer les récompenses, mais le libellé « Créer une récompense » est absent et aucun appel UI de création n'a été trouvé ; le POST backend existe. Le serveur affiche les quantités des commandes existantes, mais le libellé « Panier de la table » est absent ; l'interface de commande exceptionnelle est côté gérant. Il faut décider si ces deux parcours sont des exigences toujours valides ou si le test historique est obsolète. Ne pas rendre le test vert artificiellement et ne pas réintroduire de fonctionnalité sans validation métier.

## 4. Registre des risques et anomalies

| ID | Gravité | Constat et preuve | Décision |
|---|---|---|---|
| S01 | Critical si secrets réels/actifs | ZIP original contient backend/.env avec DB_PASSWORD, JWT_SECRET, SMTP_PASSWORD renseignés, état, plans, historique Git. | Exclure de la copie ; vérifier/renouveler les secrets effectivement exposés après soutenance. Ne pas afficher les valeurs. |
| S02 | High | app.tf listener HTTP 80 ; zz-demo.auto.tfvars.json autorise 0.0.0.0/0 ; guest-session.ts désactive Secure en mode HTTP démo. | Conserver profil pour ne pas casser la démo ; comptes fictifs seulement ; HTTPS/ACM et restriction CIDR après. |
| S03 | High | RDS protection suppression codée false alors que variable rds_deletion_protection existe. | Corrigé dans candidat ; le JSON démo conserve false et a priorité. Revoir le profil et plan avant apply. |
| S04 | High potentiel | S3/IAM/SSM externes : politiques, blocage public, chiffrement et permissions effectives non inspectables localement. | Vérifier console et moindre privilège après autorisation. |
| S05 | Medium | TypeORM ne configure pas explicitement TLS MySQL dans app.module.ts. Réseau privé ne remplace pas le chiffrement en transit. | Évaluer TLS RDS/CA en test isolé ; ne pas modifier sans validation. |
| S06 | Medium | État Terraform local et plans dans archive ; état peut contenir métadonnées et secrets, sensitive n'est pas un chiffrement. | Exclu ; protéger l'état, envisager backend distant autorisé et verrouillage. |
| S07 | Medium | Docker Compose publiait MySQL/Redis sur toutes interfaces avec identifiants dev. | Liaison 127.0.0.1 dans candidat ; dev uniquement. |
| S08 | Medium | Rapport Gitleaks historique inclus : 19 détections generic-api-key (9 historique, 8 worktree, 2 package), exit 23 dans les 3 scopes. Plusieurs exemples/fixtures repérés, pas de certification. | Ne pas déclarer clean ; refaire scan masqué et revue, notamment anciens patches et Git. |
| S09 | Medium potentiel | Dépendances nombreuses ; pas de base CVE fraîche ni scan SCA effectué. | npm audit/Bun audit et revue versions dans environnement autorisé ; pas de mise à jour massive. |
| R01 | High | Reconstruction exige snapshot manuel disponible et compatible 049, buckets, SSM, IAM, clé et AMI préexistants. | Guide corrigé ; pas de garantie de redéploiement sans essai isolé. |
| R02 | High | ASG incompatible avec précondition ALB `enable_legacy_app && !enable_asg` ; demo_ready/l6_ready référencent app[0]. | Garder ASG désactivé. Refactorisation HA distincte et autorisée. |
| R03 | Medium | EC2 unique, NAT unique, RDS Single-AZ ; remplacement user_data/ZIP peut interrompre le service. | Fenêtre de maintenance ; options HA à évaluer selon coût Lab. |
| R04 | Medium | AMI épinglée et dépôts NodeSource/DNF/Bun externes ; agent SSM désormais installé avec retry mais démarrage et dépôts restent variables. | Conserver correction actuelle, mise à jour AMI testée, vérifier NAT et logs. |
| R05 | Medium | Variables legacy db_password/jwt_secret non consommées dans profil actuel ; allowed_demo_cidr n'est pas le CIDR ALB principal (IP auto via checkip). | Garder compatibilité ; documenter et revoir après approbation. |
| R06 | Medium | Documentation ancienne décrit HTTPS/ASG/Vite dev, buckets créés et schéma vide, alors que code actuel HTTP/SSR/S3 externe/snapshot. | README et guide actuels centralisés ; historiques conservés et marqués non applicables. |
| R07 | Medium | Deux attentes UI structurelles non satisfaites. | REVIEW métier, pas de modification fonctionnelle arbitraire. |
| R08 | Medium | dotenv importé sans déclaration directe. | FIX manifeste + lockfile existant. |
| R09 | Low | HTTP provider implicite alors que lockfile présent. | FIX déclaration explicite ~>3.6 ; version 3.6.3 conservée, Terraform CLI à revalider. |
| R10 | Low | Lint frontend : formatage et catch vide ; 39 warnings. | FIX formatage/catch ; warnings REVIEW. |
| R11 | Medium | Installateurs V050/L6 et manifeste ancien ; L6 déjà intégré ; manifeste original correspond à 17/17 fichiers, mais devient incompatible après corrections. | Conserver historique en attendant décision ; ne jamais exécuter sur candidat. |
| R12 | Medium | Scripts migration-and-seed (001/002) et migrate-verification (028–049 avec prérequis) ne couvrent pas une base vide complète ; schema-nouvelle-base.sql est une base partielle. | Ne pas promettre fresh install ; préparer procédure complète et tests MySQL isolés. |

Pas de preuve d'une exploitation, ni de vulnérabilité SQLi/XSS/CSRF généralisée. Le contrôle d'origine, les guards, le paramétrage SQL et le filtrage des logs sont des protections observées, pas une certification. Aucun pentest, test de charge, audit IAM live ou scan CVE effectué. Scan heuristique limité des fichiers texte hors caches : pas de motif de clé AWS, clé privée PEM ou token GitHub détecté ; pas de correspondance exacte des secrets .env testés dans les autres textes. Les archives binaires, valeurs encodées, historique et secrets atypiques ne sont pas couverts par ce contrôle. Les données réelles de l'état et des preuves ne sont pas reproduites.

## 5. Nettoyage et corrections

Les décisions sont dans `INVENTAIRE_SOURCE.csv` et `CHANGELOG.md`. Exclusions sûres de la copie : node_modules, .terraform, .git (historique original conservé), builds/caches, fichiers sensibles, .tsbuildinfo, plans, sauvegardes Terraform inactives et preuves locales potentiellement identifiantes. Fusion des README backend/frontend dans le README principal ; remplacement du README Terraform par un renvoi au guide. Suppression dans la copie uniquement de deux doublons exacts non nécessaires : SQL V22 racine (migration canonique conservée) et PPTX 14 slides (PPTX canonique référencé conservé). Les figures LaTeX et les images aux chemins distincts restent.

### Suppressions à approuver (aucune suppression de ces groupes dans le candidat)

- 9 patches V29/V30 racine : historiques, non requis au runtime ; conserver dans l'original, retirer de la livraison finale après accord et scan secrets.
- 13 SQL cumulatives/isolées 039–049 racine : alternatives opérateur ; les 51 migrations backend sont conservées. Vérifier la procédure de migration du professeur avant retrait.
- Deux arbres L3 : 8 fichiers identiques, mais scripts et documentation uniques dans SmartCafe_L3_Terraform ; fusion à décider, conserver les livrables académiques.
- APPLIQUER_CORRECTIF.ps1, CORRECTIF_MANIFEST.json, INSTALLER_L6.ps1, LIRE_AVANT_INSTALLATION* : historiques ; incompatibles avec le candidat, ne pas lancer. Retrait/archivage après accord.
- Rapports CLEANUP_REPORT, TEST_REPORT, HANDOVER, PROJECT_STATUS, FICHIERS_MODIFIES, documentation/audit et anciens guides Terraform : vérifier valeur académique avant fusion/retrait.
- Dépendances et fonctions apparemment anciennes : ne pas supprimer sans tests, imports dynamiques et décision métier. Les migrations, tests, routes générées et lockfiles sont nécessaires à la maintenance.

## 6. Tests exécutés

Environnement Linux, Node 22.16.0, npm 10.9.2, dépendances extraites de l'archive Windows pour tests locaux ; aucune connexion aux services réels. Les tests de syntaxe ne lancent pas les scripts. Les tests frontend sont des tests Vitest/jsdom, pas des parcours navigateur AWS.

| Test | Avant | Après candidat |
|---|---|---|
| Backend tsc --noEmit --incremental false | PASS | PASS |
| Frontend tsc --noEmit | PASS | PASS |
| NestJS build | PASS | PASS |
| Vitest frontend | 13 fichiers, 58/58 PASS | 13 fichiers, 58/58 PASS |
| ESLint frontend | 2141 erreurs, 39 warnings | 0 erreur, 39 warnings, exit 0 |
| Sécurité/réservations node:test | 15/15 PASS | sources backend concernées inchangées |
| Calcul tarifaire | 6/6 PASS | sources concernées inchangées |
| check-static.cjs | FAIL (2 attentes UI sur 11) | non corrigé, attentes à confirmer |
| Bash -n | 4 fichiers PASS | scripts inchangés |
| Node --check | 26 JS/MJS/CJS PASS | scripts inchangés |
| Python ast.parse exporteur | PASS | inchangé |
| npm ls dotenv --depth=0 | transitif seulement (manifestes) | PASS, 18.0.3 déclaré |
| Jest backend | BLOCKED : ts-jest non résolu ; binding Linux unrs-resolver absent | non relancé, dépendances natives manquantes |
| Build frontend Nitro/Vite | BLOCKED : Lightning CSS Linux absent | non relancé, dépendances natives manquantes |
| Backend oxlint | non exécuté : dépendance native Windows | à exécuter après installation Linux/Windows propre |
| Terraform fmt/validate/plan | validate réussi chez utilisateur avant candidat | non exécuté ici : CLI absent ; plan volontairement interdit avant soutenance |
| PowerShell | non exécuté : pwsh absent | à valider Windows |
| MySQL E2E, SMTP, AWS, IAM, restauration, SCA/CVE | non exécutés | à faire après soutenance, sur environnement autorisé |

Les builds et tests réalisés ne garantissent pas le déploiement. Aucun apply/destroy/plan ni migration, aucune écriture AWS, aucune action Git distante. L'archive candidate ne contient pas l'état ni les paramètres privés. Le ZIP applicatif régénéré change le checksum : un futur apply peut remplacer l'EC2 et l'objet S3. Ne pas l'utiliser pour la soutenance actuelle.

## 7. Résumé pour le jury

SmartCafé est une application de gestion de café, frontend React/TanStack et backend NestJS/MySQL. Le réseau AWS isole l'application et la base dans des sous-réseaux privés ; ALB reçoit les requêtes et Nginx route frontend/API ; NAT permet les sorties, S3 conserve les images et releases, SSM fournit configuration et administration, CloudWatch collecte logs filtrés et alarmes. Terraform automatise l'infrastructure, pas la création de tous les prérequis externes. La correction SSM installe l'agent avant de le démarrer ; AMI épinglée commune. Le profil économique L5/L6 est Single-AZ pour RDS et mono-instance app/NAT, pas HA complète. HTTP est réservé à la démonstration. Les tests locaux ont validé TypeScript, build backend et 58 tests frontend ; les tests AWS/DB complets et build frontend Linux de cette copie restent à faire.
