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
import { bandFight, depthBand, generateMap, placeOneEye } from './generate';
import { felledTreeLoot, fightLoot, lootRoom } from './loot';
import { atWayDeeper, campfireState, deepest, enterRoom, goDeeper, headHome, lightCampfire, startRun, type SquadSlot } from './run';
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

  it('placeOneEye makes the first band 2 fight room his (flow fixes §9)', () => {
    let placed = 0;
    for (const seed of seeds) {
      const map = generateMap(woods, seed, 6); // a stretch whose way in is already 6 deep: every room is band 2+
      // The first fight room at depth 6 or more.
      const candidates = Object.values(map.rooms).filter((r) => r.type === 'fight' && depthBand(rules, r.depth ?? 0) >= 2);
      const first = candidates.sort((a, b) => (a.depth ?? 0) - (b.depth ?? 0) || a.id.localeCompare(b.id))[0];
      const out = placeOneEye(map, rules);
      const elites = Object.values(out.rooms).filter((r) => r.elite);
      if (!first) {
        expect(elites).toHaveLength(0);
        continue;
      }
      placed++;
      // Exactly one guaranteed placement, the first band 2+ fight room (deeper rooms may also roll the 12% roam).
      const guaranteed = elites.filter((r) => r.id === first.id);
      expect(guaranteed).toHaveLength(1);
      expect(guaranteed[0].id).toBe(first.id);
      expect(guaranteed[0].enemies).toEqual(rules.elite.enemies);
    }
    expect(placed).toBeGreaterThan(0);
    // A first-stretch map (nothing at band 2) is left alone.
    const shallow = generateMap(woods, seeds[0]);
    expect(Object.values(placeOneEye(shallow, rules).rooms).some((r) => r.elite)).toBe(false);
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
    const run = startRun(roster, squad(), 'huntingWoods', 'deeper', {}, { ...newStory(), flags: { ...newStory().flags, woodsFirstDone: true } });
    expect(run.firstWoods).toBeUndefined();
    expect(goDeeper(run)).toBe(run);
    const there: RunState = { ...atDeeper(run), torches: 2, darkness: 1, loot: { ...run.loot, gold: 9, materials: { meat: 4 } }, heroes: run.heroes.map((h) => ({ ...h, hp: 10 })) };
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

  it('lights the campfire once per way deeper, paid in meat, healing every standing hero by its share — free before the kitchen', () => {
    const run = startRun(roster, squad(), 'huntingWoods', 'fire', {}, { ...newStory(), flags: { ...newStory().flags, woodsFirstDone: true } });
    const hurt: RunState = { ...atDeeper(run), loot: { ...run.loot, materials: { meat: 5 } }, heroes: run.heroes.map((h, i) => ({ ...h, hp: 5, out: i === 2 })) };
    // Before the kitchen the fire costs nothing (flow fixes §7).
    expect(campfireState(hurt, false)).toEqual({ cost: 0, heal: rules.campfire.heal, can: true });
    const litFree = lightCampfire(hurt, roster, false);
    expect(litFree.loot.materials.meat).toBe(5);
    expect(litFree.campfire).toBe(true);
    litFree.heroes.forEach((h, i) => {
      if (i === 2) expect(h).toEqual(litFree.heroes[2]);
      else expect(h.hp).toBeGreaterThan(5);
    });
    // After the kitchen it costs its meat.
    const lit = lightCampfire(hurt, roster, true);
    expect(lit.loot.materials.meat).toBe(5 - rules.campfire.meat);
    expect(campfireState(hurt, true).cost).toBe(rules.campfire.meat);
    // Once per way deeper; the next way deeper can be lit again.
    expect(lightCampfire(lit, roster, true)).toBe(lit);
    expect(goDeeper(lit).campfire).toBe(false);
    // Not without the meat (after the kitchen), and not away from the way deeper.
    expect(campfireState({ ...hurt, loot: { ...run.loot, materials: { meat: rules.campfire.meat - 1 } } }, true).can).toBe(false);
    expect(campfireState({ ...hurt, at: run.map.start }, false).can).toBe(false);
  });

  it('the first woods run is one stretch: its far room is a way out, head home wins the run, and there is no campfire or way deeper', () => {
    const story = newStory();
    const first = startRun(roster, squad(), 'huntingWoods', 'first', {}, story);
    expect(first.firstWoods).toBe(true);
    // The gift is still on the first run.
    expect(Object.values(first.map.rooms).filter((r) => r.gift)).toHaveLength(1);
    const there = atDeeper(first);
    expect(atWayDeeper(there)).toBe(true);
    expect(campfireState(there, false).can).toBe(false);
    expect(goDeeper(there)).toBe(there);
    const home = headHome(there);
    expect(home.status).toBe('won');
    // From the second run the way deeper goes deeper and the campfire can be lit.
    const second = startRun(roster, squad(), 'huntingWoods', 'second', {}, { ...story, flags: { ...story.flags, woodsFirstDone: true } });
    expect(second.firstWoods).toBeUndefined();
    expect(Object.values(second.map.rooms).filter((r) => r.gift)).toHaveLength(0);
    const there2 = atDeeper(second);
    expect(goDeeper(there2).stretch).toBe(2);
    expect(campfireState({ ...there2, loot: { ...there2.loot, materials: { meat: 5 } } }, false).can).toBe(true);
    // headHome refuses off the first run's way out.
    expect(headHome(there2)).toBe(there2);
  });

  it('puts the first-run gift near the way in only before the first woods run is banked', () => {
    const story = newStory();
    const first = startRun(roster, squad(), 'huntingWoods', 'gift', {}, story);
    expect(Object.values(first.map.rooms).filter((r) => r.gift)).toHaveLength(1);
    const later = startRun(roster, squad(), 'huntingWoods', 'gift', {}, { ...story, flags: { ...story.flags, woodsFirstDone: true } });
    expect(Object.values(later.map.rooms).filter((r) => r.gift)).toHaveLength(0);
  });
});

