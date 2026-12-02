import { heroClasses } from '@/content/heroes';
import { locationById } from '@/content/locations';
import { itemById } from '@/content/lookup';
import type { MaterialId } from '@/content/materials';
import { baseClasses, rosterCapByInnTier, squadSize, tavernRules } from '@/content/roster';
import { shopPrices } from '@/content/shop';
import { storyRules } from '@/content/story';

import type { SquadSlot } from './dungeon/run';
import { createRng } from './generation/rng';
import type { RunState } from './dungeon/types';
import { heroOffer, recruit, type Recruit } from './roster/recruit';
import { markRavineCalling, markTamsinHeard, newStory, storyAfterRun, type StoryState } from './story';
import { addXp, healingPotion, heroStats } from './team/team';
import { isKnockedOut } from './taverns/heal';
import type { GearDef, InnTier, Roster } from './types';
import { settleBuildings, type BuildingId, type BuildingState } from './village/build';
import { restockIfDue, rollStock, type ShopState } from './village/shop';

// The player's guild between runs: the roster, its gear and consumables, the
// gold banked, the squad they last set up.

export type Profile = {
  roster: Roster;
  /** Owned consumables not in a hero's slot, by item id. */
  consumables: Record<string, number>;
  /** Lockpicks for side doors, bought at the store between runs. */
  lockpicks: number;
  gold: number;
  runsPlayed: number;
  /** Act I's story state: the beats reached and the story cards already shown. */
  story: StoryState;
  /** Each hero's wounds: HP missing, carried between runs (src/game/taverns/heal.ts). */
  wounds: Record<string, number>;
  squad: SquadSlot[];
  /** The tavern's free recruit after the first run: its offer, until one is taken. */
  freeRecruit: { offer: Recruit[]; claimed: boolean } | null;
  /** The tavern's new faces since the last run, hired for gold; a fresh set after every run. */
  tavern: { offer: Recruit[]; hired: boolean[] };
  /** Whether the first-fight tutorial has been shown. */
  seenTutorial: boolean;
  /** Whether the build (workshop) tutorial has been shown. */
  seenBuildTutorial: boolean;
  /** The guild inn's look on the village frieze: 0 run down, 1 patched, 2 restored. */
  innTier: InnTier;
  /** The buildings risen on the rubble sites, keyed by building id. */
  buildings: Record<BuildingId, BuildingState>;
  /** Lifetime dungeon rooms explored: the clock the workshop and the shop's restock read. */
  roomsExplored: number;
  /** The shop's tier, stock and gear for sale. */
  shop: ShopState;
  /** Bosses beaten per location id (what unlocks the next locations). */
  cleared: Record<string, number>;
  /** Materials banked from runs (iron ore from the Collapsed Mine, provisions and timber from the Hunting Woods). */
  materials: Record<MaterialId, number>;
  /** Location ids whose unlock glint has already been shown. */
  seenUnlocks: string[];
  /** Whether the map's legend has been shown on a first visit. Saves from before it have none: not yet shown. */
  seenMapLegend?: boolean;
  /** The seed the next run's map and the free recruit draw from. */
  seed: string;
};

/** A new player's offer, before they pick their squad. */
export const startingOffer = (seed: string) => heroOffer(seed);

/** A new guild with the picked heroes, front row first. Rolls the shop's first stock. */
export function newProfile(offer: Recruit[], picked: string[], seed: string): Profile {
  const chosen = offer.filter((r) => picked.includes(r.hero.id)).slice(0, squadSize);
  const base: Profile = {
    roster: { heroes: chosen.map((r) => r.hero), gear: chosen.flatMap((r) => r.gear) },
    consumables: {},
    lockpicks: 0,
    gold: 0,
    runsPlayed: 0,
    story: newStory(),
    wounds: {},
    squad: chosen.map((r, i) => ({ heroId: r.hero.id, row: i === 0 ? 'front' : 'back' })),
    freeRecruit: null,
    tavern: { offer: [], hired: [] },
    seenTutorial: false,
    seenBuildTutorial: false,
    innTier: 0,
    buildings: { workshop: { state: 'none' } },
    roomsExplored: 0,
    shop: { tier: 0, stock: {}, gear: [], restockedAt: 0 },
    cleared: {},
    materials: { ore: 0, provisions: 0, timber: 0, stone: 0 },
    seenUnlocks: [],
    seed,
  };
  return { ...base, shop: rollStock(base) };
}

