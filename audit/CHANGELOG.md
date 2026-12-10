# Changelog — copie candidate SmartCafé

**65 fichiers originaux modifiés**, dont 55 frontend (formatage et commentaire catch). 19 fichiers hors principaux caches exclus de la copie. Aucun fichier original supprimé.

## Fichiers modifiés

- `README.md` — Documentation centralisée et alignée sur le profil actuel.
- `backend/package-lock.json` — Déclarer dotenv 18.0.3, déjà résolu dans le lockfile.
- `backend/package.json` — Déclarer dotenv 18.0.3, déjà résolu dans le lockfile.
- `docker-compose.yml` — Limiter MySQL et Redis locaux à loopback.
- `frontendcafe/src/components/layout/SessionLayout.tsx` — ESLint/Prettier auto-fix ; commentaire catch vide si OrderApprovals.tsx ; tests repassés.
- `frontendcafe/src/components/layout/SiteHeader.tsx` — ESLint/Prettier auto-fix ; commentaire catch vide si OrderApprovals.tsx ; tests repassés.
- `frontendcafe/src/components/menu/ProductCard.tsx` — ESLint/Prettier auto-fix ; commentaire catch vide si OrderApprovals.tsx ; tests repassés.
- `frontendcafe/src/components/shared/AdminUsers.tsx` — ESLint/Prettier auto-fix ; commentaire catch vide si OrderApprovals.tsx ; tests repassés.
- `frontendcafe/src/components/shared/CoffeeFlavorManager.tsx` — ESLint/Prettier auto-fix ; commentaire catch vide si OrderApprovals.tsx ; tests repassés.
- `frontendcafe/src/components/shared/CustomerMessages.tsx` — ESLint/Prettier auto-fix ; commentaire catch vide si OrderApprovals.tsx ; tests repassés.
- `frontendcafe/src/components/shared/FeedbackAlert.tsx` — ESLint/Prettier auto-fix ; commentaire catch vide si OrderApprovals.tsx ; tests repassés.
- `frontendcafe/src/components/shared/FloorPlanEditor.tsx` — ESLint/Prettier auto-fix ; commentaire catch vide si OrderApprovals.tsx ; tests repassés.
- `frontendcafe/src/components/shared/ManagerOrders.tsx` — ESLint/Prettier auto-fix ; commentaire catch vide si OrderApprovals.tsx ; tests repassés.
- `frontendcafe/src/components/shared/NotificationBell.tsx` — ESLint/Prettier auto-fix ; commentaire catch vide si OrderApprovals.tsx ; tests repassés.
- `frontendcafe/src/components/shared/OrderApprovals.tsx` — ESLint/Prettier auto-fix ; commentaire catch vide si OrderApprovals.tsx ; tests repassés.
- `frontendcafe/src/components/shared/PaymentChoice.tsx` — ESLint/Prettier auto-fix ; commentaire catch vide si OrderApprovals.tsx ; tests repassés.
- `frontendcafe/src/components/shared/ReceiptButton.tsx` — ESLint/Prettier auto-fix ; commentaire catch vide si OrderApprovals.tsx ; tests repassés.
- `frontendcafe/src/components/shared/RoleGuard.tsx` — ESLint/Prettier auto-fix ; commentaire catch vide si OrderApprovals.tsx ; tests repassés.
- `frontendcafe/src/components/shared/StaffFinance.tsx` — ESLint/Prettier auto-fix ; commentaire catch vide si OrderApprovals.tsx ; tests repassés.
- `frontendcafe/src/components/shared/StaffOrderHistory.tsx` — ESLint/Prettier auto-fix ; commentaire catch vide si OrderApprovals.tsx ; tests repassés.
- `frontendcafe/src/components/shared/TablePerformance.tsx` — ESLint/Prettier auto-fix ; commentaire catch vide si OrderApprovals.tsx ; tests repassés.
- `frontendcafe/src/components/shared/TablePresenceRequests.tsx` — ESLint/Prettier auto-fix ; commentaire catch vide si OrderApprovals.tsx ; tests repassés.
- `frontendcafe/src/data/mock.ts` — ESLint/Prettier auto-fix ; commentaire catch vide si OrderApprovals.tsx ; tests repassés.
- `frontendcafe/src/hooks/use-live-connection.ts` — ESLint/Prettier auto-fix ; commentaire catch vide si OrderApprovals.tsx ; tests repassés.
- `frontendcafe/src/hooks/use-live-updates.ts` — ESLint/Prettier auto-fix ; commentaire catch vide si OrderApprovals.tsx ; tests repassés.
- `frontendcafe/src/lib/api-feedback.ts` — ESLint/Prettier auto-fix ; commentaire catch vide si OrderApprovals.tsx ; tests repassés.
- `frontendcafe/src/lib/coffee-flavors.ts` — ESLint/Prettier auto-fix ; commentaire catch vide si OrderApprovals.tsx ; tests repassés.
- `frontendcafe/src/lib/error-reporting.ts` — ESLint/Prettier auto-fix ; commentaire catch vide si OrderApprovals.tsx ; tests repassés.
- `frontendcafe/src/lib/guest-notifications.tsx` — ESLint/Prettier auto-fix ; commentaire catch vide si OrderApprovals.tsx ; tests repassés.
- `frontendcafe/src/lib/guest-session-queue.ts` — ESLint/Prettier auto-fix ; commentaire catch vide si OrderApprovals.tsx ; tests repassés.
- `frontendcafe/src/lib/notification-navigation.tsx` — ESLint/Prettier auto-fix ; commentaire catch vide si OrderApprovals.tsx ; tests repassés.
- `frontendcafe/src/lib/payment-money.ts` — ESLint/Prettier auto-fix ; commentaire catch vide si OrderApprovals.tsx ; tests repassés.
- `frontendcafe/src/lib/reservation-form.ts` — ESLint/Prettier auto-fix ; commentaire catch vide si OrderApprovals.tsx ; tests repassés.
- `frontendcafe/src/lib/role-routing.ts` — ESLint/Prettier auto-fix ; commentaire catch vide si OrderApprovals.tsx ; tests repassés.
- `frontendcafe/src/lib/store.tsx` — ESLint/Prettier auto-fix ; commentaire catch vide si OrderApprovals.tsx ; tests repassés.
- `frontendcafe/src/routes/__root.tsx` — ESLint/Prettier auto-fix ; commentaire catch vide si OrderApprovals.tsx ; tests repassés.
- `frontendcafe/src/routes/barista.tsx` — ESLint/Prettier auto-fix ; commentaire catch vide si OrderApprovals.tsx ; tests repassés.
- `frontendcafe/src/routes/client.tsx` — ESLint/Prettier auto-fix ; commentaire catch vide si OrderApprovals.tsx ; tests repassés.
- `frontendcafe/src/routes/connexion.tsx` — ESLint/Prettier auto-fix ; commentaire catch vide si OrderApprovals.tsx ; tests repassés.
- `frontendcafe/src/routes/gerant.tsx` — ESLint/Prettier auto-fix ; commentaire catch vide si OrderApprovals.tsx ; tests repassés.
- `frontendcafe/src/routes/index.tsx` — ESLint/Prettier auto-fix ; commentaire catch vide si OrderApprovals.tsx ; tests repassés.
- `frontendcafe/src/routes/menu.tsx` — ESLint/Prettier auto-fix ; commentaire catch vide si OrderApprovals.tsx ; tests repassés.
- `frontendcafe/src/routes/reclamations.tsx` — ESLint/Prettier auto-fix ; commentaire catch vide si OrderApprovals.tsx ; tests repassés.
- `frontendcafe/src/routes/reservation.tsx` — ESLint/Prettier auto-fix ; commentaire catch vide si OrderApprovals.tsx ; tests repassés.
- `frontendcafe/src/routes/serveur.tsx` — ESLint/Prettier auto-fix ; commentaire catch vide si OrderApprovals.tsx ; tests repassés.
- `frontendcafe/src/routes/suivi.tsx` — ESLint/Prettier auto-fix ; commentaire catch vide si OrderApprovals.tsx ; tests repassés.
- `frontendcafe/src/services/api.ts` — ESLint/Prettier auto-fix ; commentaire catch vide si OrderApprovals.tsx ; tests repassés.
- `frontendcafe/src/test/api-client.test.ts` — ESLint/Prettier auto-fix ; commentaire catch vide si OrderApprovals.tsx ; tests repassés.
- `frontendcafe/src/test/barista-names.test.tsx` — ESLint/Prettier auto-fix ; commentaire catch vide si OrderApprovals.tsx ; tests repassés.
- `frontendcafe/src/test/complaints-v050.test.tsx` — ESLint/Prettier auto-fix ; commentaire catch vide si OrderApprovals.tsx ; tests repassés.
- `frontendcafe/src/test/exception-code.test.tsx` — ESLint/Prettier auto-fix ; commentaire catch vide si OrderApprovals.tsx ; tests repassés.
- `frontendcafe/src/test/guest-notifications.test.tsx` — ESLint/Prettier auto-fix ; commentaire catch vide si OrderApprovals.tsx ; tests repassés.
- `frontendcafe/src/test/manager-notifications.test.tsx` — ESLint/Prettier auto-fix ; commentaire catch vide si OrderApprovals.tsx ; tests repassés.
- `frontendcafe/src/test/payment-review.test.ts` — ESLint/Prettier auto-fix ; commentaire catch vide si OrderApprovals.tsx ; tests repassés.
- `frontendcafe/src/test/payment-snapshot.test.ts` — ESLint/Prettier auto-fix ; commentaire catch vide si OrderApprovals.tsx ; tests repassés.
- `frontendcafe/src/test/payment-staff.test.tsx` — ESLint/Prettier auto-fix ; commentaire catch vide si OrderApprovals.tsx ; tests repassés.
- `frontendcafe/src/test/reservation-form.test.ts` — ESLint/Prettier auto-fix ; commentaire catch vide si OrderApprovals.tsx ; tests repassés.
- `frontendcafe/src/test/reservation-page.test.tsx` — ESLint/Prettier auto-fix ; commentaire catch vide si OrderApprovals.tsx ; tests repassés.
- `frontendcafe/src/test/table-presence.test.tsx` — ESLint/Prettier auto-fix ; commentaire catch vide si OrderApprovals.tsx ; tests repassés.
- `terraform-l5/.terraform.lock.hcl` — Provider HTTP déclaré explicitement, version verrouillée inchangée.
- `terraform-l5/README.md` — Documentation centralisée et alignée sur le profil actuel.
- `terraform-l5/app_artifacts/smartcafe-app.zip` — ZIP applicatif régénéré à partir des entrées originales, sources modifiées et README fusionnés ; vérification octet par octet.
- `terraform-l5/data.tf` — Utiliser rds_deletion_protection au lieu de false codé en dur.
- `terraform-l5/terraform.tfvars.example` — Exemple aligné avec le profil HTTP et les prérequis externes.
- `terraform-l5/versions.tf` — Provider HTTP déclaré explicitement, version verrouillée inchangée.

