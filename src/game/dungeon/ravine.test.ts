import { locationById } from '@/content/locations';
import { dungeonById } from '@/content/dungeons';
import { mobById } from '@/content/enemies';

import { newProfile, startingOffer } from '../profile';
import { newStory, type StoryState } from '../story';
import { generateMap, neighbours, placeMarrowRoom } from './generate';
import { createRng } from '../generation/rng';
import { roomEnemies, startRun } from './run';
import { fightLoot, rockfallLoot, sideRoomLoot } from './loot';
import type { RunState } from './types';

// The Ravine (doc/design/act-one-part-3-prompt.md §3): a repeatable zone under
// the woods' strength + 10%, with rockfall rooms, a locked side room and the
// brood mother at the bottom. Her stats go through the room's scale once and
// only once: base × the ravineDepths factor × endRoom.scale.

const offer = startingOffer('ravine-test');
const profile = () => newProfile(offer, [offer[0].hero.id, offer[1].hero.id, offer[2].hero.id], 'ravine-test');
const heard = (): StoryState => ({ ...newStory(), flags: { ...newStory().flags, oddaRescued: true, ravineHeard: true } });

const ravine = locationById.ravine;

describe('the ravine’s maps', () => {
  it('are 6 to 8 rooms each, way in included, drawn from 2 templates', () => {
    expect(ravine.templates).toHaveLength(2);
    for (const template of ravine.templates) {
      const rooms = template.rows.join('').split('').filter((c) => c !== '.');
      expect(rooms.length).toBeGreaterThanOrEqual(6);
      expect(rooms.length).toBeLessThanOrEqual(8);
    }
  });

  it('generate with 6 torches’ worth of rooms, a brood-mother X room and rockfall rooms that carry Traps', () => {
    for (const seed of ['v1', 'v2', 'v3', 'v4', 'v5', 'v6']) {
      const map = generateMap(ravine, seed);
      const rooms = Object.values(map.rooms);
      expect(rooms.length).toBeGreaterThanOrEqual(6);
      const boss = rooms.find((r) => r.type === 'boss')!;
      expect(boss.enemies[0]).toBe('ravineBroodMother');
      // Rockfall rooms: no fight, always the Traps threat.
      const rockfalls = rooms.filter((r) => r.type === 'rockfall');
      for (const room of rockfalls) {
        expect(room.enemies).toEqual([]);
        expect(room.threats).toEqual([{ id: 'traps', level: expect.any(Number) }]);
        expect(room.threats.every((t) => t.id === 'traps')).toBe(true);
      }
      // Every map has a fork and its side room is a loot room.
      const sideDoor = map.doors.find((d) => d.lock === 'side')!;
      const sideId = [sideDoor.a, sideDoor.b].find((id) => neighbours(map.doors, id).length === 1)!;
      expect(map.rooms[sideId].type).toBe('loot');
      expect(map.rooms[sideId].sideRoom).toBe(true);
    }
  });
});

