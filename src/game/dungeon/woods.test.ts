import { locationById } from '@/content/locations';
import { dungeonById } from '@/content/dungeons';
import { mobById } from '@/content/enemies';

import { newProfile, startingOffer } from '../profile';
import { generateMap } from './generate';
import { felledTreeLoot } from './loot';
import { startRun } from './run';
import type { Room } from './types';

// The Hunting Woods' generated maps (doc/design/act-one-part-2-prompt.md §2):
// 6 to 8 rooms, the location's own room weights, six torches, and old one-eye
// at the far end.

const woods = locationById.huntingWoods;
const seeds = Array.from({ length: 24 }, (_, i) => `woods-${i}`);

describe('the Hunting Woods’ maps', () => {
  it('have 6 to 8 rooms, types drawn only from the woods’ own weights, and old one-eye at the far end', () => {
    for (const seed of seeds) {
      const map = generateMap(woods, seed);
      const rooms = Object.values(map.rooms);
      expect(rooms.length).toBeGreaterThanOrEqual(6);
      expect(rooms.length).toBeLessThanOrEqual(8);
      const types = new Set(rooms.filter((r) => r.type !== 'start' && r.type !== 'boss').map((r) => r.type));
      for (const t of types) expect(['fight', 'loot', 'felledTree', 'nothing']).toContain(t);
      // The X room is old one-eye, alone or with a pup.
      const boss = rooms.find((r) => r.type === 'boss')!;
      expect(boss.enemies).toContain('oldOneEye');
      expect(boss.enemies.length).toBeLessThanOrEqual(2);
      for (const id of boss.enemies) expect(mobById[id]).toBeDefined();
      // Fight rooms field the forestEdge pool's mobs, all beasts.
      for (const r of rooms.filter((x) => x.type === 'fight')) {
        expect(r.enemies.length).toBeGreaterThan(0);
        for (const id of r.enemies) expect(mobById[id]?.tags).toContain('beast');
      }
    }
  });

  it('start with six torches, not daylight', () => {
    const offer = startingOffer('woods-run');
    const p = newProfile(offer, [offer[0].hero.id, offer[1].hero.id, offer[2].hero.id], 'woods-run');
    const run = startRun(p.roster, p.squad, 'huntingWoods', 'torches');
    expect(run.torches).toBe(6);
    expect(woods.daylight).toBeUndefined();
  });

  it('old one-eye’s room has more total enemy HP than the strongest regular forestEdge encounter', () => {
    const pool = dungeonById.forestEdge;
    const at = (def: (typeof mobById)[string]) => def;
    const strongestRegular = Math.max(
      ...pool.encounters
        .filter((e) => e.type === 'fight')
        .map((e) => e.mobs.reduce((sum, g) => sum + (at(mobById[g.mobId]).hp * g.count), 0)),
    );
    const den = mobById.oldOneEye;
    const denHp = Math.round(den.hp * (woods.endRoom!.scale ?? 1));
    expect(denHp).toBeGreaterThan(strongestRegular);
    // And with the pup riding along.
    expect(denHp + mobById.forestWolfPup.hp).toBeGreaterThan(strongestRegular);
  });

  it('a felled tree pays exactly its timber when entered', () => {
    const room = { id: '9,9', x: 9, y: 9, zone: 'outer', type: 'felledTree', seed: 'woods-felled|room|9,9', enemies: [], scale: 1, threats: [] } as Room;
    for (const seed of seeds.slice(0, 8)) {
      const finds = felledTreeLoot({ ...room, seed: `${seed}|room|9,9` }, woods);
      expect(finds).toEqual([{ kind: 'material', id: 'timber', amount: 3 }]);
    }
  });
});
