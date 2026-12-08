/**
 * Script de création du premier compte Gérant.
 *
 * Usage : node scripts/create-admin.mjs
 *
 * - Lit les credentials MySQL depuis backend/.env (jamais depuis les arguments).
 * - Demande l'e-mail et le mot de passe interactivement.
 * - Aucun mot de passe ne s'affiche dans le terminal ni dans les logs.
 * - Vérifie que l'e-mail n'existe pas déjà.
 * - Hache le mot de passe avec bcryptjs (cost factor 12).
 * - Interdit la création d'un second gérant si l'un existe déjà
 *   (modifiable selon le besoin).
 */
import 'dotenv/config';
import { createInterface } from 'node:readline';
import { createRequire } from 'node:module';
import mysql from 'mysql2/promise';

const require = createRequire(import.meta.url);
const bcrypt = require('bcryptjs');

// ── Lecture sécurisée du mot de passe (sans affichage) ───────────────────────
function readSecret(prompt) {
  return new Promise((resolve) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout });

    // Tenter de masquer la saisie (Unix/macOS)
    if (process.stdin.isTTY) {
      process.stdout.write(prompt);
      process.stdin.setRawMode(true);
      let secret = '';
      process.stdin.on('data', function handler(char) {
        const c = char.toString();
        if (c === '\r' || c === '\n') {
          process.stdin.setRawMode(false);
          process.stdin.removeListener('data', handler);
          process.stdout.write('\n');
          rl.close();
          resolve(secret);
        } else if (c === '\u0003') { // Ctrl+C
          process.exit(1);
        } else if (c === '\u007F') { // Backspace
          secret = secret.slice(0, -1);
        } else {
          secret += c;
        }
      });
    } else {
      // Environnement non-TTY (CI, redirection) : lecture normale
      rl.question(prompt, (answer) => { rl.close(); resolve(answer); });
    }
  });
}

function readLine(prompt) {
  return new Promise((resolve) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    rl.question(prompt, (answer) => { rl.close(); resolve(answer.trim()); });
  });
}

// ── Connexion MySQL ───────────────────────────────────────────────────────────
const conn = await mysql.createConnection({
  host:     process.env.DB_HOST     ?? '127.0.0.1',
  port:     Number(process.env.DB_PORT ?? 3306),
  user:     process.env.DB_USERNAME ?? 'smartcafe_user',
  password: process.env.DB_PASSWORD ?? '',
  database: process.env.DB_DATABASE ?? 'smartcafe_db',
});

console.log('\n🔐 Création du compte Gérant SmartCafé\n');

// Vérifier si un gérant existe déjà
const [existing] = await conn.query(
  "SELECT id FROM users WHERE role = 'gerant' LIMIT 1",
);
if (existing.length > 0) {
  console.warn('⚠️  Un compte Gérant existe déjà dans la base.');
  console.warn('   Abandon. Supprimez manuellement le compte existant si nécessaire.');
  await conn.end();
  process.exit(0);
}

// Saisie des informations
const name  = await readLine('Nom complet du Gérant : ');
const email = (await readLine('Adresse e-mail        : ')).trim().toLowerCase();

if (!name || !email || !email.includes('@')) {
  console.error('❌ Nom ou e-mail invalide.');
  await conn.end();
  process.exit(1);
}

// Vérifier l'unicité de l'e-mail
const [dup] = await conn.query('SELECT id FROM users WHERE email = ?', [email]);
if (dup.length > 0) {
  console.error(`❌ L'e-mail ${email} est déjà utilisé.`);
  await conn.end();
  process.exit(1);
}

const password = await readSecret('Mot de passe (8 car. min, non affiché) : ');
if (!password || password.length < 8) {
  console.error('\n❌ Mot de passe trop court (minimum 8 caractères).');
  await conn.end();
  process.exit(1);
}

const confirm = await readSecret('Confirmer le mot de passe               : ');
if (password !== confirm) {
  console.error('\n❌ Les mots de passe ne correspondent pas.');
  await conn.end();
  process.exit(1);
}

// Hachage et insertion
const hash = await bcrypt.hash(password, 12);
await conn.query(
  'INSERT INTO users (email, name, password_hash, role, active) VALUES (?, ?, ?, ?, ?)',
  [email, name, hash, 'gerant', true],
);

console.log(`\n✅ Compte Gérant créé : ${name} <${email}>`);
console.log('   Vous pouvez maintenant vous connecter via /connexion.\n');

await conn.end();
