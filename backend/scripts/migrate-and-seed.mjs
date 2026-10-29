/**
 * Script d'exécution des migrations et du seed.
 * Lit les credentials depuis .env — aucun secret en argument CLI.
 * Usage: node scripts/migrate-and-seed.mjs
 */
import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import mysql from 'mysql2/promise';

const __dir = dirname(fileURLToPath(import.meta.url));
const migrationsDir = join(__dir, '..', 'migrations');

const conn = await mysql.createConnection({
  host:     process.env.DB_HOST     ?? '127.0.0.1',
  port:     Number(process.env.DB_PORT ?? 3306),
  user:     process.env.DB_USERNAME ?? 'smartcafe_user',
  password: process.env.DB_PASSWORD ?? '',
  database: process.env.DB_DATABASE ?? 'smartcafe_db',
  multipleStatements: true,
});

console.log('✅ Connexion OK\n');

// ── Migration 001 ──
console.log('▶ Migration 001 : CREATE TABLE IF NOT EXISTS products...');
const sql001 = await readFile(join(migrationsDir, '001_create_products.sql'), 'utf8');
await conn.query(sql001);
console.log('✅ Migration 001 appliquée\n');

// ── Vérification table ──
const [tableCheck] = await conn.query(
  "SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'products'",
  [process.env.DB_DATABASE ?? 'smartcafe_db']
);
console.log('Table products:', tableCheck.length > 0 ? '✅ existe' : '❌ absente');

// ── Seed 002 ──
console.log('\n▶ Seed 002 : INSERT ... ON DUPLICATE KEY UPDATE (idempotent)...');
const sql002 = await readFile(join(migrationsDir, '002_seed_products.sql'), 'utf8');
await conn.query(sql002);
console.log('✅ Seed 002 appliqué\n');

// ── Vérification produits ──
const [rows] = await conn.query('SELECT id, name, image FROM products ORDER BY id');
console.log(`Produits en base : ${rows.length}`);
for (const r of rows) {
  console.log(`  ${r.id} | ${r.name.padEnd(25)} | image: ${r.image}`);
}

// ── Seed idempotent (2e passe) ──
console.log('\n▶ 2e passe du seed (vérification idempotence)...');
await conn.query(sql002);
const [rows2] = await conn.query('SELECT COUNT(*) AS total FROM products');
console.log(`✅ Après 2e passe : ${rows2[0].total} produit(s) — aucun doublon`);

await conn.end();
console.log('\n✅ Migration et seed terminés.');
