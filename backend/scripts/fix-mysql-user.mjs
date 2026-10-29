/**
 * Script de correction des privilèges MySQL.
 * Lit DB_ROOT_PASSWORD depuis .env pour se connecter en root.
 * NE révèle aucun secret dans les logs.
 * Usage: node scripts/fix-mysql-user.mjs
 */
import 'dotenv/config';
import mysql from 'mysql2/promise';

const rootCfg = {
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 3306),
  user: 'root',
  password: process.env.DB_ROOT_PASSWORD ?? '',
};

const targetUser = process.env.DB_USERNAME ?? 'smartcafe_user';
const targetDb   = process.env.DB_DATABASE ?? 'smartcafe_db';
const targetPass = process.env.DB_PASSWORD ?? '';

console.log(`Connexion root → root@${rootCfg.host}:${rootCfg.port}`);

let conn;
try {
  conn = await mysql.createConnection(rootCfg);
  console.log('✅ Connexion root OK');

  // 1. Voir les entrées existantes pour smartcafe_user
  const [existing] = await conn.query(
    "SELECT User, Host, plugin FROM mysql.user WHERE User = ?",
    [targetUser]
  );
  console.log('\nEntrées existantes pour', targetUser + ':');
  if (existing.length === 0) {
    console.log('  ❌ Aucune entrée — utilisateur inexistant');
  } else {
    for (const row of existing) {
      console.log(`  - User: ${row.User}  Host: ${row.Host}  Plugin: ${row.plugin}`);
    }
  }

  // 2. S'assurer que les deux entrées ('localhost' et '127.0.0.1') existent avec le bon mdp
  for (const host of ['localhost', '127.0.0.1']) {
    const has = existing.some(r => r.Host === host);
    if (has) {
      console.log(`\nMise à jour du mot de passe pour ${targetUser}@${host}...`);
      await conn.query(
        `ALTER USER ?@? IDENTIFIED BY ?`,
        [targetUser, host, targetPass]
      );
    } else {
      console.log(`\nCréation de ${targetUser}@${host}...`);
      await conn.query(
        `CREATE USER ?@? IDENTIFIED BY ?`,
        [targetUser, host, targetPass]
      );
    }
    await conn.query(
      `GRANT ALL PRIVILEGES ON \`${targetDb}\`.* TO ?@?`,
      [targetUser, host]
    );
    console.log(`  ✅ Privileges accordés sur ${targetDb} pour ${targetUser}@${host}`);
  }

  await conn.query('FLUSH PRIVILEGES');
  console.log('\n✅ FLUSH PRIVILEGES exécuté');

  // 3. Vérification finale
  const [final] = await conn.query(
    "SELECT User, Host FROM mysql.user WHERE User = ?",
    [targetUser]
  );
  console.log('\nÉtat final:');
  for (const row of final) {
    console.log(`  - ${row.User}@${row.Host}`);
  }

} catch (e) {
  console.error('❌ Erreur root:', e.message);
  process.exit(1);
} finally {
  if (conn) await conn.end();
}
