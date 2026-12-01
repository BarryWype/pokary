import { itemById } from '@/content/lookup';
import { locationById, lootRules } from '@/content/locations';

import { bossLoot, fightLoot, lootRoom, takeFinds } from './loot';
import type { GearDef } from '../types';
import type { Reward, Room } from './types';

const room = (seed: string, type: Room['type'] = 'fight'): Room => ({ id: '0,0', x: 0, y: 0, zone: 'outer', type, seed, enemies: [], scale: 1, threats: [] });
const cave = locationById.cave;
/** The cave's def at another tier, for the tier-filtered consumable pool. */
const atTier = (tier: number) => ({ ...cave, tier });
const seeds = Array.from({ length: 2000 }, (_, i) => `loot-${i}`);
const share = (finds: Reward[][], kind: Reward['kind']) => finds.filter((f) => f.some((r) => r.kind === kind)).length / finds.length;

describe('a won fight’s finds', () => {
  it('always pay gold and XP, and are the same for the same room', () => {
    for (const seed of seeds.slice(0, 50)) {
      const finds = fightLoot(room(seed), cave);
      const gold = finds.find((f) => f.kind === 'gold');
      expect(gold && gold.kind === 'gold' && gold.amount).toBeGreaterThanOrEqual(lootRules.gold.fight[0]);
      expect(finds).toContainEqual({ kind: 'xp', amount: lootRules.xp.fight });
      expect(fightLoot(room(seed), cave)).toEqual(finds);
    }
  });

  it('drop a gear piece and a consumable about as often as the rules say', () => {
    const all = seeds.map((seed) => fightLoot(room(seed), cave));
    expect(share(all, 'gear')).toBeCloseTo(lootRules.fightGearChance, 1);
    expect(share(all, 'consumable')).toBeCloseTo(lootRules.fightConsumableChance, 1);
    const gear = all.flat().filter((f) => f.kind === 'gear');
    expect(gear.every((f) => f.kind === 'gear' && f.piece.rarity !== 'rare' && f.piece.rarity !== 'legendary')).toBe(true);
  });

  it('only drop consumables the game has, within the location’s tier', () => {
    for (const tier of [1, 3, 5]) {
      const loc = atTier(tier);
      const ids = seeds.flatMap((seed) => [...fightLoot(room(seed), loc), ...lootRoom(room(seed, 'loot'), loc)]).flatMap((f) => (f.kind === 'consumable' ? [f.itemId] : []));
      expect(ids.length).toBeGreaterThan(0);
      for (const id of ids) {
        expect(itemById[id]?.slot).toBe('consumable');
        const rule = lootRules.consumables.find((c) => c.itemId === id)!;
        expect(tier).toBeGreaterThanOrEqual(rule.tiers[0]);
        expect(tier).toBeLessThanOrEqual(rule.tiers[1]);
      }
    }
  });
});

describe('taking finds', () => {
  it('adds gold, XP, gear and consumables to the run’s loot', () => {
    const piece = fightLoot(room('x'), cave).find((f) => f.kind === 'gear');
    const finds: Reward[] = [
      { kind: 'gold', amount: 5 },
      { kind: 'xp', amount: 12 },
      { kind: 'consumable', itemId: 'firebomb' },
      { kind: 'consumable', itemId: 'firebomb' },
      ...(piece ? [piece] : []),
    ];
    const loot = takeFinds({ gold: 10, xp: 0, gear: [], consumables: { firebomb: 1 }, materials: {} }, finds);
    expect(loot).toMatchObject({ gold: 15, xp: 12, consumables: { firebomb: 3 } });
    expect(loot.gear).toHaveLength(piece ? 1 : 0);
  });
});

describe('the new locations’ loot', () => {
  const cemetery = locationById.cemetery;
  const mine = locationById.mine;

  it('the cemetery can drop Holy water, the caves cannot', () => {
    const cem = seeds.flatMap((seed) => [...fightLoot(room(seed), cemetery), ...lootRoom(room(seed, 'loot'), cemetery)]).flatMap((f) => (f.kind === 'consumable' ? [f.itemId] : []));
    expect(cem).toContain('holyWater');
    const caves = seeds.flatMap((seed) => [...fightLoot(room(seed), cave), ...lootRoom(room(seed, 'loot'), cave)]).flatMap((f) => (f.kind === 'consumable' ? [f.itemId] : []));
    expect(caves).not.toContain('holyWater');
  });

  it('the mine pays its own gold and XP ranges', () => {
    const gold = seeds.flatMap((seed) => fightLoot(room(seed), mine)).flatMap((f) => (f.kind === 'gold' ? [f.amount] : []));
    expect(Math.min(...gold)).toBeGreaterThanOrEqual(mine.rewards!.gold!.fight![0]);
    expect(Math.max(...gold)).toBeLessThanOrEqual(mine.rewards!.gold!.fight![1]);
    const xp = new Set(seeds.flatMap((seed) => fightLoot(room(seed), mine)).flatMap((f) => (f.kind === 'xp' ? [f.amount] : [])));
    expect(xp).toEqual(new Set([mine.rewards!.xp!.fight]));
    const bossXp = new Set(seeds.flatMap((seed) => fightLoot(room(seed, 'boss'), mine)).flatMap((f) => (f.kind === 'xp' ? [f.amount] : [])));
    expect(bossXp).toEqual(new Set([mine.rewards!.xp!.boss]));
  });

  it('ore rolls only in the mine, within its ranges by room type', () => {
    const caves = seeds.flatMap((seed) => [...fightLoot(room(seed), cave), ...lootRoom(room(seed, 'loot'), cave), ...bossLoot(room(seed, 'boss'), cave)]);
    expect(caves.some((f) => f.kind === 'material')).toBe(false);
    for (const [type, key] of [['fight', 'fight'], ['loot', 'loot'], ['boss', 'boss']] as const) {
      const amounts = seeds.flatMap((seed) => (type === 'loot' ? lootRoom(room(seed, 'loot'), mine) : type === 'boss' ? bossLoot(room(seed, 'boss'), mine) : fightLoot(room(seed), mine))).flatMap((f) => (f.kind === 'material' && f.id === 'ore' ? [f.amount] : []));
      expect(amounts.length).toBe(seeds.length); // every room rolls ore
      expect(Math.min(...amounts)).toBeGreaterThanOrEqual(mine.materials!.ore![key as 'fight']![0]!);
      expect(Math.max(...amounts)).toBeLessThanOrEqual(mine.materials!.ore![key as 'fight']![1]!);
    }
  });

  it('the mine’s gear is tier 2, the cave’s tier 1', () => {
    const mineGear = seeds.flatMap((seed) => [...fightLoot(room(seed), mine), ...lootRoom(room(seed, 'loot'), mine), ...bossLoot(room(seed, 'boss'), mine)]).flatMap((f) => (f.kind === 'gear' ? [f.piece] : []));
    const caveGear = seeds.flatMap((seed) => fightLoot(room(seed), cave)).flatMap((f) => (f.kind === 'gear' ? [f.piece] : []));
    expect(mineGear.length).toBeGreaterThan(0);
    expect(caveGear.length).toBeGreaterThan(0);
    for (const piece of mineGear) expect((itemById[piece.itemId] as GearDef).tier).toBe(2);
    for (const piece of caveGear) expect((itemById[piece.itemId] as GearDef).tier).toBe(1);
  });
});
