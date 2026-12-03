import { items } from '@/content/items';
import { shopPrices, shopRules, shopTiers } from '@/content/shop';

import { startRun } from '../dungeon/run';
import type { RunState } from '../dungeon/types';
import { bankRun, buyItem, newProfile, startingOffer, type Profile } from '../profile';
import type { GearDef } from '../types';
import { buyGear, openMarrowShop, restockIfDue, rollStock, roomsToRestock, upgradeShop } from './shop';

const offer = startingOffer('shop');
const base = newProfile(offer, [offer[0].hero.id], 'shop');
const withGold = (gold: number): Profile => ({ ...base, gold });
/** A guild that can pay the whole cost of the shop's next tier. */
const canPayTier = (p: Profile, tier: number): Profile => {
  const cost = shopTiers[tier].cost as { gold: number; timber?: number; stone?: number };
  return { ...p, gold: cost.gold, materials: { ...p.materials, timber: cost.timber ?? 0, stone: cost.stone ?? 0 } };
};
const built = (p: Profile): Profile => ({ ...p, buildings: { workshop: { state: 'built' } } });

/** A finished run that explored `rooms` rooms past the start room. */
const runWith = (rooms: number): RunState => {
  const run = startRun(base.roster, base.squad, 'cave', 'r');
  return { ...run, visited: Array.from({ length: rooms + 1 }, (_, i) => `r${i}`), status: 'won' };
};

