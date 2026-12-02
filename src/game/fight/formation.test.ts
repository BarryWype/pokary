import { member } from '../expeditions/familyTestHelpers';
import type { MobDef } from '../types';
import { createFight, replay, step, view, type FightHero, type RoomFight } from './fight';
import { dropOnto, formationDrop, formationMove, formationSwap, plannedFocus, plannedRows, withRowOrders } from './formation';

const lanes = () => [
  { heroId: 'a', row: 'front' as const, out: false },
  { heroId: 'b', row: 'back' as const, out: false },
  { heroId: 'c', row: 'back' as const, out: false },
];
const hero = (id: string, row: 'front' | 'back'): FightHero => ({ member: member(id, { power: 10 }), row, consumableCharges: 0, potionLeft: false });
const mob = (id: string): MobDef => ({ id, name: id, hp: 200, damage: 2, damageType: 'power', speed: 1, tags: ['beast'] });
const room: RoomFight = { name: 'test', enemies: [mob('rat'), mob('bat')], isBoss: false, threats: [], tier: 1 };

describe('the formation', () => {
  it('moves a back hero to the front alone: the front-liner stays where they are', () => {
    expect(formationMove(lanes(), 'b', 'front')).toEqual([{ kind: 'row', heroId: 'b', row: 'front' }]);
    expect(plannedRows(lanes(), formationMove(lanes(), 'b', 'front')).map((h) => h.row)).toEqual(['front', 'front', 'back']);
  });

  it('moves the lone front hero to the back alone: nobody is pulled forward, and the front lane may stand empty', () => {
    expect(formationMove(lanes(), 'a', 'back')).toEqual([{ kind: 'row', heroId: 'a', row: 'back' }]);
    expect(plannedRows(lanes(), formationMove(lanes(), 'a', 'back')).map((h) => h.row)).toEqual(['back', 'back', 'back']);
  });

  it('lets the whole party stand in front', () => {
    const orders = [...formationMove(lanes(), 'b', 'front'), ...formationMove(lanes(), 'c', 'front')];
    expect(plannedRows(lanes(), orders).map((h) => h.row)).toEqual(['front', 'front', 'front']);
  });

  it('orders nothing for a hero already in the lane', () => {
    expect(formationMove(lanes(), 'a', 'front')).toEqual([]);
    expect(formationMove(lanes(), 'b', 'back')).toEqual([]);
  });

  it('swaps two heroes in different lanes, either way round, and leaves the third alone', () => {
    expect(formationSwap(lanes(), 'b', 'a')).toEqual([
      { kind: 'row', heroId: 'b', row: 'front' },
      { kind: 'row', heroId: 'a', row: 'back' },
    ]);
    expect(plannedRows(lanes(), formationSwap(lanes(), 'a', 'c')).map((h) => h.row)).toEqual(['back', 'back', 'front']);
  });

  it('swaps nothing between heroes of the same lane, or a hero with themselves', () => {
    expect(formationSwap(lanes(), 'b', 'c')).toEqual([]);
    expect(formationSwap(lanes(), 'a', 'a')).toEqual([]);
  });

  it('swaps a downed front-liner out of the way too', () => {
    const heroes = lanes().map((h) => (h.heroId === 'a' ? { ...h, out: true } : h));
    expect(formationSwap(heroes, 'b', 'a')).toEqual([
      { kind: 'row', heroId: 'b', row: 'front' },
      { kind: 'row', heroId: 'a', row: 'back' },
    ]);
  });

  it('finds the hero a drop lands on: the dragged token’s centre inside another token', () => {
    // A column of 80-high tokens, 'a' in front (64 right of the back lane).
    const boxes = [
      { heroId: 'a', x: 64, y: 0, width: 60, height: 80 },
      { heroId: 'b', x: 0, y: 90, width: 60, height: 80 },
      { heroId: 'c', x: 0, y: 180, width: 60, height: 80 },
    ];
    // Straight sideways: an empty part of the front lane.
    expect(dropOnto(boxes, 'b', 64, 0)).toBeNull();
    // Up and to the right: onto 'a'.
    expect(dropOnto(boxes, 'b', 64, -90)).toBe('a');
    // Down onto 'c' in the same lane, and nowhere near anyone.
    expect(dropOnto(boxes, 'b', 0, 85)).toBe('c');
    expect(dropOnto(boxes, 'b', 0, 400)).toBeNull();
    expect(dropOnto(boxes, 'z', 0, 0)).toBeNull();
  });

  it('turns a drop into orders: onto a hero swaps, onto an empty lane moves the hero alone', () => {
    expect(formationDrop(lanes(), 'b', { onto: 'a', lane: 'front' })).toEqual(formationSwap(lanes(), 'b', 'a'));
    expect(formationDrop(lanes(), 'b', { onto: null, lane: 'front' })).toEqual([{ kind: 'row', heroId: 'b', row: 'front' }]);
    // Onto a hero of the dragged one's own lane: nothing moves.
    expect(formationDrop(lanes(), 'b', { onto: 'c', lane: 'back' })).toEqual([]);
  });

  it('puts a living hero in front of a downed one for free: only the living mover’s gauge resets', () => {
    const party = [hero('a', 'front'), hero('b', 'back'), hero('c', 'back')];
    party[0] = { ...party[0], member: { ...party[0].member, hp: 0 } };
    const state = createFight(party, room, 'downed');
    expect(view(state).heroes[0].out).toBe(true);
    for (let i = 0; i < 20; i++) step(state); // let the gauges fill a while
    const { events } = step(state, formationSwap(view(state).heroes, 'b', 'a'));
    expect(view(state).heroes.map((h) => h.row)).toEqual(['back', 'front', 'back']);
    expect(events.filter((e) => e.kind === 'hit')).toEqual([]);
    // The mover's gauge went back to (almost) 0; the bystander kept theirs.
    expect(view(state).heroes[1].gauge).toBeLessThan(view(state).heroes[2].gauge);
  });

  it('shows the planned rows and focus before the round plays them', () => {
    const orders = [...formationSwap(lanes(), 'b', 'a'), { kind: 'focus' as const, enemy: 1 }];
    expect(plannedRows(lanes(), orders).map((h) => h.row)).toEqual(['back', 'front', 'back']);
    expect(plannedFocus(0, orders)).toBe(1);
    expect(plannedFocus(0, [])).toBe(0);
  });

  it('folds a second swap into the queue: moving a hero back where they stand orders nothing', () => {
    const first = withRowOrders(lanes(), [{ kind: 'focus', enemy: 1 }], formationSwap(lanes(), 'b', 'a'));
    const back = withRowOrders(lanes(), first, formationSwap(plannedRows(lanes(), first), 'a', 'b'));
    expect(back).toEqual([{ kind: 'focus', enemy: 1 }]);
  });

  it('plays on with nobody in front: the lone front-liner steps back alone, and the enemies strike the back lane', () => {
    // Strong enough to get past the heroes' armour.
    const biting = { ...room, enemies: [{ ...mob('rat'), damage: 20 }, { ...mob('bat'), damage: 20 }] };
    const state = createFight([hero('a', 'front'), hero('b', 'back'), hero('c', 'back')], biting, 'empty-front');
    step(state, formationMove(view(state).heroes, 'a', 'back'));
    expect(view(state).heroes.map((h) => h.row)).toEqual(['back', 'back', 'back']);
    for (let i = 0; i < 200 && !state.done; i++) step(state);
    expect(view(state).heroes.slice(1).some((h) => h.hp < h.maxHp)).toBe(true);
  });

  it('resets every mover’s gauge, and replays the same', () => {
    const party = () => [hero('a', 'front'), hero('b', 'back'), hero('c', 'back')];
    const state = createFight(party(), room, 'swap');
    const orders = formationSwap(view(state).heroes, 'b', 'a');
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
