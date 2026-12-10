# V051 — L6

- Nouveau `cloudwatch-logs.tf` : six groupes, rétention 7 jours, contrôle de livraison après readiness HTTP, outputs non secrets.
- `monitoring.tf` : dashboard, alarmes disponibilité/CPU/RDS, alarme de secours 5xx sur métrique issue des logs; adresses des ressources L5 conservées.
- `l6/install-logging.sh.tftpl`, `l6/journal-export.py` : déploiement Agent et export systemd avec filtrage strict des données, accès Nginx sans URL/token/cookies; endpoint 503 de test strictement loopback. Payload compressé et limité.
- Scripts 07, 08, 09, 09b, 10 et auxiliaires : audit masqué, tests bornés, vérifications AWS lecture seule et réception de logs.
- Installateur : contrôle préalable version HTTP, sauvegarde privée, suppression de variables TLS réellement inutilisées, archivage réversible d'anciens plans/scripts si non utilisés, active monitoring et SSH off, restreint wildcard HTTP par défaut. Ne modifie pas data.tf, réseau de base, bucket, state, frontend/backend ou ZIP actif.
- Documentation de sécurité et démonstration. Rien n'a été exécuté sur AWS dans cette intervention. Validation Terraform/PowerShell et preuves AWS restent à réaliser sur le PC.