describe('the brood mother', () => {
  it('ends up at exactly base × factor × endRoom.scale — nothing else multiplies her', () => {
    const factor = 5.0;
    const base = mobById.ravineBroodMother;
    // Her mob entry is baked at the ravineDepths factor (tier 1: TIER_SCALE[0] = 1).
    expect(base.hp).toBe(Math.round(45 * factor));
    expect(base.damage).toBe(Math.round(6 * factor));
    for (const seed of ['b1', 'b2', 'b3', 'b4']) {
      const map = generateMap(ravine, seed);
      const boss = Object.values(map.rooms).find((r) => r.type === 'boss')!;
      // The room's scale is the endRoom's alone (no location enemyScale, no boss or mini-boss scale).
      expect(boss.scale).toBe(ravine.endRoom!.scale ?? 1);
      const enemies = roomEnemies(boss);
      expect(enemies[0].hp).toBe(Math.round(base.hp * (ravine.endRoom!.scale ?? 1)));
      expect(enemies[0].damage).toBe(Math.round(base.damage * (ravine.endRoom!.scale ?? 1)));
      // The spider rides along at the same scale, or not at all.
      const withSpider = enemies.length === 2 ? enemies[1] : null;
      if (withSpider) {
        expect(withSpider.hp).toBe(Math.round(mobById.ravineBurrowSpider.hp * (ravine.endRoom!.scale ?? 1)));
      }
    }
  });

  it('her room has more total enemy HP than the strongest regular ravineDepths encounter', () => {
    const encounters = dungeonById.ravineDepths.encounters.filter((e) => e.type === 'fight');
    const strongest = Math.max(
      ...encounters.map((e) => e.mobs.reduce((sum, g) => sum + mobById[g.mobId].hp * g.count, 0)),
    );
    const scale = ravine.endRoom!.scale ?? 1;
    expect(mobById.ravineBroodMother.hp * scale).toBeGreaterThan(strongest);
    // With the spider along it only grows.
    expect(mobById.ravineBroodMother.hp * scale + mobById.ravineBurrowSpider.hp * scale).toBeGreaterThan(strongest);
  });
});

describe('the ravine’s rewards', () => {
  it('a rockfall banks its stone, and the side room its own, better table', () => {
    const map = generateMap(ravine, 'w1');
    const rockfall = Object.values(map.rooms).find((r) => r.type === 'rockfall');
    if (rockfall) {
      const finds = rockfallLoot(rockfall, ravine);
      expect(finds).toEqual([{ kind: 'material', id: 'stone', amount: 3 }]);
    }
    const side = Object.values(map.rooms).find((r) => r.sideRoom)!;
    const finds = sideRoomLoot(side, ravine);
    // Gold in the side room's own range, one consumable, and its stone.
    const gold = finds.find((f) => f.kind === 'gold')!;
    expect(gold.amount).toBeGreaterThanOrEqual(8);
    expect(gold.amount).toBeLessThanOrEqual(15);
    expect(finds.filter((f) => f.kind === 'consumable')).toHaveLength(1);
    const stone = finds.find((f) => f.kind === 'material')!;
    expect(stone.amount).toBeGreaterThanOrEqual(3);
    expect(stone.amount).toBeLessThanOrEqual(4);
  });

  it('a won fight can bank stone too (the wreckers carry it, the spiders don’t — one range for both)', () => {
    const map = generateMap(ravine, 'w2');
    const fight = Object.values(map.rooms).find((r) => r.type === 'fight')!;
    const stone = fightLoot(fight, ravine).find((f) => f.kind === 'material');
    // The range is 0 to 1: never more.
    expect(stone === undefined || (stone.amount >= 0 && stone.amount <= 1)).toBe(true);
  });
});

describe('the runs there', () => {
  it('a run through the ravine starts with the location’s torches', () => {
    const run: RunState = startRun(profile().roster, profile().squad, 'ravine', 'run-1', {}, heard());
    expect(run.torches).toBe(ravine.torches);
    expect(run.map.locationId).toBe('ravine');
  });

  it('the marrow step draws from the seeded RNG and keeps every promise placeMarrowRoom makes', () => {
    const map = generateMap(ravine, 'run-2');
    const rng = createRng('run-2|marrow');
    const withMarrow = placeMarrowRoom(map, rng);
    const room = Object.values(withMarrow.rooms).find((r) => r.marrow)!;
    expect([withMarrow.start, ...Object.values(withMarrow.rooms).filter((r) => r.type === 'boss' || r.sideRoom).map((r) => r.id)]).not.toContain(room.id);
    // Deterministic: the same seed places him again.
    const again = placeMarrowRoom(generateMap(ravine, 'run-2'), createRng('run-2|marrow'));
    expect(Object.values(again.rooms).find((r) => r.marrow)!.id).toBe(room.id);
  });
});
