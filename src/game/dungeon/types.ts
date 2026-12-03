import type { MaterialId } from '@/content/materials';

import type { ActiveThreat, GearInstance } from '../types';
import type { InputLog } from '../fight/fight';
import type { Row, RunCarry } from '../expeditions/simulate';

/** A cell of a map: column, then row (row 0 at the top). */
export type Cell = [x: number, y: number];

export type DoorLock = 'side' | 'boss' | 'rubble';

/** A hand-drawn map (see content/templates/). */
export type MapTemplate = {
  id: string;
  rows: string[];
  doors: { a: Cell; b: Cell; lock?: DoorLock }[];
  /** Small story maps: no gate, antechamber, wings or boss door — just S, rooms and X. */
  small?: true;
  /** Rooms whose type is fixed instead of drawn, keyed by the template's own "x,y" cells. */
  fixedTypes?: Partial<Record<string, RoomType>>;
  /** Rooms whose enemies are fixed instead of drawn, keyed by the template's own "x,y" cells (a fixed fight room). */
  fixedEnemies?: Partial<Record<string, string[]>>;
  /** Rooms whose threats are fixed instead of drawn, keyed by the template's own "x,y" cells (a fixed threat, e.g. the trail's Beasts fork). */
  fixedThreats?: Partial<Record<string, ActiveThreat[]>>;
};

export type Zone = 'start' | 'outer' | 'gate' | 'wingA' | 'wingB' | 'wingC' | 'antechamber' | 'boss';
export type Wing = 'A' | 'B' | 'C';

/** `deeper`: an endless location's way on to its next stretch, where the X room would be. */
export type RoomType = 'start' | 'fight' | 'loot' | 'trap' | 'nothing' | 'boss' | 'felledTree' | 'rockfall' | 'deeper';

export type Room = {
  /** "x,y". */
  id: string;
  x: number;
  y: number;
  zone: Zone;
  type: RoomType;
  /** The room's own seed: its fight, its loot, its odds. */
  seed: string;
  /** Mob or boss ids, the leader first. */
  enemies: string[];
  /** Enemy HP and damage multiplier on top of the fight rules (the gatekeeper, the wing ends). */
  scale: number;
  threats: ActiveThreat[];
  /** A wing's end: its fight drops this key for the boss door. */
  keyFor?: Wing;
  /** A story ally cornered in this room (Tamsin up a tree in the woods): he stays out of the fight; winning it rescues him. `hp` is only for the protect-fight engine (fight/ally.ts), unused in play. */
  ally?: { id: string; hp: number };
  /** The room behind a locked side door: a loot room with its own, better table. */
  sideRoom?: true;
  /** Marrow pinned under his cart (act-one-part-3 §4): no fight, just the torch to free him. */
  marrow?: true;
  /** An endless location's room: its distance from the run's way in, counted through every stretch. */
  depth?: number;
  /** An endless location's roaming elite (old one-eye): more meat and a sure gear piece. */
  elite?: true;
  /** The first woods run's gift room: a sure gear piece of the location's firstRunGift family. */
  gift?: true;
};

/** A door between two rooms; a locked one opens with Cunning or a lockpick (side) or with the keys (boss). */
export type Door = { a: string; b: string; lock?: DoorLock };

export type DungeonMap = {
  locationId: string;
  templateId: string;
  mirrored: boolean;
  seed: string;
  width: number;
  height: number;
  rooms: Record<string, Room>;
  doors: Door[];
  start: string;
};

/** A hero on the run: what carries from room to room. */
export type RunHero = {
  heroId: string;
  hp: number;
  out: boolean;
  row: Row;
  consumableCharges: number;
  potionLeft: boolean;
};

export type RunLoot = { gold: number; xp: number; gear: GearInstance[]; consumables: Record<string, number>; materials: Partial<Record<MaterialId, number>> };

/** A choice the run waits on: a room's fight, or the finds of a loot room or a won fight to look over. */
export type Pending =
  | { kind: 'fight'; roomId: string; from: string; inputs: InputLog; tick: number }
  /** `stolen`: what a Steal robbed in the fight, shown apart from the drops (already in the loot like them). */
  | { kind: 'loot'; roomId: string; finds: Reward[]; stolen?: Reward[] };

export type Reward = { kind: 'gear'; piece: GearInstance } | { kind: 'gold'; amount: number } | { kind: 'xp'; amount: number } | { kind: 'consumable'; itemId: string } | { kind: 'material'; id: MaterialId; amount: number };

export type RunState = {
  version: 1;
  seed: string;
  map: DungeonMap;
  visited: string[];
  /** The room the party stands in. */
  at: string;
  torches: number;
  /** How much the Darkness threat has risen since the torches ran out. */
  darkness: number;
  keys: Wing[];
  /** Side doors opened, by `doorId`. */
  opened: string[];
  heroes: RunHero[];
  carry: RunCarry | null;
  loot: RunLoot;
  pending: Pending | null;
  status: 'exploring' | 'won' | 'left' | 'wiped';
  /** The cries are sounding on this woods run (act-one-part-3 §2): the line and the edge marker are up. */
  cries?: boolean;
  /** The room whose cave-in trap last sprung, for the map's effect. Transient: never written to the save. */
  lastCaveIn?: string;
  /** A story ally rescued in this run's fight (e.g. 'tamsin'), set when the fight is won; the store reads it at finishFight. */
  rescued?: string;
  /** An endless location: the stretch the party is in (1 for the first) and its way in's depth. */
  stretch?: number;
  depthBase?: number;
  /** An endless location: the campfire was lit at this stretch's way deeper. */
  campfire?: boolean;
  /** The first woods run (no woods run banked yet): one stretch only, its far room is a way out (flow fixes §6). */
  firstWoods?: boolean;
  /** Old one-eye is due on this woods run (from the second, until beaten once): each new stretch's first band 2 fight room is his. */
  oneEyeDue?: boolean;
};
