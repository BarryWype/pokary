import { locationById } from '@/content/locations';
import { gearProfiles } from '@/content/equipment';
import { itemById } from '@/content/lookup';
import { mobById } from '@/content/enemies';
import type { GearDef } from '@/game/types';

import { createRng } from '../generation/rng';
import { locationFoes, squadFamilyTags } from '../locations';
import { migrateV12toV13 } from '../migrations';
import { heroOffer } from '../roster/recruit';
import { newStory } from '../story';
import { bandFight, depthBand, generateMap } from './generate';
import { felledTreeLoot, fightLoot, lootRoom } from './loot';
import { atWayDeeper, campfireState, deepest, enterRoom, goDeeper, lightCampfire, startRun, type SquadSlot } from './run';
import type { Room, RunState } from './types';

// The endless Hunting Woods (doc/design/endless-woods.md): stretch after
// stretch of small maps, no boss; the packs grow every 3 rooms from the run's
// way in; a campfire at each way deeper; gear never above uncommon.

const woods = locationById.huntingWoods;
const rules = woods.endless!;
const seeds = Array.from({ length: 24 }, (_, i) => `woods-${i}`);
const offer = heroOffer('woods-test');
const roster = { heroes: offer.map((r) => r.hero), gear: offer.flatMap((r) => r.gear) };
const squad = (classes = ['warrior', 'cleric', 'druid']): SquadSlot[] =>
  classes.map((c, i) => ({ heroId: offer.find((r) => r.hero.classId === c)!.hero.id, row: i < 2 ? 'front' : 'back' }));
const wayDeeper = (run: RunState) => Object.values(run.map.rooms).find((r) => r.type === 'deeper')!;
/** The party standing at the stretch's way deeper, every room on the way counted as visited. */
const atDeeper = (run: RunState): RunState => ({ ...run, visited: Object.keys(run.map.rooms), at: wayDeeper(run).id, pending: null });
const totalHp = (ids: string[]) => ids.reduce((sum, id) => sum + mobById[id].hp, 0);

describe('the endless woods’ maps', () => {
  it('have 6 to 8 rooms, the woods’ own room types, a way deeper instead of a boss, and every room’s depth', () => {
    for (const seed of seeds) {
      const map = generateMap(woods, seed);
      const rooms = Object.values(map.rooms);
      expect(rooms.length).toBeGreaterThanOrEqual(6);
      expect(rooms.length).toBeLessThanOrEqual(8);
      expect(rooms.some((r) => r.type === 'boss')).toBe(false);
      const deeper = rooms.filter((r) => r.type === 'deeper');
      expect(deeper).toHaveLength(1);
      expect(deeper[0].enemies).toEqual([]);
      for (const t of new Set(rooms.filter((r) => r.type !== 'start' && r.type !== 'deeper').map((r) => r.type))) expect(['fight', 'loot', 'felledTree', 'nothing']).toContain(t);
      expect(map.rooms[map.start].depth).toBe(0);
      for (const r of rooms) expect(r.depth).toBeGreaterThanOrEqual(0);
      // Fight rooms field their band's beasts.
      for (const r of rooms.filter((x) => x.type === 'fight')) {
        expect(r.enemies.length).toBeGreaterThan(0);
        for (const id of r.enemies) expect(mobById[id]?.tags).toContain('beast');
      }
    }
  });

  it('count a deeper stretch’s rooms from the run’s way in', () => {
    const map = generateMap(woods, 'deep', 9);
    expect(map.rooms[map.start].depth).toBe(9);
    for (const r of Object.values(map.rooms)) expect(r.depth).toBeGreaterThanOrEqual(9);
  });

  it('grow the packs every 3 rooms: a band’s fights outweigh the band before, and past the last band a grown wolf joins per band', () => {
    expect(depthBand(rules, 0)).toBe(0);
    expect(depthBand(rules, 2)).toBe(0);
    expect(depthBand(rules, 3)).toBe(1);
    const average = (band: number) => {
      const rng = createRng(`bands|${band}`);
      return Array.from({ length: 400 }, () => totalHp(bandFight(rules, band, rng))).reduce((a, b) => a + b, 0) / 400;
    };
    for (let band = 1; band < rules.bands.length; band++) expect(average(band)).toBeGreaterThan(average(band - 1));
    const last = rules.bands.length - 1;
    const past = bandFight(rules, last + 2, createRng('beyond'));
    expect(past.filter((id) => id === 'forestGreyWolf').length).toBeGreaterThanOrEqual(2);
    expect(average(last + 1)).toBeGreaterThan(average(last));
  });

  it('send old one-eye roaming only from his band on, never into the first stretch', () => {
    for (const seed of seeds) {
      for (const r of Object.values(generateMap(woods, seed).rooms)) expect(r.elite).toBeUndefined();
    }
    const deep = seeds.flatMap((seed) => Object.values(generateMap(woods, seed, rules.elite.fromBand * rules.bandRooms).rooms));
    const elites = deep.filter((r) => r.elite);
    expect(elites.length).toBeGreaterThan(0);
    for (const r of elites) expect(r.enemies).toEqual(rules.elite.enemies);
  });
});

