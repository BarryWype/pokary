import { newHero } from '@/content/heroes';
import { itemById } from '@/content/lookup';

import { newProfile, startingOffer, type Profile } from '../profile';
import type { GearDef } from '../types';
import { equipFromBag, heroBag, slotFit, unequip } from './bag';

const offer = startingOffer('bag');
const picked = [offer[0].hero.id, offer[3].hero.id, offer[4].hero.id];
/** The guild with a spare piece (another recruit's weapon) in the bag and two firebombs. */
const guild = (): Profile => {
  const p = newProfile(offer, picked, 'b');
  return { ...p, consumables: { firebomb: 2 }, lockpicks: 1, roster: { ...p.roster, gear: [...p.roster.gear, offer[1].gear[0]] } };
};
const hero = (p: Profile, i = 0) => p.roster.heroes.find((h) => h.id === picked[i])!;
const spare = offer[1].gear[0];
const spareSlot = (itemById[spare.itemId] as GearDef).slot as 'weapon';

describe('the bag', () => {
  it('lists the gear the hero does not wear, then the consumable stock, then the lockpicks', () => {
    const p = guild();
    const bag = heroBag(p, picked[0]);
    const own = Object.values(hero(p).equipment);
    expect(bag.filter((e) => e.kind === 'gear').map((e) => e.kind === 'gear' && e.uid)).toEqual(
      p.roster.gear.filter((g) => !own.includes(g.uid)).map((g) => g.uid),
    );
    expect(bag.slice(-2)).toEqual([{ kind: 'consumable', itemId: 'firebomb' }, { kind: 'lockpick' }]);
  });
});

describe('what fits a slot', () => {
  it('fits a piece of the slot that nobody else wears', () => {
    expect(slotFit(guild(), picked[0], spareSlot, { kind: 'gear', uid: spare.uid })).toBeNull();
  });

  it('says which slot a piece goes in', () => {
    expect(slotFit(guild(), picked[0], 'armor', { kind: 'gear', uid: spare.uid })).toBe(`Goes in the weapon slot`);
    expect(slotFit(guild(), picked[0], 'consumable', { kind: 'gear', uid: spare.uid })).toBe(`Goes in the weapon slot`);
  });

  it('refuses a piece another hero wears', () => {
    const p = guild();
    const other = hero(p, 1);
    expect(slotFit(p, picked[0], 'weapon', { kind: 'gear', uid: other.equipment.weapon! })).toBe(`Worn by ${other.name}`);
  });

  it('keeps consumables to the consumable slots, and the second potion slot to healing', () => {
    const p = guild();
    expect(slotFit(p, picked[0], 'weapon', { kind: 'consumable', itemId: 'firebomb' })).toBe('Goes in the consumable slot');
    expect(slotFit(p, picked[0], 'consumable', { kind: 'consumable', itemId: 'firebomb' })).toBeNull();
    expect(slotFit(p, picked[0], 'potion', { kind: 'consumable', itemId: 'firebomb' })).toBe('Healing potions only');
    expect(slotFit({ ...p, consumables: { healingPotion: 1 } }, picked[0], 'potion', { kind: 'consumable', itemId: 'healingPotion' })).toBeNull();
    expect(slotFit({ ...p, consumables: { firebomb: 0 } }, picked[0], 'consumable', { kind: 'consumable', itemId: 'firebomb' })).toBe('None left');
  });

  it('never fits a lockpick', () => {
    expect(slotFit(guild(), picked[0], 'consumable', { kind: 'lockpick' })).toBe('Used on the map');
  });
});

describe('equipping from the bag', () => {
  it('equips a fitting piece, and the old one takes its cell in the bag', () => {
    const p = guild();
    const old = hero(p).equipment.weapon!;
    const before = heroBag(p, picked[0]);
    const cell = before.findIndex((e) => e.kind === 'gear' && e.uid === spare.uid);
    const next = equipFromBag(p, picked[0], 'weapon', { kind: 'gear', uid: spare.uid });
    expect(hero(next).equipment.weapon).toBe(spare.uid);
    const after = heroBag(next, picked[0]);
    expect(after[cell]).toEqual({ kind: 'gear', uid: old });
    expect(after).toHaveLength(before.length);
  });

  it('changes nothing for an entry that does not fit', () => {
    const p = guild();
    expect(equipFromBag(p, picked[0], 'armor', { kind: 'gear', uid: spare.uid })).toBe(p);
    expect(equipFromBag(p, picked[0], 'consumable', { kind: 'lockpick' })).toBe(p);
    expect(equipFromBag(p, picked[0], 'weapon', { kind: 'gear', uid: hero(p, 1).equipment.weapon! })).toBe(p);
  });

  it('swaps a consumable, the old one taking the cell of a stack that ran out', () => {
    const p = { ...guild(), consumables: { smokeBomb: 1, firebomb: 1, quicksilver: 1 } };
    const old = hero(p).equipment.consumable!;
    const next = equipFromBag(p, picked[0], 'consumable', { kind: 'consumable', itemId: 'firebomb' });
    expect(hero(next).equipment.consumable).toBe('firebomb');
    const stock = heroBag(next, picked[0]).filter((e) => e.kind === 'consumable');
    expect(stock).toEqual([
      { kind: 'consumable', itemId: 'smokeBomb' },
      { kind: 'consumable', itemId: old },
      { kind: 'consumable', itemId: 'quicksilver' },
    ]);
  });

  it('unequips into the bag', () => {
    const p = guild();
    const old = hero(p).equipment.weapon!;
    const next = unequip(p, picked[0], 'weapon');
    expect(hero(next).equipment.weapon).toBeNull();
    expect(heroBag(next, picked[0])).toContainEqual({ kind: 'gear', uid: old });
    const potion = hero(p).equipment.consumable!;
    const emptied = unequip(p, picked[0], 'consumable');
    expect(hero(emptied).equipment.consumable).toBeNull();
    expect(emptied.consumables[potion]).toBe((p.consumables[potion] ?? 0) + 1);
  });

  it('gives the Alchemist’s second slot only healing potions', () => {
    const p = guild();
    const alchemist = newHero('alc', 'Ada', 'alchemist', 'tough');
    const withAlc = { ...p, consumables: { firebomb: 1, healingPotion: 1 }, roster: { ...p.roster, heroes: [...p.roster.heroes, alchemist] } };
    expect(equipFromBag(withAlc, 'alc', 'potion', { kind: 'consumable', itemId: 'firebomb' })).toBe(withAlc);
    const next = equipFromBag(withAlc, 'alc', 'potion', { kind: 'consumable', itemId: 'healingPotion' });
    expect(next.roster.heroes.find((h) => h.id === 'alc')!.equipment.potion).toBe('healingPotion');
  });
});
