import { locationById } from '@/content/locations';
import { storyRules } from '@/content/story';

import { newProfile, startingOffer } from '../profile';
import type { StoryState } from '../story';
import { newStory } from '../story';
import { generateMap, neighbours, placeAllyRoom } from './generate';
import { resolveFight, roomFight, startRun } from './run';
import type { FightOutcome } from '../fight/fight';
import type { RunState } from './types';

// Tamsin's room on a woods run (doc/design/act-one-part-2-prompt.md §6): the
// furthest room from the way in that isn't the X room becomes his fight, and a
// won fight there rescues him with bonus timber. He stays out of the fight (up his tree).

const offer = startingOffer('tamsin-test');
const profile = () => newProfile(offer, [offer[0].hero.id, offer[1].hero.id, offer[2].hero.id], 'tamsin-test');
const heard = (rescued = false): StoryState => ({
  ...newStory(),
  flags: { ...newStory().flags, oddaRescued: true, tamsinHeard: true, tamsinRescued: rescued },
});

/** BFS distance from the way in, by room id. */
const distFromStart = (map: RunState['map']) => {
  const dist = new Map([[map.start, 0]]);
  const queue = [map.start];
  while (queue.length > 0) {
    const id = queue.shift()!;
    for (const next of neighbours(map.doors, id)) if (!dist.has(next)) { dist.set(next, dist.get(id)! + 1); queue.push(next); }
  }
  return dist;
};

describe('Tamsin’s room on the woods map', () => {
  it('the furthest room from the way in that isn’t the way deeper becomes his fight', () => {
    for (const seed of ['w1', 'w2', 'w3', 'w4', 'w5']) {
      const map = generateMap(locationById.huntingWoods, seed);
      const withAlly = placeAllyRoom(map, [...storyRules.tamsinEnemies], { id: 'tamsin', hp: storyRules.tamsinHp });
      const allyRooms = Object.values(withAlly.rooms).filter((r) => r.ally);
      expect(allyRooms).toHaveLength(1);
      const room = allyRooms[0];
      expect(room.type).toBe('fight');
      expect(room.enemies).toEqual([...storyRules.tamsinEnemies]);
      expect(room.ally).toEqual({ id: 'tamsin', hp: storyRules.tamsinHp });
      // It is the furthest room from the way in, short of the way deeper.
      const dist = distFromStart(withAlly);
      const furthest = Math.max(...[...dist.entries()].filter(([id]) => withAlly.rooms[id].type !== 'boss' && withAlly.rooms[id].type !== 'deeper').map(([, d]) => d));
      expect(dist.get(room.id)).toBe(furthest);
      expect(room.id).not.toBe(withAlly.start);
    }
  });

  it('startRun places his room on a woods run where he’s been heard of but not rescued — and nowhere else', () => {
    const p = profile();
    const run = startRun(p.roster, p.squad, 'huntingWoods', 'run-1', {}, heard());
    expect(Object.values(run.map.rooms).filter((r) => r.ally)).toHaveLength(1);
    // Without the word of him, or once he’s rescued, the woods are plain.
    const plain = startRun(p.roster, p.squad, 'huntingWoods', 'run-2', {}, { ...newStory(), flags: { ...newStory().flags, oddaRescued: true } });
    expect(Object.values(plain.map.rooms).some((r) => r.ally)).toBe(false);
    const rescued = startRun(p.roster, p.squad, 'huntingWoods', 'run-3', {}, heard(true));
    expect(Object.values(rescued.map.rooms).some((r) => r.ally)).toBe(false);
    // Other locations never get one.
    const cave = startRun(p.roster, p.squad, 'cave', 'run-4', {}, heard());
    expect(Object.values(cave.map.rooms).some((r) => r.ally)).toBe(false);
  });
});

describe('resolving Tamsin’s fight on the run', () => {
  const wonOutcome = (run: RunState): FightOutcome => ({
    result: 'won',
    rounds: 3,
    ticks: 30,
    heroes: run.heroes.map((h) => ({ heroId: h.heroId, hp: 10, out: false, consumableCharges: 0, potionLeft: false })),
    carry: { specialsSpent: [] } as unknown as FightOutcome['carry'],
    encounter: { kind: 'fight', name: 'tamsin', groups: [], cleared: true, rounds: 3 } as unknown as FightOutcome['encounter'],
    extraLootRolls: 0,
    stolen: { gold: 0, consumables: [] },
  });

  const tamsinRun = (): RunState => {
    const p = profile();
    const run = startRun(p.roster, p.squad, 'huntingWoods', 'fight-run', {}, heard());
    const roomId = Object.values(run.map.rooms).find((r) => r.ally)!.id;
    return { ...run, pending: { kind: 'fight', roomId, from: run.at, inputs: [], tick: 0 } };
  };

  it('keeps Tamsin out of the fight: only the squad is on the hero side', () => {
    const p = profile();
    const run = tamsinRun();
    const roomId = (run.pending as { roomId: string }).roomId;
    const { party, room } = roomFight(run, p.roster, roomId);
    expect(party.map((h) => h.member.heroId)).toEqual(run.heroes.map((h) => h.heroId));
    expect(party.some((h) => h.member.ally)).toBe(false);
    expect(room.enemies.map((e) => e.id)).toEqual([...storyRules.tamsinEnemies]);
  });

  it('a won fight rescues him and pays the bonus timber', () => {
    const run = tamsinRun();
    const before = run.loot.materials.timber ?? 0;
    const won = resolveFight(run, wonOutcome(run));
    expect(won.rescued).toBe('tamsin');
    expect((won.loot.materials.timber ?? 0) - before).toBeGreaterThanOrEqual(storyRules.tamsinTimber);
    expect(won.heroes.map((h) => h.heroId)).toEqual(run.heroes.map((h) => h.heroId));
    expect(won.heroes.every((h) => h.hp === 10)).toBe(true);
  });

  it('a lost fight rescues no one', () => {
    const run = tamsinRun();
    const lost = resolveFight(run, { ...wonOutcome(run), result: 'lost' });
    expect(lost.status).toBe('wiped');
    expect(lost.rescued).toBeUndefined();
  });
});
