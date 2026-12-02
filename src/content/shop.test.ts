import { items } from './items';
import { shopPrices, shopRules, shopTiers } from './shop';

test('every consumable has a store price, and the lockpick too', () => {
  for (const item of items.filter((i) => i.slot === 'consumable')) expect(shopPrices[item.id]).toBeGreaterThan(0);
  expect(shopPrices.lockpick).toBeGreaterThan(0);
});

test('the shop tiers ascend from the free stall, and stock only priced items', () => {
  expect(shopTiers.map((t) => t.tier)).toEqual([0, 1, 2]);
  expect(shopTiers[0].cost).toEqual({ gold: 0 });
  // Part 3's tier costs (PLACEHOLDER, tune): tier 1 timber, tier 2 stone.
  expect(shopTiers[1].cost).toEqual({ gold: 100, timber: 10 });
  expect(shopTiers[2].cost).toEqual({ gold: 200, stone: 15 });
  for (const t of shopTiers) {
    for (const s of t.stock) expect(shopPrices[s.itemId]).toBeGreaterThan(0);
    for (const id of 'extrasPool' in t ? t.extrasPool : []) expect(shopPrices[id]).toBeGreaterThan(0);
    expect(Object.values(t.gear.rarity).reduce((a, b) => a + b, 0)).toBeGreaterThan(0);
    expect(t.extras).toBeLessThanOrEqual(('extrasPool' in t ? t.extrasPool : []).length);
  }
  // Every stocked item exists and is a consumable or the lockpick.
  for (const t of shopTiers) {
    for (const s of t.stock) {
      if (s.itemId === 'lockpick') continue;
      expect(items.some((i) => i.id === s.itemId && i.slot === 'consumable')).toBe(true);
    }
  }
  expect(shopRules.restockRooms).toBeGreaterThan(0);
  expect(shopRules.gearPrice.common).toBeGreaterThan(0);
});
