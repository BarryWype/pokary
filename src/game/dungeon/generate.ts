import { dungeonById } from '@/content/dungeons';
import { mobById } from '@/content/enemies';
import { mapRules, type LocationDef } from '@/content/locations';
import { roomEvents } from '@/content/roomEvents';

import { createRng, type Rng } from '../generation/rng';
import type { ActiveThreat, ThreatId, ThreatLevel } from '../types';
import type { Cell, Door, DungeonMap, MapTemplate, Room, RoomType, Wing, Zone } from './types';

const ZONES: Record<string, Zone> = { S: 'start', o: 'outer', G: 'gate', D: 'antechamber', X: 'boss', a: 'wingA', A: 'wingA', b: 'wingB', B: 'wingB', c: 'wingC', C: 'wingC' };
const WING_ENDS: Record<string, Wing> = { A: 'A', B: 'B', C: 'C' };
/** Cells whose zones connect on their own: the way in belongs to the outer rooms. */
const joinsWith = (zone: Zone) => (zone === 'start' ? 'outer' : zone);

export const roomId = ([x, y]: Cell) => `${x},${y}`;
export const doorId = (door: Pick<Door, 'a' | 'b'>) => [door.a, door.b].sort().join('|');

type Parsed = { cells: { cell: Cell; char: string }[]; doors: Door[]; width: number; height: number };

/** A template's rooms and doors, mirrored left to right when asked. */
export function parseTemplate(template: MapTemplate, mirrored = false): Parsed {
  const width = template.rows[0].length;
  const height = template.rows.length;
  const flip = ([x, y]: Cell): Cell => (mirrored ? [width - 1 - x, y] : [x, y]);
  const cells = template.rows.flatMap((row, y) =>
    [...row].flatMap((char, x) => (char === '.' ? [] : [{ cell: flip([x, y]), char }])),
  );
  const zoneAt = new Map(cells.map(({ cell, char }) => [roomId(cell), ZONES[char]]));
  const explicit = template.doors.map((d) => ({ a: roomId(flip(d.a)), b: roomId(flip(d.b)), ...(d.lock ? { lock: d.lock } : {}) }));
  const overridden = new Set(explicit.map(doorId));
  const doors: Door[] = [];
  for (const { cell: [x, y] } of cells) {
    for (const next of [[x + 1, y], [x, y + 1]] as Cell[]) {
      const a = roomId([x, y]);
      const b = roomId(next);
      const za = zoneAt.get(a);
      const zb = zoneAt.get(b);
      if (!za || !zb || joinsWith(za) !== joinsWith(zb) || overridden.has(doorId({ a, b }))) continue;
      doors.push({ a, b });
    }
  }
  return { cells, doors: [...doors, ...explicit], width, height };
}

/** The rooms a room opens onto, through any door. */
export const neighbours = (doors: Door[], id: string) => doors.flatMap((d) => (d.a === id ? [d.b] : d.b === id ? [d.a] : []));

const shuffled = <T>(rng: Rng, items: T[]) => {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};

/** Distances from `from` over the doors, within `allowed`. */
function distances(doors: Door[], from: string, allowed: (id: string) => boolean) {
  const seen = new Map([[from, 0]]);
  const queue = [from];
  while (queue.length > 0) {
    const id = queue.shift()!;
    for (const next of neighbours(doors, id)) {
      if (seen.has(next) || !allowed(next)) continue;
      seen.set(next, seen.get(id)! + 1);
      queue.push(next);
    }
  }
  return seen;
}

