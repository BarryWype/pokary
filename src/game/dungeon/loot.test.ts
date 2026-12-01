import { itemById } from '@/content/lookup';
import { lootRules } from '@/content/locations';

import { fightLoot, lootRoom, takeFinds } from './loot';
import type { Reward, Room } from './types';

const room = (seed: string, type: Room['type'] = 'fight'): Room => ({ id: '0,0', x: 0, y: 0, zone: 'outer', type, seed, enemies: [], scale: 1, threats: [] });
const seeds = Array.from({ length: 2000 }, (_, i) => `loot-${i}`);
const share = (finds: Reward[][], kind: Reward['kind']) => finds.filter((f) => f.some((r) => r.kind === kind)).length / finds.length;

describe('a won fight’s finds', () => {
  it('always pay gold and XP, and are the same for the same room', () => {
    for (const seed of seeds.slice(0, 50)) {
      const finds = fightLoot(room(seed), 1);
      const gold = finds.find((f) => f.kind === 'gold');
      expect(gold && gold.kind === 'gold' && gold.amount).toBeGreaterThanOrEqual(lootRules.gold.fight[0]);
      expect(finds).toContainEqual({ kind: 'xp', amount: lootRules.xp.fight });
      expect(fightLoot(room(seed), 1)).toEqual(finds);
    }
  });

  it('drop a gear piece and a consumable about as often as the rules say', () => {
    const all = seeds.map((seed) => fightLoot(room(seed), 1));
    expect(share(all, 'gear')).toBeCloseTo(lootRules.fightGearChance, 1);
    expect(share(all, 'consumable')).toBeCloseTo(lootRules.fightConsumableChance, 1);
    const gear = all.flat().filter((f) => f.kind === 'gear');
    expect(gear.every((f) => f.kind === 'gear' && f.piece.rarity !== 'rare' && f.piece.rarity !== 'legendary')).toBe(true);
  });

  it('only drop consumables the game has, within the location’s tier', () => {
    for (const tier of [1, 3, 5]) {
      const ids = seeds.flatMap((seed) => [...fightLoot(room(seed), tier), ...lootRoom(room(seed, 'loot'), tier)]).flatMap((f) => (f.kind === 'consumable' ? [f.itemId] : []));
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
    const piece = fightLoot(room('x'), 1).find((f) => f.kind === 'gear');
    const finds: Reward[] = [
      { kind: 'gold', amount: 5 },
      { kind: 'xp', amount: 12 },
      { kind: 'consumable', itemId: 'firebomb' },
      { kind: 'consumable', itemId: 'firebomb' },
      ...(piece ? [piece] : []),
    ];
    const loot = takeFinds({ gold: 10, xp: 0, gear: [], consumables: { firebomb: 1 }, ore: 0 }, finds);
    expect(loot).toMatchObject({ gold: 15, xp: 12, consumables: { firebomb: 3 } });
    expect(loot.gear).toHaveLength(piece ? 1 : 0);
  });
});
