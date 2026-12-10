// Run from backend, against a backed-up database, before enabling verification.
import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import mysql from 'mysql2/promise';
const db = await mysql.createConnection({host:process.env.DB_HOST ?? '127.0.0.1',port:Number(process.env.DB_PORT ?? 3306),user:process.env.DB_USERNAME ?? 'smartcafe_user',password:process.env.DB_PASSWORD ?? '',database:process.env.DB_DATABASE ?? 'smartcafe_db',multipleStatements:true});
try {
  const [[{ acquired }]] = await db.query("SELECT GET_LOCK(CONCAT('smartcafe:migrate:',DATABASE()),60) acquired");
  if (Number(acquired)!==1) throw new Error('Migration déjà en cours. Réessayer après sa fin.');
  // Fail rather than merge or delete accounts if normalization would collide.
  const [duplicates] = await db.query('SELECT COUNT(*) AS n FROM (SELECT LOWER(TRIM(email)) FROM users GROUP BY LOWER(TRIM(email)) HAVING COUNT(*) > 1) AS d');
  if (Number(duplicates[0].n)) throw new Error('E-mails normalisés en conflit : résolution manuelle nécessaire. Aucun compte supprimé.');
  const [indexes] = await db.query("SELECT INDEX_NAME FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='users' GROUP BY INDEX_NAME HAVING MAX(NON_UNIQUE)=0 AND COUNT(*)=1 AND MAX(COLUMN_NAME)='email'");
  if (!indexes.length) throw new Error('Contrainte UNIQUE email absente : corriger le schéma avant la migration.');
  await db.query('UPDATE users SET email=LOWER(TRIM(email)) WHERE id > 0 AND BINARY email <> BINARY LOWER(TRIM(email))');
  await db.query(await readFile(new URL('../migrations/20261204_028_email_verification.sql',import.meta.url),'utf8'));
  await db.query(await readFile(new URL('../migrations/20261204_029_guest_email_verification.sql',import.meta.url),'utf8'));
  for (const file of ['20261208_030_complaints.sql','20261208_031_complaint_replies.sql','20261208_032_order_accepted.sql','20261208_034_staff_roles.sql','20261208_035_card_checkouts.sql']) {
    await db.query(await readFile(new URL('../migrations/'+file,import.meta.url),'utf8'));
  }
  const [notifRoleCol] = await db.query("SELECT 1 FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='notifications' AND column_name='recipient_role'");
  if (!notifRoleCol.length) await db.query("ALTER TABLE notifications ADD COLUMN recipient_role VARCHAR(20) NULL DEFAULT NULL AFTER recipient_user_id, ADD INDEX ix_notification_role (recipient_role, created_at)");
  await db.query(await readFile(new URL('../migrations/20261208_038_tpe_payments.sql',import.meta.url),'utf8'));
  const costMigration=await readFile(new URL('../migrations/20261208_036_product_cost_and_occupancy.sql',import.meta.url),'utf8');
  for (const statement of costMigration.split(';').map(s=>s.trim()).filter(Boolean)) {
    const add=/^ALTER TABLE (\w+)\s+ADD COLUMN (\w+)/i.exec(statement);
    if (add) {
      const [columns]=await db.query('SELECT 1 FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name=? AND column_name=?',[add[1],add[2]]);
      if (columns.length) continue;
    }
    await db.query(statement);
  }
  const [tips] = await db.query("SELECT 1 FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='payment_records' AND column_name='tip'");
  if (!tips.length) await db.query(await readFile(new URL('../migrations/20261208_033_payment_tip.sql',import.meta.url),'utf8'));
  await db.query(await readFile(new URL('../migrations/20261208_039_reservation_expiry_index.sql',import.meta.url),'utf8'));
  for(const file of ['20261208_040_reservation_mail_events.sql','20261208_041_consumption_session.sql','20261208_042_order_protection.sql','20261208_043_order_approvals.sql','20261208_044_exception_codes.sql','20261208_045_table_email_access.sql','20261208_046_table_access_requests.sql','20261209_047_staff_history.sql','20261209_048_shared_guest_quotas.sql','20261209_049_coffee_flavors.sql']) await db.query(await readFile(new URL('../migrations/'+file,import.meta.url),'utf8'));
  console.log('Migration vérification e-mail appliquée. Aucun compte déclaré vérifié automatiquement.');
} finally { await db.end(); }