/**
 * Kicks a hero out of the guild for good: out of the roster, the squad and the
 * wounds. Their equipped pieces stay in the stash, unequipped.
 */
export function dismissHero(profile: Profile, heroId: string): Profile {
  if (!profile.roster.heroes.some((h) => h.id === heroId)) return profile;
  return {
    ...profile,
    roster: { ...profile.roster, heroes: profile.roster.heroes.filter((h) => h.id !== heroId) },
    squad: profile.squad.filter((s) => s.heroId !== heroId),
    wounds: Object.fromEntries(Object.entries(profile.wounds).filter(([id]) => id !== heroId)),
  };
}

/** Puts a hero in the squad (a free spot, or in place of `replace`) or takes them out. A knocked-out hero can't join. */
export function setSquad(profile: Profile, heroId: string, inSquad: boolean, replace?: string): Profile {
  const without = profile.squad.filter((s) => s.heroId !== heroId && s.heroId !== (inSquad ? replace : undefined));
  if (!inSquad) return { ...profile, squad: without };
  if (isKnockedOut(profile, heroId) || without.length >= squadSize) return profile;
  return { ...profile, squad: [...without, { heroId, row: 'back' }] };
}

export function setSlot(profile: Profile, heroId: string, change: Partial<Pick<SquadSlot, 'row'>>): Profile {
  return { ...profile, squad: profile.squad.map((s) => (s.heroId === heroId ? { ...s, ...change } : s)) };
}

/** The slots a gear piece can be equipped to. */
export type GearSlot = 'helmet' | 'weapon' | 'armor' | 'offhand';

/**
 * Equips a piece of the stash to a hero's slot (null empties it; the piece
 * stays in the stash). The piece must fit the slot and not be worn by another
 * hero.
 */
export function equipGear(profile: Profile, heroId: string, slot: GearSlot, uid: string | null): Profile {
  const hero = profile.roster.heroes.find((h) => h.id === heroId);
  if (!hero) return profile;
  if (uid !== null) {
    const piece = profile.roster.gear.find((g) => g.uid === uid);
    const item = piece ? (itemById[piece.itemId] as GearDef) : null;
    if (!piece || !item || item.slot !== slot) return profile;
    if (profile.roster.heroes.some((h) => h.id !== heroId && h.equipment[slot] === uid)) return profile;
  }
  const heroes = profile.roster.heroes.map((h) => (h.id === heroId ? { ...h, equipment: { ...h.equipment, [slot]: uid } } : h));
  return { ...profile, roster: { ...profile.roster, heroes } };
}

/** Buys a store item for banked gold: a consumable into the stock, or a lockpick for the next run. Refuses when the shop's stock of it is sold out. */
export function buyItem(profile: Profile, itemId: string): Profile {
  const price = shopPrices[itemId];
  const inStock = profile.shop.stock[itemId] ?? 0;
  if (price === undefined || profile.gold < price || inStock <= 0) return profile;
  const shop = { ...profile.shop, stock: { ...profile.shop.stock, [itemId]: inStock - 1 } };
  if (itemId === 'lockpick') return { ...profile, gold: profile.gold - price, lockpicks: profile.lockpicks + 1, shop };
  return { ...profile, gold: profile.gold - price, consumables: { ...profile.consumables, [itemId]: (profile.consumables[itemId] ?? 0) + 1 }, shop };
}

/** Moves a consumable from the stock into the hero's slot (null empties it); the old one goes back. */
export function equipConsumable(profile: Profile, heroId: string, itemId: string | null, slot: 'consumable' | 'potion' = 'consumable'): Profile {
  const hero = profile.roster.heroes.find((h) => h.id === heroId);
  if (!hero) return profile;
  if (itemId && (profile.consumables[itemId] ?? 0) < 1) return profile;
  if (itemId && slot === 'potion' && !healingPotion(itemId)) return profile;
  const consumables = { ...profile.consumables };
  const old = hero.equipment[slot];
  if (old) consumables[old] = (consumables[old] ?? 0) + 1;
  if (itemId) consumables[itemId] -= 1;
  const heroes = profile.roster.heroes.map((h) => (h.id === heroId ? { ...h, equipment: { ...h.equipment, [slot]: itemId } } : h));
  return { ...profile, consumables, roster: { ...profile.roster, heroes } };
}

