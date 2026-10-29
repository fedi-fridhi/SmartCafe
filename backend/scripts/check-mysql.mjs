/**
 * Script de diagnostic MySQL - lit les credentials depuis .env
 * Ne révèle aucun secret dans les logs.
 * Usage : node scripts/check-mysql.js
 */
import 'dotenv/config';
import mysql from 'mysql2/promise';

const cfg = {
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 3306),
  user: process.env.DB_USERNAME ?? 'smartcafe_user',
  password: process.env.DB_PASSWORD ?? '',
  database: process.env.DB_DATABASE ?? 'smartcafe_db',
};

console.log(`Tentative de connexion → ${cfg.user}@${cfg.host}:${cfg.port}/${cfg.database}`);

let conn;
try {
  conn = await mysql.createConnection(cfg);
  console.log('✅ Connexion réussie !');

  // Vérifier si la table products existe
  const [tables] = await conn.query(
    "SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'products'",
    [cfg.database]
  );
  console.log('Table products:', tables.length > 0 ? '✅ existe' : '❌ absente');

  if (tables.length > 0) {
    const [rows] = await conn.query('SELECT COUNT(*) AS total FROM products');
    console.log('Nombre de produits en base:', rows[0].total);
  }
} catch (e) {
  console.error('❌ Erreur:', e.message);
  console.error('Code:', e.code);
  process.exit(1);
} finally {
  if (conn) await conn.end();
}