describe('old one-eye on the run', () => {
  it('is due from the second woods run, not the first, and roams again once beaten', () => {
    const base = { ...newStory(), flags: { ...newStory().flags, oddaRescued: true } };
    // Run 1: never due (only the 12% roam from band 3, and the first stretch never reaches it).
    const first = startRun(roster, squad(), 'huntingWoods', 'eye-1', {}, base);
    expect(first.oneEyeDue).toBeUndefined();
    expect(Object.values(first.map.rooms).some((r) => r.elite)).toBe(false);
    // Run 2+: due — and a stretch deep enough (depth 6+, band 2) gets its first fight room made his.
    for (const seed of ['eye-2', 'eye-3', 'eye-4']) {
      const run = startRun(roster, squad(), 'huntingWoods', seed, {}, { ...base, flags: { ...base.flags, woodsFirstDone: true } });
      expect(run.oneEyeDue).toBe(true);
      // Stretch 3 is always 6+ deep (the way deeper of stretch 2), so its first band 2 fight room is his.
      const deep = goDeeper(goDeeper(atDeeper(run)));
      const elites = Object.values(deep.map.rooms).filter((r) => r.elite);
      const guaranteed = elites.find((r) => r.enemies.includes('oldOneEye') && depthBand(rules, r.depth ?? 0) >= 2);
      expect(guaranteed).toBeDefined();
    }
    // Once beaten, no guaranteed placement: back to roaming only (band 3+, by chance).
    const beaten = startRun(roster, squad(), 'huntingWoods', 'eye-5', {}, { ...base, flags: { ...base.flags, woodsFirstDone: true, oneEyeBeaten: true } });
    expect(beaten.oneEyeDue).toBeUndefined();
    const deeper = goDeeper(goDeeper(atDeeper(beaten)));
    expect(Object.values(deeper.map.rooms).some((r) => r.elite && r.enemies.includes('oldOneEye') && depthBand(rules, r.depth ?? 0) < 3)).toBe(false);
  });
});

describe('the woods’ loot', () => {
  const room = (over: Partial<Room>): Room => ({ id: '1,1', x: 1, y: 1, zone: 'outer', type: 'fight', seed: 's', enemies: [], scale: 1, threats: [], depth: 0, ...over });
  const gearOf = (finds: ReturnType<typeof fightLoot>) => finds.flatMap((f) => (f.kind === 'gear' ? [f.piece] : []));
  const meatOf = (finds: ReturnType<typeof fightLoot>) => finds.reduce((n, f) => n + (f.kind === 'material' && f.id === 'meat' ? f.amount : 0), 0);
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
      expect(meatOf(finds)).toBeGreaterThanOrEqual(rules.elite.meat[0]);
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
      loot: { ...run.loot, gold: 12, materials: { meat: 3 } },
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
