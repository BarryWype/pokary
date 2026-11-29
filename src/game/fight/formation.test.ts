import { member } from '../expeditions/familyTestHelpers';
import type { MobDef } from '../types';
import { createFight, replay, step, view, type FightHero, type RoomFight } from './fight';
import { formationSwap, plannedFocus, plannedRows, withRowOrders } from './formation';

const lanes = () => [
  { heroId: 'a', row: 'front' as const, out: false },
  { heroId: 'b', row: 'back' as const, out: false },
  { heroId: 'c', row: 'back' as const, out: false },
];
const hero = (id: string, row: 'front' | 'back'): FightHero => ({ member: member(id, { power: 10 }), row, consumableCharges: 0, potionLeft: false });
const mob = (id: string): MobDef => ({ id, name: id, hp: 200, damage: 2, damageType: 'power', speed: 1, tags: ['beast'] });
const room: RoomFight = { name: 'test', enemies: [mob('rat'), mob('bat')], isBoss: false, threats: [], tier: 1 };

describe('the formation', () => {
  it('sends a back hero to the front and the front-liner to the back', () => {
    expect(formationSwap(lanes(), 'b', 'front')).toEqual([
      { kind: 'row', heroId: 'b', row: 'front' },
      { kind: 'row', heroId: 'a', row: 'back' },
    ]);
  });

  it('swaps the other way: a front hero to the back brings the back-liners forward', () => {
    expect(formationSwap(lanes(), 'a', 'back')).toEqual([
      { kind: 'row', heroId: 'a', row: 'back' },
      { kind: 'row', heroId: 'b', row: 'front' },
      { kind: 'row', heroId: 'c', row: 'front' },
    ]);
  });

  it('clears a downed front-liner out of the way, and orders nothing for a hero already in the lane', () => {
    const heroes = lanes().map((h) => (h.heroId === 'a' ? { ...h, out: true } : h));
    expect(formationSwap(heroes, 'b', 'front')).toEqual([
      { kind: 'row', heroId: 'b', row: 'front' },
      { kind: 'row', heroId: 'a', row: 'back' },
    ]);
    expect(formationSwap(lanes(), 'a', 'front')).toEqual([]);
  });

  it('puts a living hero in front of a downed one for free: only the living mover’s gauge resets', () => {
    const party = [hero('a', 'front'), hero('b', 'back'), hero('c', 'back')];
    party[0] = { ...party[0], member: { ...party[0].member, hp: 0 } };
    const state = createFight(party, room, 'downed');
    expect(view(state).heroes[0].out).toBe(true);
    for (let i = 0; i < 20; i++) step(state); // let the gauges fill a while
    const { events } = step(state, formationSwap(view(state).heroes, 'b', 'front'));
    expect(view(state).heroes.map((h) => h.row)).toEqual(['back', 'front', 'back']);
    expect(events.filter((e) => e.kind === 'hit')).toEqual([]);
    // The mover's gauge went back to (almost) 0; the bystander kept theirs.
    expect(view(state).heroes[1].gauge).toBeLessThan(view(state).heroes[2].gauge);
  });

  it('shows the planned rows and focus before the round plays them', () => {
    const orders = [...formationSwap(lanes(), 'b', 'front'), { kind: 'focus' as const, enemy: 1 }];
    expect(plannedRows(lanes(), orders).map((h) => h.row)).toEqual(['back', 'front', 'back']);
    expect(plannedFocus(0, orders)).toBe(1);
    expect(plannedFocus(0, [])).toBe(0);
  });

  it('folds a second swap into the queue: moving a hero back where they stand orders nothing', () => {
    const first = withRowOrders(lanes(), [{ kind: 'focus', enemy: 1 }], formationSwap(lanes(), 'b', 'front'));
    const back = withRowOrders(lanes(), first, formationSwap(plannedRows(lanes(), first), 'a', 'front'));
    expect(back).toEqual([{ kind: 'focus', enemy: 1 }]);
  });

  it('resets every mover’s gauge, and replays the same', () => {
    const party = () => [hero('a', 'front'), hero('b', 'back'), hero('c', 'back')];
    const state = createFight(party(), room, 'swap');
    const orders = formationSwap(view(state).heroes, 'b', 'front');
    const { events } = step(state, orders);
    expect(view(state).heroes.map((h) => h.row)).toEqual(['back', 'front', 'back']);
    const hitters = new Set(events.flatMap((e) => (e.kind === 'hit' && e.hero !== null ? [e.hero] : [])));
    expect(hitters.has(0)).toBe(false);
    expect(hitters.has(1)).toBe(false);
    step(state);
    const again = replay(party(), room, 'swap', state.inputs, undefined, undefined, state.tick);
    expect(view(again)).toEqual(view(state));
  });
});