## Exclusions hors caches

- `SmartCafe_V22_MIGRATION_TELEPHONE.sql` — Doublon SHA-256 exact de backend/migrations/022_reservations_sans_telephone.sql.
- `backend/.env` — Configuration locale ou état/plan potentiellement sensible; ne pas redistribuer.
- `backend/README.md` — MERGE : documentation utile intégrée au README principal ; template NestJS obsolète.
- `backend/tsconfig.build.tsbuildinfo` — Cache de compilation TypeScript, régénérable.
- `docs/Soutenance_L5/Presentation_SmartCafe_14_slides.pptx` — Doublon SHA-256 exact de SmartCafe_L5_Soutenance_15_minutes.pptx (nom canonique référencé).
- `frontendcafe/README.md` — MERGE : contenu court intégré au README principal.
- `terraform-l5/alb-bootstrap.tfplan` — Configuration locale ou état/plan potentiellement sensible; ne pas redistribuer.
- `terraform-l5/app.tf.before-alb-bootstrap` — Copie de sauvegarde Terraform non chargée comme fichier .tf ; original conservé.
- `terraform-l5/app.tf.before-ebs-fix` — Copie de sauvegarde Terraform non chargée comme fichier .tf ; original conservé.
- `terraform-l5/data.tf.http-backup` — Copie de sauvegarde Terraform non chargée comme fichier .tf ; original conservé.
- `terraform-l5/fix.tfplan` — Configuration locale ou état/plan potentiellement sensible; ne pas redistribuer.
- `terraform-l5/l6-evidence/audit-git-masque.json` — Preuve locale potentiellement identifiante ; conserver dans original privé, ne pas redistribuer.
- `terraform-l5/l6-evidence/security-groups.json` — Preuve locale potentiellement identifiante ; conserver dans original privé, ne pas redistribuer.
- `terraform-l5/network.tf.before-ebs-fix` — Copie de sauvegarde Terraform non chargée comme fichier .tf ; original conservé.
- `terraform-l5/smartcafe-recovery.tfplan` — Configuration locale ou état/plan potentiellement sensible; ne pas redistribuer.
- `terraform-l5/smartcafe.tfplan` — Configuration locale ou état/plan potentiellement sensible; ne pas redistribuer.
- `terraform-l5/terraform.tfstate` — Configuration locale ou état/plan potentiellement sensible; ne pas redistribuer.
- `terraform-l5/terraform.tfstate.backup` — Configuration locale ou état/plan potentiellement sensible; ne pas redistribuer.
- `terraform-l5/terraform.tfvars` — Configuration locale ou état/plan potentiellement sensible; ne pas redistribuer.

## Exclusions générées

57 676 fichiers de node_modules, .terraform, .git, builds/caches non redistribués. Historique et projet original intacts.

## Fichiers conservés / à revoir

Voir INVENTAIRE_SOURCE.csv (KEEP/REVIEW). Les anciens correctifs, SQL cumulatives, scripts d’installation et documents académiques restent en place jusqu’à décision. Ne pas lancer les installateurs historiques.

## Artefact applicatif

312 entrées, contenu vérifié octet par octet. Le checksum change ; un futur apply peut remplacer l’EC2.

## Validation

TypeScript backend/frontend, build NestJS, 58 tests Vitest et ESLint (0 erreur, 39 warnings) réussis après modifications. Les autres limites et tests sont décrits dans RAPPORT_AUDIT.md. Aucun accès AWS, aucune migration.
