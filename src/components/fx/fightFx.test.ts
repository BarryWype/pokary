import { fightFx } from '@/content/fx';
import type { FightEvent } from '@/game/expeditions/simulate';

import { fxOfRound } from './fightFx';

const round = (events: FightEvent[], over: Partial<Parameters<typeof fxOfRound>[1]> = {}) =>
  fxOfRound(events, { elementOf: () => undefined, isBoss: () => false, enemyCount: 2, heroCount: 3, ...over });

describe('fxOfRound', () => {
  test('a hit, a heal and a fall play on their own tokens', () => {
    const { plays } = round([
      { kind: 'hit', hero: 0, enemy: 1, amount: 5 },
      { kind: 'heal', hero: 2, amount: 4 },
      { kind: 'enemyDown', enemy: 0 },
    ]);
    expect(Object.fromEntries(plays)).toEqual({ e1: fightFx.hit, h2: fightFx.heal, e0: fightFx.enemyDown });
  });

  test('on one token the strongest event wins: a fall over the hit that caused it', () => {
    const { plays } = round([
      { kind: 'hit', hero: 0, enemy: 0, amount: 9 },
      { kind: 'enemyDown', enemy: 0 },
      { kind: 'hit', hero: 1, enemy: 0, amount: 1 },
    ]);
    expect(plays).toEqual([['e0', fightFx.enemyDown]]);
  });

  test('a boss falls in its own effect', () => {
    expect(round([{ kind: 'enemyDown', enemy: 1 }], { isBoss: (e) => e === 1 }).plays).toEqual([['e1', fightFx.bossDown]]);
  });

  test("a special's hits take the hero's element; a hero with none hits with the plain spark", () => {
    const events: FightEvent[] = [
      { kind: 'special', hero: 0, specialId: 'elementalBlast' },
      { kind: 'hit', hero: 0, enemy: 0, amount: 3 },
      { kind: 'special', hero: 1, specialId: 'elementalBlast' },
      { kind: 'hit', hero: 1, enemy: 1, amount: 3 },
    ];
    const { plays } = round(events, { elementOf: (h) => (h === 0 ? 'water' : undefined) });
    expect(Object.fromEntries(plays)).toEqual({ e0: fightFx.element.water, e1: fightFx.hit });
  });

  test('a firebomb burns where it hits; a smoke bomb clouds every enemy', () => {
    expect(round([{ kind: 'consumable', hero: 2, itemId: 'firebomb' }, { kind: 'hit', hero: 2, enemy: 0, amount: 4 }]).plays).toEqual([['e0', fightFx.firebomb]]);
    expect(round([{ kind: 'consumable', hero: 0, itemId: 'smokeBomb' }]).plays).toEqual([
      ['e0', fightFx.smokeBomb],
      ['e1', fightFx.smokeBomb],
    ]);
  });

  test('a hurt hero shakes; a roar shakes every hero', () => {
    expect(round([{ kind: 'hurt', hero: 1, amount: 3 }]).shakes).toEqual([1]);
    expect(round([{ kind: 'roar', enemy: 0 }]).shakes).toEqual([0, 1, 2]);
  });
});
