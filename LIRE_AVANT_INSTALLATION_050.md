# SmartCafé — Correctif Réclamations & UX 050

Base : SmartCafe_V30_finalisation_049.zip (archive cumulative du 09/12/2026, et non projet complet). Ce ZIP contient uniquement les fichiers modifiés ou nouveaux. Il ne remplace pas tout le projet local. Aucune modification Terraform, AWS, .env, dump SQL ou dépendance.

## Installation Windows
1. Extraire ce ZIP dans un nouveau dossier. Arrêter le frontend et le backend de développement. Sauvegarder les sources locales.
2. Depuis le dossier extrait, lancer :

```powershell
$project = "C:\Users\Fedif\Desktop\SmartCafe\SmartCafe"
powershell -NoProfile -ExecutionPolicy Bypass -File .\APPLIQUER_CORRECTIF.ps1 -ProjectRoot $project -CheckOnly
```

Si aucun conflit n'est signalé :

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\APPLIQUER_CORRECTIF.ps1 -ProjectRoot $project
```

Le script compare les empreintes normalisées avec la version de référence, sauvegarde les fichiers qu'il remplace et refuse de toucher aux modifications locales incompatibles. En cas de conflit, fusionner au lieu de forcer. Script Windows repris du correctif 049, non exécuté dans cet environnement Linux.

## Fonctionnement
- Les trois espaces partagent CustomerMessages. Plus de sujet ni de filtre/statut visible ; recherche par motif, numéro, description et réponses ; conversation avec messages distincts et état vide.
- Sujet et statut restent en base et les anciens clients API sont compatibles. Pour une création sans sujet, le motif (ou OTHER) sert de valeur interne. Le gérant répond sans modifier le statut. Les anciennes réclamations fermées restent en lecture seule côté client/guest, conformément à l'autorisation existante. Les règles d'appartenance, quotas, codes privés et notifications sont préservées dans le code.
- FeedbackAlert / FieldFeedback, Sonner harmonisé, erreurs de mail ciblées, traductions de validation et filtre des réponses API (messages inconnus génériques). Les champs hors des routes traitées gardent leur validation existante. Les toasts sont fermables ; les alertes inline persistent. Pas de garantie de couverture exhaustive de chaque formulaire de l'application complète.
- Aucune migration SQL nécessaire : colonnes historiques conservées. Le label 050 est un numéro de correctif, pas une migration de schéma.

## Vérifications effectuées
- Analyse syntaxique par TypeScript de 57 sources TS/TSX : 0 erreur.
- 15 assertions isolées réussies avec le contrôleur réel transpilé et des doubles SQL/décorateurs : création client, guest réservation et guest commande, réponse gérant sans statut, refus réponse vide, refus accès autre client, messages API.
- Tests Vitest ajoutés (5 scénarios) et scénario E2E backend enrichi ; non exécutés ici. Le ZIP 049 est partiel : package.json, tsconfig, dépendances et plusieurs composants de base absents. Lint, typecheck complet, builds, MySQL réel et navigateur non exécutés. Pas de validation AWS. Vérifier impérativement sur le projet complet.

## Validation sur le PC
Configurer une base locale de test, jamais RDS, et ne pas publier les secrets. Dans backend : `npm run lint`, `npm run build`, `npx tsc --noEmit`, `node --experimental-vm-modules node_modules/jest/bin/jest.js --runInBand`. Pour E2E MySQL dédié, utiliser `node scripts/test-isolated-mysql.mjs` selon AGENTS.md. Dans frontendcafe : `bun run build`, `bun run test`, `bunx tsc --noEmit`, `bun run lint` si le script existe. Tester manuellement les 3 rôles et les petits écrans, les erreurs de connexion/email, commandes et réservations. Démarrer backend avec `npm run start:dev` et frontend avec `bun run dev -- --port 5173 --strictPort` dans deux terminaux.

## Préparer le déploiement après validation
Depuis terraform-l5 : `powershell -NoProfile -ExecutionPolicy Bypass -File scripts\02-package-app.ps1`. Vérifier app_artifacts/smartcafe-app.zip et exclusion des secrets. Ne pas lancer Terraform automatiquement : le dernier destroy a supprimé l'infrastructure, le nouveau DNS exige un certificat adapté et la restauration RDS doit être configurée. Réutiliser le snapshot final `smartcafe-l5-final-1e5f35e3` et les secrets SSM existants ; vérifier images et protections S3. Ne jamais remplacer les données de production par la base locale de test.

## Fichiers concernés
- `backend/src/complaints/complaints.controller.ts`
- `backend/test/business.e2e-spec.ts`
- `frontendcafe/src/components/shared/CustomerMessages.tsx`
- `frontendcafe/src/components/shared/FeedbackAlert.tsx`
- `frontendcafe/src/components/shared/OrderApprovals.tsx`
- `frontendcafe/src/lib/api-feedback.ts`
- `frontendcafe/src/lib/guest-notifications.tsx`
- `frontendcafe/src/routes/__root.tsx`
- `frontendcafe/src/routes/client.tsx`
- `frontendcafe/src/routes/connexion.tsx`
- `frontendcafe/src/routes/menu.tsx`
- `frontendcafe/src/routes/reclamations.tsx`
- `frontendcafe/src/routes/reservation.tsx`
- `frontendcafe/src/routes/suivi.tsx`
- `frontendcafe/src/services/api.ts`
- `frontendcafe/src/styles.css`
- `frontendcafe/src/test/complaints-v050.test.tsx`
