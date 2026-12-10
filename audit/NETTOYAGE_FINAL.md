# SmartCafé — Nettoyage phase 2 (10 décembre 2026)

## Périmètre et sécurité
Copie indépendante de SmartCafe-Audit-Candidat. Aucun accès AWS, aucune commande terraform plan/apply/destroy, aucune migration, aucun accès MySQL/SMTP réel. L'archive d'origine et le candidat précédent restent inchangés. Cette version n'est pas déployée et n'est pas une certification de production. Le rapport RAPPORT_AUDIT.md et l'inventaire SOURCE décrivent la phase 1 ; le présent document prévaut pour les résultats de phase 2.

## Nettoyage autorisé
- 9 patches V29/V30 retirés ; aucune référence d'exécution active retrouvée. Les anciennes versions restent dans l'archive précédente.
- 13 fichiers SQL racine retirés : chaque migration 039–049 contenue dans ces fichiers est intégralement présente dans les migrations canoniques, comparaison textuelle effectuée avant suppression. Les 51 migrations de backend/migrations sont conservées (voir inventaire).
- 7 anciens installateurs, manifestes et instructions retirés. L6 est déjà intégré ; aucun script Terraform actif n'a été supprimé. Les instructions actuelles sont dans README et GUIDE_DEPLOIEMENT_RESTAURATION.
- 6 rapports racine fusionnés dans documentation/HISTORIQUE_LIVRAISONS.md avec déduplication de blocs textuels identiques ; les résultats historiques ne sont pas des preuves actuelles. Les documents universitaires, diagrammes, PDF, PPTX et rapport LaTeX restent présents. Les guides spécialisés (L3, L6, UML) ne sont pas des doublons du README principal.
- Fusion L3 : 7 fichiers infra et README identiques octet pour octet ; les 4 scripts PowerShell et le guide de démonstration uniques sont déplacés dans historique-L3. L'ancien dossier est retiré ; le README L3 est renommé. Aucun script L3 n'a été exécuté.
- Cache .wrangler/deploy/config.json retiré, car il pointait vers une sortie de build Windows absente. Les fichiers de configuration sources sont conservés.
- Le CSV SUPPRESSIONS_ET_FUSIONS détaille les anciens chemins, motifs et SHA-256. Les trois anciens modules React .tsx renommés/scindés sont listés dans le diff de phase 2, et non dans ce CSV de nettoyage documentaire.

## React : 39 avertissements corrigés
- 27 avertissements exhaustive-deps : stabilisation des callbacks de chargement, dépendances primitives, conservation des invalidations de requêtes asynchrones, lecture de la dernière valeur via refs pour les effets déclenchés uniquement par une navigation ou une transition d'autorisation. Pas de relance automatique infinie sur une erreur d'autorisation. Le clearCart du store est stable.
- 12 avertissements Fast Refresh : séparation des providers de leurs contextes/hooks et fonctions utilitaires, extraction de useMyApprovals dans hooks/use-my-approvals.ts, retrait de l'export buttonVariants non référencé. Les imports de production et de tests sont ajustés. Aucun changement des règles ESLint.
- Tests frontend existants : 58/58 après refactorisation. Les changements sont locaux ; les parcours navigateur complets restent à valider.

## Deux attentes UI
1. Création de récompense : l'API POST /loyalty/rewards existait déjà et est réservée au rôle gerant par JwtCookieGuard et RolesGuard. L'interface du gérant permettait uniquement de modifier/supprimer. Ajout ciblé de CreateRewardForm, client API createReward, contrôle des champs selon DTO et INT UNSIGNED, verrou contre soumission concurrente, affichage des erreurs, actualisation après succès. Aucun changement de backend ni de permissions. Les cinq tests ajoutés vérifient le contrat HTTP et le composant (succès, rejet, validation, double clic). La création réelle en MySQL reste à tester ; le verrou client n'est pas une garantie d'idempotence en cas de réponse réseau perdue.
2. Panier de la table côté serveur : l'ancien contrôle recherche un libellé absent. Le serveur affiche les lignes des commandes existantes, encaisse et délivre les codes d'autorisation ; la commande exceptionnelle est explicitement réservée au gérant. L'API POST /orders accepte aussi le serveur pour les commandes normales, mais les livrables actuels ne précisent pas le parcours de saisie attendu, les règles de table ni l'UX d'approbation. Décision conservatrice : ne pas ajouter un nouveau parcours de commande serveur sans validation métier. Le contrôle reste en échec, pas de suppression de l'assertion ni de faux libellé. Si confirmé, implémenter un panier normal (pas d'exception gérant), choix table/produits/arômes/quantités, requestKey, limites et validation du backend, tests de droits et d'approbation.

## Tests exécutés sur la copie
| Contrôle | Résultat |
|---|---|
| ESLint frontend --max-warnings 0 | 0 erreur, 0 avertissement |
| TypeScript frontend --noEmit | OK |
| Vitest frontend | 63/63, 14 fichiers de test |
| TypeScript backend --noEmit | OK |
| NestJS build | OK |
| Node sécurité/réservation | 15/15 |
| Node tarifs | 6/6 |
| check-static.cjs | 12/13 (panier serveur en échec) ; 2 contrôles supplémentaires pour le formulaire de récompense |
| bash -n | OK : app et L6 avec variables Terraform remplacées par valeurs factices, heredoc NAT, script L3 |
| Syntaxe Python exporter L6 | OK |
| Build frontend SSR Linux | Bloqué : module natif lightningcss.linux-x64-gnu.node absent des dépendances Windows fournies |
| Jest backend | Bloqué : résolution ts-jest, même avec chemin explicite lors d'une seconde tentative |
| Terraform fmt/validate de cette copie | Non exécutés : Terraform Linux absent ; les fichiers .tf/.tftpl sont inchangés depuis le candidat |
| PowerShell | Non exécuté : pwsh absent |
| Tests d'intégration MySQL/AWS et audit dynamique | Non exécutés, conformément aux contraintes |
| Scan de motifs secrets | Aucun motif AWS access key, clé privée PEM, token GitHub ou JWT littéral détecté dans les fichiers texte examinés ; ce scan limité n'est pas Gitleaks et ne garantit pas l'absence de secrets |

Les dépendances de test ont été réutilisées localement depuis l'extraction précédente, sans installation réseau ; pas de preuve d'installation fraîche depuis les lockfiles. Node 22.16.0, Vitest 4.1.11. Les résultats sont valables pour ces tests et cet environnement, pas pour le déploiement AWS.

## Déploiement
Le ZIP applicatif terraform-l5/app_artifacts/smartcafe-app.zip a été reconstruit à partir des sources actuelles avec les exclusions du script 02-package-app.ps1, vérifié par CRC et comparaison des octets de toutes les entrées. Les migrations sont présentes. Le changement du checksum déclenchera un nouvel artefact S3 et peut remplacer l'EC2 applicative si appliqué. Ne pas remplacer le dossier Terraform de soutenance par cette archive. Les fichiers privés et le state sont volontairement absents. L'AMI fixe et le correctif SSM sont conservés. Avant une future mise en service : installation propre, build SSR, tests locaux, Terraform validate et plan privé avec accord, restauration RDS et vérification des prérequis externes. Voir le guide.
