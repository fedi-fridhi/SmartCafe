# SmartCafé V30 — migration 047
Correctif cumulatif, 128 fichiers, 38 modifiés/ajoutés par rapport au ZIP 046.
1. Arrêter NestJS et Vite, sauvegarder la base. Vérifier COMMIT/ROLLBACK des transactions Workbench.
2. Exécuter APPLIQUER_CORRECTIF.ps1 -ProjectRoot <chemin> -CheckOnly, puis sans CheckOnly uniquement sans conflits.
3. Exécuter SmartCafe_migration_047_seule.sql si 039–046 installées; sinon script cumulatif. Sélectionner le SQL entier dans Workbench. En cas d'erreur, arrêter et examiner Action Output.
4. Vérifier `SHOW TABLES LIKE 'notification_user_state';`, `SHOW TABLES LIKE 'guest_notification_state';`, `SHOW TABLES LIKE 'order_staff_archive';`, `SHOW COLUMNS FROM payment_records WHERE Field IN ('recorded_by_name','cash_received','cash_change');`, `SHOW COLUMNS FROM email_outbox WHERE Field IN ('reservation_id','order_id');`.
5. Conserver .env; SMTP_ENABLED=true et PUBLIC_APP_URL doivent être corrects pour Gmail. Redémarrer.
6. Voir TEST_REPORT.md pour les tests et limitations. 70 contrôles backend et 47 tests frontend réussis, TypeScript PASS; MySQL/Gmail/Redis/AWS/navigateur non validés, build Linux bloqué lightningcss.

## Fichiers modifiés dans cette intervention
- `CLEANUP_REPORT.md`
- `HANDOVER.md`
- `TEST_REPORT.md`
- `backend/migrations/20261209_047_staff_history.sql`
- `backend/scripts/migrate-verification.mjs`
- `backend/scripts/test-notification-ux.mjs`
- `backend/scripts/test-reservation-live-consumption.mjs`
- `backend/scripts/test-staff-history.mjs`
- `backend/src/auth/guest-session.controller.ts`
- `backend/src/email/email-outbox.entity.ts`
- `backend/src/email/email.service.ts`
- `backend/src/email/order-mail.ts`
- `backend/src/notifications/notifications.controller.ts`
- `backend/src/notifications/notifications.service.spec.ts`
- `backend/src/notifications/notifications.service.ts`
- `backend/src/orders/dto/record-payment.dto.ts`
- `backend/src/orders/orders.controller.ts`
- `backend/src/orders/orders.module.ts`
- `backend/src/orders/orders.service.ts`
- `backend/src/orders/payment-money.ts`
- `backend/src/orders/payment-record.entity.ts`
- `backend/src/orders/receipt-pdf.ts`
- `backend/src/orders/staff-history.ts`
- `backend/src/orders/tpe-payments.controller.ts`
- `backend/src/schema-readiness.ts`
- `documentation/diagrams/STAFF_HISTORY_V30.puml`
- `frontendcafe/src/components/shared/NotificationBell.tsx`
- `frontendcafe/src/components/shared/ReceiptButton.tsx`
- `frontendcafe/src/components/shared/StaffFinance.tsx`
- `frontendcafe/src/components/shared/StaffOrderHistory.tsx`
- `frontendcafe/src/lib/guest-notifications.tsx`
- `frontendcafe/src/routes/barista.tsx`
- `frontendcafe/src/routes/gerant.tsx`
- `frontendcafe/src/routes/serveur.tsx`
- `frontendcafe/src/routes/suivi.tsx`
- `frontendcafe/src/services/api.ts`
- `frontendcafe/src/test/barista-names.test.tsx`
- `frontendcafe/src/test/manager-notifications.test.tsx`

Aucun fichier métier ni dépendance supprimé. Aucun push ou déploiement.
