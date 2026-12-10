/* Offline smoke checks of the API/UI integration contracts (not an E2E test). */
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
const checks = [
  ['client loyalty data endpoint', 'frontendcafe/src/services/api.ts', '/loyalty/me'],
  ['client loyalty UI', 'frontendcafe/src/routes/client.tsx', 'Récompenses disponibles'],
  ['manager loyalty UI wired', 'frontendcafe/src/routes/gerant.tsx', '<CreateRewardForm'],
  ['manager loyalty creation form', 'frontendcafe/src/components/shared/CreateRewardForm.tsx', 'Créer une récompense'],
  ['manager loyalty API call', 'frontendcafe/src/components/shared/CreateRewardForm.tsx', 'api.createReward'],
  ['loyalty credit tied to payment', 'backend/src/orders/orders.service.ts', 'creditForPaidOrder'],
  ['reward exchange transactional', 'backend/src/loyalty/loyalty.service.ts', 'pessimistic_write'],
  ['manager reward delete endpoint', 'backend/src/loyalty/loyalty.controller.ts', "@Delete('rewards/:id')"],
  ['server cart quantities', 'frontendcafe/src/routes/serveur.tsx', 'Panier de la table'],
  ['server payment event recorded', 'frontendcafe/src/routes/serveur.tsx', 'recordOrderPayment'],
  ['client order tracking', 'frontendcafe/src/routes/client.tsx', 'Préparation'],
  ['reservation notification persisted', 'backend/src/reservations/reservations.service.ts', 'eventKey: `reservation.created.${saved.id}`'],
  ['schema safe updates compatibility', 'backend/migrations/20261118_019_reconcile_safe_updates.sql', 'WHERE id > 0'],
];
let failures = 0;
for (const [label, filename, term] of checks) {
  try {
    assert.ok(read(filename).includes(term), `${label}: missing ${term} in ${filename}`);
    process.stdout.write(`PASS ${label}\n`);
  } catch (error) {
    failures++;
    process.stderr.write(`FAIL ${error.message}\n`);
  }
}
console.log(`${checks.length - failures}/${checks.length} checks passed — structural checks, not database or browser tests.`);
if (failures) process.exitCode = 1;
