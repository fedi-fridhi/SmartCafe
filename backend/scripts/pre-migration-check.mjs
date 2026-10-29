import 'dotenv/config';
import mysql from 'mysql2/promise';

const c = await mysql.createConnection({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT),
  user: process.env.DB_USERNAME,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_DATABASE,
});

const [tables] = await c.query('SHOW TABLES');
console.log('Tables existantes :', tables.map(r => Object.values(r)[0]));

const [hasUsers] = await c.query(
  "SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'users'",
  [process.env.DB_DATABASE]
);

if (hasUsers.length > 0) {
  console.log('⚠️  Table users existe déjà — migration ignorée.');
} else {
  console.log('✅ Table users absente — migration autorisée.');
}

await c.end();