describe('a woods run', () => {
  it('starts in stretch 1, six torches, not daylight', () => {
    const run = startRun(roster, squad(), 'huntingWoods', 'torches');
    expect(run.torches).toBe(6);
    expect(run.stretch).toBe(1);
    expect(run.depthBase).toBe(0);
    expect(woods.daylight).toBeUndefined();
  });

  it('goes deeper only from the way deeper, carrying the squad, the torches, the dark and the loot', () => {
    const run = startRun(roster, squad(), 'huntingWoods', 'deeper');
    expect(goDeeper(run)).toBe(run);
    const there: RunState = { ...atDeeper(run), torches: 2, darkness: 1, loot: { ...run.loot, gold: 9, materials: { provisions: 4 } }, heroes: run.heroes.map((h) => ({ ...h, hp: 10 })) };
    expect(atWayDeeper(there)).toBe(true);
    const next = goDeeper(there);
    expect(next.stretch).toBe(2);
    expect(next.depthBase).toBe(wayDeeper(run).depth);
    expect(next.map.rooms[next.map.start].depth).toBe(wayDeeper(run).depth);
    expect(next.visited).toEqual([next.map.start]);
    expect(next.at).toBe(next.map.start);
    expect(next.torches).toBe(2);
    expect(next.darkness).toBe(1);
    expect(next.loot).toEqual(there.loot);
    expect(next.heroes).toEqual(there.heroes);
    expect(deepest(next)).toBe(wayDeeper(run).depth);
  });

  it('walks into the way deeper with no fight', () => {
    const run = startRun(roster, squad(), 'huntingWoods', 'walk');
    const deeper = wayDeeper(run);
    const before = { ...run, visited: Object.keys(run.map.rooms).filter((id) => id !== deeper.id) };
    const after = enterRoom(before, roster, deeper.id);
    expect(after.pending).toBeNull();
    expect(after.at).toBe(deeper.id);
  });

  it('lights the campfire once per way deeper, paid in meat, healing every standing hero by its share', () => {
    const run = startRun(roster, squad(), 'huntingWoods', 'fire');
    const hurt: RunState = { ...atDeeper(run), loot: { ...run.loot, materials: { provisions: 5 } }, heroes: run.heroes.map((h, i) => ({ ...h, hp: 5, out: i === 2 })) };
    expect(campfireState(hurt).can).toBe(true);
    const lit = lightCampfire(hurt, roster);
    expect(lit.loot.materials.provisions).toBe(5 - rules.campfire.provisions);
    expect(lit.campfire).toBe(true);
    lit.heroes.forEach((h, i) => {
      if (i === 2) expect(h).toEqual(hurt.heroes[2]);
      else expect(h.hp).toBeGreaterThan(5);
    });
    // Once per way deeper; the next way deeper can be lit again.
    expect(lightCampfire(lit, roster)).toBe(lit);
    expect(goDeeper(lit).campfire).toBe(false);
    // Not without the meat, and not away from the way deeper.
    expect(campfireState({ ...hurt, loot: { ...run.loot, materials: { provisions: rules.campfire.provisions - 1 } } }).can).toBe(false);
    expect(campfireState({ ...hurt, at: run.map.start }).can).toBe(false);
  });

  it('puts the first-run gift near the way in only before the first woods run is banked', () => {
    const story = newStory();
    const first = startRun(roster, squad(), 'huntingWoods', 'gift', {}, story);
    expect(Object.values(first.map.rooms).filter((r) => r.gift)).toHaveLength(1);
    const later = startRun(roster, squad(), 'huntingWoods', 'gift', {}, { ...story, recruits: { ...story.recruits, firstOffered: true } });
    expect(Object.values(later.map.rooms).filter((r) => r.gift)).toHaveLength(0);
  });
});