/** A location's map from a seed: a template, its rooms' types, enemies, threats and seeds. */
export function generateMap(location: LocationDef, seed: string): DungeonMap {
  const rng = createRng(`${seed}|map`);
  const template = location.templates[rng.int(0, location.templates.length - 1)];
  const mirrored = rng.chance(0.5);
  const { cells, doors, width, height } = parseTemplate(template, mirrored);
  const charOf = new Map(cells.map(({ cell, char }) => [roomId(cell), char]));
  const start = roomId(cells.find((c) => c.char === 'S')!.cell);

  // Types: the fixed rooms first, then the outer and wing rooms.
  const types = new Map<string, RoomType>();
  for (const [id, char] of charOf) {
    if (char === 'S') types.set(id, 'start');
    else if (char === 'G') types.set(id, 'gatekeeper');
    else if (char === 'D') types.set(id, 'camp');
    else if (char === 'X') types.set(id, 'boss');
    else if (WING_ENDS[char]) types.set(id, 'miniBoss');
  }
  const sideRooms = new Set(doors.filter((d) => d.lock === 'side').flatMap((d) => [d.a, d.b]).filter((id) => charOf.get(id) === 'o' && neighbours(doors, id).length === 1));
  for (const id of sideRooms) types.set(id, 'cache');
  const outer = shuffled(rng, [...charOf].filter(([id, char]) => char === 'o' && !types.has(id)).map(([id]) => id));
  outer.forEach((id, i) => types.set(id, mapRules.outerRooms[i] ?? 'fight'));
  // A fight right by the way in.
  const byStart = neighbours(doors, start).filter((id) => charOf.get(id) === 'o');
  if (!byStart.some((id) => types.get(id) === 'fight')) {
    const fight = outer.find((id) => types.get(id) === 'fight');
    if (fight) {
      const swap = byStart[0];
      types.set(fight, types.get(swap)!);
      types.set(swap, 'fight');
    }
  }
  for (const wing of ['a', 'b', 'c']) {
    const rooms = [...charOf].filter(([, char]) => char === wing).map(([id]) => id);
    const end = [...charOf].find(([, char]) => char === wing.toUpperCase())![0];
    // Nearest the entrance first: the wing's end is the farthest.
    const fromEnd = distances(doors, end, (id) => charOf.get(id)?.toLowerCase() === wing);
    rooms.sort((x, y) => fromEnd.get(y)! - fromEnd.get(x)!);
    rooms.forEach((id, i) => types.set(id, i === 0 ? (rng.chance(0.5) ? 'shrine' : 'cache') : mapRules.wingExtras[rng.int(0, mapRules.wingExtras.length - 1)]));
  }

  // Enemies: the pools' fights and bosses.
  const pools = location.pools.map((id) => dungeonById[id]);
  const fights = pools.flatMap((d) => d.encounters.flatMap((e) => (e.type === 'fight' ? [e] : [])));
  const bandOf = () => rng.weighted(fights, (e) => e.weight).mobs.flatMap((g) => Array<string>(g.count).fill(g.mobId));
  const bosses = shuffled(rng, pools.map((d) => d.boss.id));
  const boss = bosses[0];
  const rival = bosses[1] ?? bosses[0];
  const weakMobs = [...new Set(fights.flatMap((e) => e.mobs.map((g) => g.mobId)))];
  const enemiesOf = (type: RoomType): { enemies: string[]; scale: number } => {
    if (type === 'fight') return { enemies: bandOf(), scale: 1 };
    if (type === 'elite') return { enemies: bandOf(), scale: mapRules.scales.elite };
    if (type === 'gatekeeper') return { enemies: [rival], scale: mapRules.scales.gatekeeper };
    if (type === 'miniBoss') return { enemies: [rival, weakMobs[rng.int(0, weakMobs.length - 1)]], scale: mapRules.scales.miniBoss };
    if (type === 'boss') return { enemies: [boss], scale: 1 };
    return { enemies: [], scale: 1 };
  };

  // Threats: Beasts only where a beast stands.
  const levelOf = (weights: Record<number, number>) => Number(rng.weighted(Object.keys(weights), (k) => weights[Number(k)])) as ThreatLevel;
  const threatsFor = (count: number, enemies: string[]): ActiveThreat[] => {
    const beasts = enemies.some((id) => (mobById[id] ?? pools.find((d) => d.boss.id === id)?.boss)?.tags.includes('beast'));
    const ids = (Object.keys(location.threatWeights) as ThreatId[]).filter((id) => id !== 'beasts' || beasts);
    const picked: ActiveThreat[] = [];
    while (picked.length < count && picked.length < ids.length) {
      const open = ids.filter((id) => !picked.some((t) => t.id === id));
      picked.push({ id: rng.weighted(open, (id) => location.threatWeights[id]!), level: levelOf(mapRules.threatLevels) });
    }
    return picked;
  };

  const rooms: Record<string, Room> = {};
  for (const { cell: [x, y], char } of cells) {
    const id = roomId([x, y]);
    const type = types.get(id)!;
    const { enemies, scale } = enemiesOf(type);
    const fighting = enemies.length > 0;
    const zone = ZONES[char];
    const count =
      type === 'trap' ? 0 : type === 'boss' ? mapRules.threats.boss : type === 'gatekeeper' ? mapRules.threats.gate
        : !fighting ? 0 : zone === 'outer' ? (rng.chance(mapRules.outerThreatChance) ? 1 : 0) : mapRules.threats.wing;
    const threats: ActiveThreat[] = type === 'trap' ? [{ id: 'traps', level: levelOf(mapRules.trapLevels) }] : threatsFor(count, enemies);
    const decoys = weakMobs.filter((m) => !enemies.includes(m));
    rooms[id] = {
      id,
      x,
      y,
      zone,
      type,
      seed: `${seed}|room|${id}`,
      enemies,
      scale,
      threats,
      ...(WING_ENDS[char] ? { keyFor: WING_ENDS[char] } : {}),
      ...(fighting && decoys.length > 0 ? { decoy: decoys[rng.int(0, decoys.length - 1)] } : {}),
      ...(type === 'event' ? { eventId: roomEvents[rng.int(0, roomEvents.length - 1)].id } : {}),
    };
  }
  return { locationId: location.id, templateId: template.id, mirrored, seed, width, height, rooms, doors, start };
}