/**
 * A finished run back home. Won or left: its gold, gear and consumables are
 * banked and the squad shares its XP. Wiped: the loot is lost and the squad
 * comes home knocked out (0 HP, wounds at max). Either way the run's explored
 * rooms are counted (won, left or wiped: the rooms were explored either way),
 * a won story run sets its story flag, the first run banked after Odda's
 * rescue opens the tavern's free recruit, and the buildings and the shop
 * settle against the new roomsExplored.
 *
 * Wounds are recorded from the run's end HP — but never before Odda is
 * rescued, and never on a story map (kind 'story'): the escort patches itself
 * up on the road, and a story wipe just means retry.
 */
export function bankRun(profile: Profile, run: RunState): Profile {
  const squad = run.heroes.map((h) => h.heroId);
  const kept = run.status === 'won' || run.status === 'left';
  const location = locationById[run.map.locationId];
  let story = storyAfterRun(profile.story, run);
  // Wounds: max HP minus the run's end HP (a hero who was out, or a wiped
  // squad, is at max wounds — knocked out). Only after Odda, and never on a story map.
  const wounds = { ...profile.wounds };
  if (story.flags.oddaRescued && location.kind !== 'story') {
    for (const h of run.heroes) {
      const hero = profile.roster.heroes.find((x) => x.id === h.heroId);
      if (!hero) continue;
      const maxHp = heroStats(profile.roster, hero).hp;
      const endHp = run.status === 'wiped' || h.out ? 0 : h.hp;
      wounds[h.heroId] = Math.max(0, Math.round(maxHp - endHp));
    }
  }
  const consumables = { ...profile.consumables };
  if (kept) for (const [id, count] of Object.entries(run.loot.consumables)) consumables[id] = (consumables[id] ?? 0) + count;
  const heroes = profile.roster.heroes.map((h) => (kept && squad.includes(h.id) ? addXp(h, run.loot.xp) : h));
  const runsPlayed = profile.runsPlayed + 1;
  // The start room doesn't count: the party didn't explore it.
  const roomsExplored = profile.roomsExplored + Math.max(0, run.visited.length - 1);
  // A won run counts the location's boss as beaten; a kept run banks the ore it carried.
  const cleared = { ...profile.cleared };
  if (run.status === 'won') cleared[run.map.locationId] = (cleared[run.map.locationId] ?? 0) + 1;
  const materials = { ...profile.materials };
  if (kept) for (const [id, n] of Object.entries(run.loot.materials)) materials[id as MaterialId] = (materials[id as MaterialId] ?? 0) + n;
  // Tamsin is heard of once the provisions brought home in total reach the mark.
  story = markTamsinHeard(story, materials.provisions ?? 0);
  // The ravine starts calling once the provisions brought home reach the cries' mark (act-one-part-3 §2; the workshop is the other trigger).
  story = markRavineCalling(story, materials.provisions ?? 0);
  // The story recruits: the free one on the first woods run banked (won, left or wiped), then a wanderer every wandererRooms rooms.
  let recruits = story.recruits;
  if (run.map.locationId === 'huntingWoods' && !recruits.firstOffered) {
    recruits = { ...recruits, firstOffered: true, wandererAt: roomsExplored + storyRules.wandererRooms };
  }
  // A wanderer waits at the door when one is due, until the kitchen opens; an unhired one is replaced at the next interval.
  if (recruits.firstOffered && !story.flags.kitchenOpen && recruits.wandererAt !== null && roomsExplored >= recruits.wandererAt) {
    const rng = createRng(`${profile.seed}|wanderer|${roomsExplored}`);
    const classId = baseClasses[rng.int(0, baseClasses.length - 1)];
    recruits = { ...recruits, wanderer: recruit(`w${roomsExplored}`, classId, `${profile.seed}|wanderer|${roomsExplored}`), wandererAt: roomsExplored + storyRules.wandererRooms };
  }
  // The kitchen open: wanderers stop coming, and the one at the door goes home.
  if (story.flags.kitchenOpen) recruits = { ...recruits, wanderer: null, wandererAt: null };
  story = { ...story, recruits };
  // The regular tavern offer opens only once the kitchen is (the bridge no longer gates hiring).
  const offer = story.flags.kitchenOpen ? tavernOffer(profile.seed, runsPlayed) : [];
  let next: Profile = {
    ...profile,
    roster: { heroes, gear: kept ? [...profile.roster.gear, ...run.loot.gear] : profile.roster.gear },
    consumables,
    gold: profile.gold + (kept ? run.loot.gold : 0),
    cleared,
    materials,
    story,
    wounds,
    // Knocked-out heroes leave the squad.
    squad: profile.squad.filter((s) => !isKnockedOut({ ...profile, wounds }, s.heroId)),
    runsPlayed,
    roomsExplored,
    // The free recruit opens on the first woods run banked, won, left or wiped.
    freeRecruit: profile.freeRecruit ?? (recruits.firstOffered ? { offer: freeRecruitOffer(profile, squad), claimed: false } : null),
    tavern: { offer, hired: offer.map(() => false) },
    seed: `${profile.seed}+`,
  };
  next = settleBuildings(next);
  next = restockIfDue(next);
  return next;
}