describe('the woods’ loot', () => {
  const room = (over: Partial<Room>): Room => ({ id: '1,1', x: 1, y: 1, zone: 'outer', type: 'fight', seed: 's', enemies: [], scale: 1, threats: [], depth: 0, ...over });
  const gearOf = (finds: ReturnType<typeof fightLoot>) => finds.flatMap((f) => (f.kind === 'gear' ? [f.piece] : []));
  const meatOf = (finds: ReturnType<typeof fightLoot>) => finds.reduce((n, f) => n + (f.kind === 'material' && f.id === 'provisions' ? f.amount : 0), 0);
  const ofFamily = (itemId: string, families: string[]) => {
    const profile = gearProfiles[(itemById[itemId] as GearDef).gearType!];
    return families.includes(profile.familyTag) || (!!profile.secondFamily && families.includes(profile.secondFamily));
  };

  it('never drops gear above uncommon, and mostly the woods’ own families', () => {
    const pieces = Array.from({ length: 300 }, (_, i) => [...gearOf(fightLoot(room({ seed: `f${i}` }), woods)), ...gearOf(lootRoom(room({ type: 'loot', seed: `l${i}`, depth: 20 }), woods))]).flat();
    expect(pieces.length).toBeGreaterThan(50);
    for (const p of pieces) expect(['common', 'uncommon']).toContain(p.rarity);
    expect(pieces.filter((p) => ofFamily(p.itemId, rules.families)).length / pieces.length).toBeGreaterThan(0.5);
  });

  it('pays more meat deeper in, and the elite pays its own and a sure uncommon piece', () => {
    const avg = (depth: number) => Array.from({ length: 100 }, (_, i) => meatOf(fightLoot(room({ seed: `m${i}`, depth }), woods))).reduce((a, b) => a + b, 0) / 100;
    expect(avg(12)).toBeGreaterThan(avg(0));
    for (let i = 0; i < 20; i++) {
      const finds = fightLoot(room({ seed: `e${i}`, depth: 12, elite: true }), woods);
      expect(gearOf(finds).some((p) => p.rarity === 'uncommon')).toBe(true);
      expect(meatOf(finds)).toBeGreaterThanOrEqual(rules.elite.provisions[0]);
    }
  });

  it('the first-run gift is an uncommon piece of the gift’s family', () => {
    for (let i = 0; i < 20; i++) {
      for (const finds of [fightLoot(room({ seed: `g${i}`, gift: true }), woods), lootRoom(room({ type: 'loot', seed: `g${i}`, gift: true }), woods)]) {
        expect(gearOf(finds).some((p) => p.rarity === 'uncommon' && ofFamily(p.itemId, [rules.firstRunGift.family]))).toBe(true);
      }
    }
  });

  it('a felled tree pays exactly its timber when entered', () => {
    for (const seed of seeds.slice(0, 8)) {
      const finds = felledTreeLoot(room({ type: 'felledTree', seed: `${seed}|room|9,9` }), woods);
      expect(finds).toEqual([{ kind: 'material', id: 'timber', amount: 3 }]);
    }
  });
});

describe('the woods on the Set Out card', () => {
  it('lists the bands’ beasts and old one-eye, and counts the squad’s tags of a family', () => {
    const foes = locationFoes(woods);
    for (const id of ['forestWolfPup', 'forestGreyWolf', 'forestBerserkBoar', 'oldOneEye']) expect(foes).toContain(id);
    // The druid is Wild by class; the warrior and the cleric aren't.
    expect(squadFamilyTags({ roster, squad: squad(['warrior', 'cleric', 'druid']) }, 'wild')).toBeGreaterThanOrEqual(1);
    expect(squadFamilyTags({ roster, squad: [] }, 'wild')).toBe(0);
  });
});

describe('v12 → v13', () => {
  it('turns a woods run’s den into the way deeper, keeping what it carries, and leaves other runs alone', () => {
    const run = startRun(roster, squad(), 'huntingWoods', 'migrate');
    const deeper = wayDeeper(run);
    // A v12 woods run: the den was a boss room with old one-eye, and a fight waiting there.
    const old: RunState = {
      ...run,
      stretch: undefined,
      depthBase: undefined,
      map: { ...run.map, rooms: { ...run.map.rooms, [deeper.id]: { ...deeper, type: 'boss', enemies: ['oldOneEye'] } } },
      pending: { kind: 'fight', roomId: deeper.id, from: run.at, inputs: [], tick: 0 },
      loot: { ...run.loot, gold: 12, materials: { provisions: 3 } },
    };
    const save = { offer: null, profile: null, run: old, pendingSeen: [] };
    const migrated = migrateV12toV13(save).run!;
    expect(migrated.map.rooms[deeper.id].type).toBe('deeper');
    expect(migrated.map.rooms[deeper.id].enemies).toEqual([]);
    expect(migrated.pending).toBeNull();
    expect(migrated.loot).toEqual(old.loot);
    expect(migrated.stretch).toBe(1);
    expect(migrated.depthBase).toBe(0);
    const cave = startRun(roster, squad(), 'cave', 'migrate');
    expect(migrateV12toV13({ ...save, run: cave })).toEqual({ ...save, run: cave });
    expect(migrateV12toV13({ ...save, run: null })).toEqual({ ...save, run: null });
  });
});
