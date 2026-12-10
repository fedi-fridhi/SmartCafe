import assert from 'node:assert/strict';
import * as mod from '../backend/src/orders/order-options.ts';
const cases = [
  [2.5, 'standard', 2.5], [2.5, 'lait_avoine', 3.3], [4.2, 'caramel', 4.9], [3.8, 'chocolat', 4.7], [0, 'standard', 0],
];
for (const [price, option, expected] of cases) assert.equal(mod.priceWithOption(price, option), expected);
assert.throws(() => mod.priceWithOption(-5, 'standard'));
console.log(`${cases.length + 1} tests tarifaires réussis (calcul serveur)`);
