import type { ActiveThreat, GearInstance } from '../types';
import type { InputLog } from '../fight/fight';
import type { Row, RunCarry } from '../expeditions/simulate';
import type { FamilyId } from '@/content/families';

/** A cell of a map: column, then row (row 0 at the top). */
export type Cell = [x: number, y: number];

export type DoorLock = 'side' | 'boss';

/** A hand-drawn map (see content/templates/). */
export type MapTemplate = { id: string; rows: string[]; doors: { a: Cell; b: Cell; lock?: DoorLock }[] };

export type Zone = 'start' | 'outer' | 'gate' | 'wingA' | 'wingB' | 'wingC' | 'antechamber' | 'boss';
export type Wing = 'A' | 'B' | 'C';

export type RoomType =
  | 'start'
  | 'fight'
  | 'elite'
  | 'miniBoss'
  | 'gatekeeper'
  | 'trap'
  | 'event'
  | 'camp'
  | 'shrine'
  | 'cache'
  | 'pedlar'
  | 'boss';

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
  /** Enemy HP and damage multiplier on top of the fight rules (elites, mini-bosses). */
  scale: number;
  threats: ActiveThreat[];
  /** A wing's end: its mini-boss drops this key. */
  keyFor?: Wing;
  /** A mob of the same pool the "likely" preview shows beside the real ones, until Watch 1. */
  decoy?: string;
  eventId?: string;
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
  auto: boolean;
  consumableCharges: number;
  potionLeft: boolean;
};

/** A shrine's boon for the rest of the run: one more tag of a family. */
export type Boon = { kind: 'tag'; family: FamilyId };

export type RunLoot = { gold: number; xp: number; gear: GearInstance[]; consumables: Record<string, number> };

/** A choice the run waits on: an elite's or mini-boss's rewards, a shrine's boons, an event. */
export type Pending =
  | { kind: 'fight'; roomId: string; from: string; inputs: InputLog; round: number }
  | { kind: 'reward'; roomId: string; options: Reward[] }
  | { kind: 'boon'; roomId: string; options: Boon[] }
  | { kind: 'event'; roomId: string; eventId: string }
  | { kind: 'pedlar'; roomId: string };

export type Reward = { kind: 'gear'; piece: GearInstance } | { kind: 'gold'; amount: number } | { kind: 'consumable'; itemId: string };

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
  lockpicks: number;
  heroes: RunHero[];
  carry: RunCarry | null;
  boons: Boon[];
  loot: RunLoot;
  pending: Pending | null;
  status: 'exploring' | 'won' | 'left' | 'wiped';
};