describe('the shop', () => {
  it('starts with the tier 0 stock: 3 potions, 1 lockpick and 1 common piece of gear', () => {
    expect(base.shop.tier).toBe(0);
    expect(base.shop.stock).toEqual({ healingPotion: 3, lockpick: 1 });
    expect(base.shop.gear).toHaveLength(1);
    expect(base.shop.gear[0].rarity).toBe('common');
    expect(base.shop.restockedAt).toBe(0);
    expect(roomsToRestock(base)).toBe(shopRules.restockRooms);
  });

  it('buying empties a slot and then refuses; the lockpick works the same way', () => {
    let p = withGold(1000);
    for (let i = 0; i < 3; i++) p = buyItem(p, 'healingPotion');
    expect(p.consumables.healingPotion).toBe(3);
    expect(p.shop.stock.healingPotion).toBe(0);
    const soldOut = p;
    expect(buyItem(p, 'healingPotion')).toBe(soldOut);
    p = buyItem(p, 'lockpick');
    expect(p.lockpicks).toBe(1);
    expect(p.shop.stock.lockpick).toBe(0);
    expect(buyItem(p, 'lockpick')).toBe(p);
    // Unknown or unpriced items still refuse.
    expect(buyItem(p, 'nonsense')).toBe(p);
  });

  it('buying gear moves the piece into the stash and charges the rarity’s price', () => {
    const piece = base.shop.gear[0];
    const p = buyGear(withGold(1000), piece.uid);
    expect(p.roster.gear).toContainEqual(piece);
    expect(p.shop.gear).toHaveLength(0);
    expect(p.gold).toBe(1000 - shopRules.gearPrice.common!);
    // Short gold or an unknown uid refuses.
    expect(buyGear(base, piece.uid)).toBe(base);
    const rich = withGold(1000);
    expect(buyGear(rich, 'nope')).toBe(rich);
  });

  it('restocks at restockRooms explored rooms and not one before, replacing unsold stock', () => {
    const due = { ...base, roomsExplored: shopRules.restockRooms - 1 };
    expect(restockIfDue(due)).toBe(due);
    let p: Profile = { ...base, roomsExplored: shopRules.restockRooms as number, shop: { ...base.shop, stock: { ...base.shop.stock, healingPotion: 0 } } };
    p = restockIfDue(p);
    expect(p.shop.restockedAt).toBe(shopRules.restockRooms);
    expect(p.shop.stock.healingPotion).toBe(shopTiers[0].stock[0].count); // the sold-out slot comes back
    expect(roomsToRestock(p)).toBe(shopRules.restockRooms);
    // bankRun restocks at the end, after settling buildings.
    const banked = bankRun(base, runWith(shopRules.restockRooms));
    expect(banked.shop.restockedAt).toBe(shopRules.restockRooms);
    const notYet = bankRun(base, runWith(shopRules.restockRooms - 1));
    expect(notYet.shop.restockedAt).toBe(0);
  });

  it('rolls the same stock for the same seed, and different stock at a different roomsExplored', () => {
    const a = rollStock({ ...base, roomsExplored: 15 as number });
    const b = rollStock({ ...base, roomsExplored: 15 as number });
    expect(a).toEqual(b);
    const c = rollStock({ ...base, roomsExplored: 30 as number });
    expect(c.restockedAt).toBe(30);
    // (the stock may coincide by chance at tier 0 with few slots; the gear uid pins the roll)
    expect(c.gear.map((g) => g.uid)).toEqual(['shop|30|0']);
  });

  it('over many seeds the gear pool covers every tier-1 gear slot, and never depends on the roster', () => {
    const slots = new Set<string>();
    const firstDraws = new Set<string>();
    for (let s = 0; s < 300; s++) {
      const p = newProfile(startingOffer(`shopgear${s}`), [startingOffer(`shopgear${s}`)[0].hero.id], `gear${s}`);
      for (const piece of p.shop.gear) {
        slots.add((items.find((i) => i.id === piece.itemId) as GearDef).slot);
        firstDraws.add(piece.itemId);
      }
    }
    expect(slots).toEqual(new Set(['weapon', 'armor', 'helmet', 'offhand']));
    expect(firstDraws.size).toBeGreaterThan(10);
    // The same seed and roster-independent: two different rosters, same seed, same piece.
    const o1 = startingOffer('rosterA');
    const o2 = startingOffer('rosterB');
    const a = newProfile(o1, [o1[0].hero.id], 'fixed');
    const b = newProfile(o2, [o2[1].hero.id, o2[2].hero.id], 'fixed');
    expect(a.shop.gear.map((g) => `${g.uid}:${g.itemId}:${g.rarity}`)).toEqual(b.shop.gear.map((g) => `${g.uid}:${g.itemId}:${g.rarity}`));
  });

  it('the upgrade refuses without the workshop, then works and restocks at once from the new tier', () => {
    const gated = canPayTier(withGold(1000), 1);
    expect(upgradeShop(gated)).toBe(gated);
    const p = upgradeShop(built(canPayTier(withGold(1000), 1)));
    expect(p.shop.tier).toBe(1);
    expect(p.gold).toBe(0);
    expect(p.materials.timber).toBe(0);
    expect(p.shop.restockedAt).toBe(0);
    expect(p.shop.stock.healingPotion).toBe(5);
    expect(p.shop.stock.lockpick).toBe(3);
    expect(p.shop.gear).toHaveLength(2);
    const extras = Object.keys(p.shop.stock).filter((id) => !shopTiers[1].stock.some((s) => s.itemId === id));
    expect(extras).toHaveLength(shopTiers[1].extras);
    // …then to the top tier, where it refuses again.
    const top = upgradeShop(built({ ...p, gold: 1000, materials: { ...p.materials, stone: shopTiers[2].cost.stone ?? 0 } }));
    expect(top.shop.tier).toBe(2);
    expect(top.gold).toBe(1000 - shopTiers[2].cost.gold);
    expect(top.shop.stock.revivalDraught).toBe(1);
    const atTop = built({ ...top, gold: 1000, materials: { ...top.materials, stone: 50 } });
    expect(upgradeShop(atTop)).toBe(atTop);
    // Short of any part of the cost refuses.
    expect(upgradeShop(built(withGold(shopTiers[1].cost.gold - 1))).shop.tier).toBe(0);
    expect(upgradeShop(built({ ...canPayTier(withGold(1000), 1), materials: { ...base.materials, stone: 0, timber: (shopTiers[1].cost.timber ?? 0) - 1 } })).shop.tier).toBe(0);
  });

  it("Marrow's rescue opens the shop: tier 0, stocked now, its clock counting from the rescue", () => {
    const closed = withGold(1000);
    expect(closed.story.flags.marrowRescued).toBe(false);
    // Before the rescue the shop's stock is the profile's creation roll, its clock at the game's start.
    const opened = openMarrowShop(closed);
    expect(opened.story.flags.marrowRescued).toBe(true);
    expect(opened.shop.tier).toBe(0);
    expect(opened.shop.stock).toEqual({ healingPotion: 3, lockpick: 1 });
    expect(opened.shop.gear).toHaveLength(1);
    // The clock starts at the rescue: the rooms explored then.
    expect(opened.shop.restockedAt).toBe(closed.roomsExplored);
    expect(roomsToRestock(opened)).toBe(shopRules.restockRooms);
    // The rescue only happens once, and later restocks roll from the same clock.
    expect(openMarrowShop(opened)).toBe(opened);
    const travelled = { ...opened, roomsExplored: opened.roomsExplored + shopRules.restockRooms };
    expect(restockIfDue(travelled).shop.restockedAt).toBe(travelled.roomsExplored);
  });

  it('every stocked and pooled item has a price, and gear rarities are priced', () => {
    for (const t of shopTiers) {
      for (const s of t.stock) expect(shopPrices[s.itemId]).toBeGreaterThan(0);
      for (const id of 'extrasPool' in t ? t.extrasPool : []) expect(shopPrices[id]).toBeGreaterThan(0);
      for (const r of Object.keys(t.gear.rarity)) expect(shopRules.gearPrice[r as keyof typeof shopRules.gearPrice]).toBeGreaterThan(0);
    }
  });
});

describe('selling materials', () => {
  it('sells iron ore at its sell price, and refuses when the guild holds none', async () => {
    const { sellOre } = await import('./shop');
    const { materials } = await import('@/content/materials');
    let p = { ...newProfile(startingOffer('shop-sell'), [startingOffer('shop-sell')[0].hero.id], 's'), gold: 10, materials: { ore: 3, meat: 0, provisions: 0, timber: 0, stone: 0 } };
    const sold = sellOre(p, 2);
    expect(sold.gold).toBe(10 + 2 * materials.ore.sellPrice!);
    expect(sold.materials.ore).toBe(1);
    // Selling more than held sells what there is; selling with none changes nothing.
    expect(sellOre(sold, 5).materials.ore).toBe(0);
    expect(sellOre(sold, 5).gold).toBe(10 + 3 * materials.ore.sellPrice!);
    expect(sellOre(p, 0)).toBe(p);
    const empty = { ...p, materials: { ore: 0, meat: 0, provisions: 0, timber: 0, stone: 0 } };
    expect(sellOre(empty, 1)).toBe(empty);
  });
});
