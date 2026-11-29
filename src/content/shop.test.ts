import { items } from './items';
import { shopPrices } from './shop';

test('every consumable has a store price, and the lockpick too', () => {
  for (const item of items.filter((i) => i.slot === 'consumable')) expect(shopPrices[item.id]).toBeGreaterThan(0);
  expect(shopPrices.lockpick).toBeGreaterThan(0);
});
