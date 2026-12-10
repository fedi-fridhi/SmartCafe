// Vérifie les endpoints publics sans modifier les données. Node 22+.
const base = process.env.SMARTCAFE_API_URL || 'http://localhost:3000/api';
let failed = false;
for (const [path, kind] of [['/', 'object'], ['/products','array'], ['/tables','array']]) {
  try {
    const response = await fetch(base + (path === '/' ? '' : path), { signal: AbortSignal.timeout(6000) });
    const text = await response.text();
    const parsed = JSON.parse(text);
    const valid = response.ok && (kind === 'array' ? Array.isArray(parsed) : parsed !== null);
    console.log(`${valid ? 'OK' : 'ECHEC'} ${response.status} ${path}: ${text.slice(0, 120)}`);
    if (!valid) failed = true;
  } catch (error) { failed = true; console.error(`ECHEC ${path}: ${String(error)}`); }
}
if (failed) process.exitCode = 1;