/** The tavern's free recruit: base-class heroes whose class family the last squad lacked. */
export function freeRecruitOffer(profile: Profile, squad: string[]): Recruit[] {
  const had = new Set(profile.roster.heroes.filter((h) => squad.includes(h.id)).map((h) => heroClasses[h.classId].familyTag));
  const lacking = baseClasses.filter((c) => !had.has(heroClasses[c].familyTag));
  const n = profile.roster.heroes.length;
  return lacking.slice(0, 3).map((classId, i) => recruit(`h${n + i + 1}`, classId, `${profile.seed}|tavern`));
}

/** The tavern's new faces after the `runsPlayed`th run: different base classes, drawn from the guild's seed. */
export function tavernOffer(seed: string, runsPlayed: number): Recruit[] {
  const rng = createRng(`${seed}|tavern|${runsPlayed}`);
  const classes = [...baseClasses];
  return Array.from({ length: Math.min(tavernRules.offerSize, classes.length) }, (_, i) => {
    const classId = classes.splice(rng.int(0, classes.length - 1), 1)[0];
    return recruit(`r${runsPlayed}x${i}`, classId, `${seed}|tavern|${runsPlayed}`);
  });
}

/** What hiring a new face costs: dearer for each hero beyond the starting squad. */
export const recruitCost = (profile: Pick<Profile, 'roster'>) =>
  tavernRules.base + tavernRules.perExtraHero * Math.max(0, profile.roster.heroes.length - squadSize);

/** Hires one of the tavern's new faces for gold; refused when gold is short, the roster full, or they are already hired. */
export function hireRecruit(profile: Profile, index: number): Profile {
  const pick = profile.tavern.offer[index];
  const cost = recruitCost(profile);
  if (!pick || profile.tavern.hired[index] || rosterFull(profile) || profile.gold < cost) return profile;
  return {
    ...profile,
    gold: profile.gold - cost,
    roster: { heroes: [...profile.roster.heroes, pick.hero], gear: [...profile.roster.gear, ...pick.gear] },
    tavern: { ...profile.tavern, hired: profile.tavern.hired.map((h, i) => h || i === index) },
  };
}

/** How many heroes the guild can house: the inn's renovations make room. */
export const rosterCap = (profile: Pick<Profile, 'innTier'>) => rosterCapByInnTier[Math.min(profile.innTier, rosterCapByInnTier.length - 1)];

/** Whether the roster has no room left: a full guild can't hire, but keeps whoever it has, even over the cap. */
export const rosterFull = (profile: Profile) => profile.roster.heroes.length >= rosterCap(profile);

/** Hires the wanderer at the door for gold; refused when gold is short, the roster full, or there's no wanderer. */
export function hireWanderer(profile: Profile): Profile {
  const wanderer = profile.story.recruits.wanderer;
  const cost = recruitCost(profile);
  if (!wanderer || rosterFull(profile) || profile.gold < cost) return profile;
  return {
    ...profile,
    gold: profile.gold - cost,
    roster: { heroes: [...profile.roster.heroes, wanderer.hero], gear: [...profile.roster.gear, ...wanderer.gear] },
    story: { ...profile.story, recruits: { ...profile.story.recruits, wanderer: null } },
  };
}

/** Hires one of the free recruits; refused while the roster is full, and the offer waits for room. */
export function claimRecruit(profile: Profile, index: number): Profile {
  const offer = profile.freeRecruit;
  const pick = offer && !offer.claimed ? offer.offer[index] : undefined;
  if (!pick || rosterFull(profile)) return profile;
  return {
    ...profile,
    roster: { heroes: [...profile.roster.heroes, pick.hero], gear: [...profile.roster.gear, ...pick.gear] },
    freeRecruit: { ...offer!, claimed: true },
  };
}
