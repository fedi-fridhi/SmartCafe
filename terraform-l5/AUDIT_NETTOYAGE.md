# Audit de départ et nettoyage V051 (lecture seule avant installation)

## Périmètre et écart de version
L'archive SmartCafe2.rar fournie contient 58 087 fichiers (environ 1,30 Go décompressés). La copie examinée est l'ancienne version V050 HTTPS, et non la version HTTP locale confirmée par les logs Terraform ultérieurs. L'installateur refuse cette ancienne configuration. Il patche la configuration HTTP actuelle, préserve les fichiers métier et le ZIP applicatif actif. Le dossier local du poste Windows et le compte AWS ne sont pas accessibles depuis l'environnement de préparation du correctif.

## Inventaire
| Catégorie | Éléments | Décision |
|---|---|---|
| Nécessaires | app.tf, network.tf, data.tf, security-group-rules.tf, s3-external.tf, versions.tf, .terraform.lock.hcl, cloud-init, scripts 01 à 06, demo-ready.ps1, ZIP actuel | Conserver; adapter uniquement les points L6 prévus |
| Obsolètes site TLS | scripts/demo-leaf.ps1, variables acm_certificate_arn/public_app_url si sans référence, valeurs tfvars correspondantes | Archiver script; enlever déclarations/valeurs devenues inutiles après contrôle |
| Anciens plans et copies | alb-bootstrap.tfplan, smartcafe.tfplan, smartcafe-recovery.tfplan, app.tf.before-alb-bootstrap, app.tf.before-ebs-fix, network.tf.before-ebs-fix | Déplacer vers sauvegarde privée si non référencés et sans modification Git non commitée; ne pas détruire |
| Options L5 | ASG, ElastiCache, NAT HA, SSM endpoints | Inactives pour le profil démo; conserver (pas de preuve qu'elles sont inutiles pour les autres profils) |
| Générés | 56 445 fichiers sous node_modules, 19 868 sous dist, 97 sous .output, 8 sous .terraform (catégories se recoupent) | Exclure des distributions et du patch; garder sur poste pour éviter une réinstallation risquée avant soutenance |
| Historiques | correctifs .patch, migrations SQL, rapports, L3, archives anciennes | Garder; utilité historique/récupération non exclue, suppression non justifiée |
| Sensibles | .env, state et backup state, anciens plans; ancien state HTTPS avec clé privée | Ne jamais publier ni intégrer au ZIP distribué. State actif conservé. Sauvegardes privées hors dépôt, accès restreint. Rotation si déjà partagé hors personnes autorisées. |

Le nouvel installateur crée un répertoire de sauvegarde dans LOCALAPPDATA et un manifeste exact des fichiers effectivement modifiés/archivés. Il restaure les fichiers si l'installation/validation échoue. Ne pas supprimer le state ou les fichiers locaux indispensables. Aucun apply/destroy/state rm/push exécuté par le correctif.

## Historique Git: scan préliminaire réellement exécuté
Sur les références et reflogs présents dans l'archive : 6 commits, 733 blobs, 714 objets texte analysés, 19 binaires non analysés en profondeur. Aucun identifiant AWS de format recherché, token GitHub reconnaissable, JWT de format recherché ou clé PEM privée détecté par les motifs utilisés. Les motifs d'affectation de secrets ont relevé 129 occurrences, dont 36 à examiner; motifs de champ mot de passe: 29 occurrences dont 6 à examiner (possibles recoupements). Exemples et tests ne sont pas automatiquement classés comme secrets réels. Présence de candidats dans des scripts de tests, docker-compose et anciens correctifs. Pas de conclusion « zéro secret ».

Sur l'ancien ZIP applicatif présent dans l'archive: 314 entrées, 51 fichiers SQL sous backend/migrations, CRC ZIP correct, zéro chemin sensible correspondant aux motifs .env/state/plan/clé privée/credentials. Il ne s'agit pas d'un audit complet du contenu ni du ZIP HTTP actuellement déployé.

La version Gitleaks n'est pas disponible ici, et le téléchargement réseau a échoué. Exécuter `scripts/07-audit-secrets.ps1` sur le poste actuel avec Gitleaks 8.19+; le script effectue trois scans (historique local + reflogs, sources présentes, ZIP applicatif), produit un rapport sans valeurs et retourne une erreur si des candidats nécessitent revue. Un scan négatif ne garantit pas l'absence de secrets dans des branches non récupérées, objets binaires ou encodages non reconnus. Si de véritables secrets sont repérés, révoquer/renouveler, revoir l'historique avec autorisation; aucune réécriture automatique.

## Tests réalisés lors de la fabrication du patch
- Vérification des points d'insertion sur une simulation de la transformation HTTP de l'archive, et du hash normalisé du monitoring.tf ancien.
- Rendu représentatif des deux scripts Bash et `bash -n` réussis; taille représentative user_data environ 15 021 octets, sous 16 KiB; garde Terraform ajoutée.
- Test Python du classement de six événements journald synthétiques, exclusion d'un événement hors périmètre et absence de valeurs synthétiques sensibles dans les enregistrements.
- Aller-retour compression/décompression du bootstrap L6 et vérification CRC du ZIP applicatif ancien.
- Revue statique des références et configuration Terraform; PAS de terraform validate/plan réel, de parser PowerShell, d'agent AWS ou de Gitleaks exécuté ici: outils et accès indisponibles. Le script d'installation exécutera init/fmt/validate sur le poste.
- Aucun test fonctionnel frontend/backend ni test AWS réel effectué avec V051. Les logs de V050 HTTP constituent uniquement une preuve antérieure. Tester les fonctionnalités et deux alarmes après autorisation d'apply.
