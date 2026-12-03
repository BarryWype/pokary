import { dungeonById } from '@/content/dungeons';
import { mobById } from '@/content/enemies';
import { mapRules, type EndlessRules, type LocationDef } from '@/content/locations';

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

/** The rooms' graph distances from a room, through every door. */
export function distancesFrom(doors: Door[], from: string): Map<string, number> {
  const dist = new Map<string, number>([[from, 0]]);
  const queue = [from];
  while (queue.length > 0) {
    const id = queue.shift()!;
    for (const next of neighbours(doors, id)) {
      if (!dist.has(next)) {
        dist.set(next, dist.get(id)! + 1);
        queue.push(next);
      }
    }
  }
  return dist;
}

/** An endless location's band for a room this deep: every `bandRooms` rooms from the run's way in. */
export const depthBand = (rules: EndlessRules, depth: number) => Math.floor(depth / rules.bandRooms);

/** An endless location's fight for a band: the band's own, or past the last band its fights with `beyond` once per band past it. */
export function bandFight(rules: EndlessRules, band: number, rng: Rng): string[] {
  const last = rules.bands.length - 1;
  const fights = rules.bands[Math.min(band, last)];
  const mobs = rng.weighted(fights, (e) => e.weight).mobs.flatMap((g) => Array<string>(g.count).fill(g.mobId));
  for (let extra = band - last; extra > 0; extra--) for (const g of rules.beyond) mobs.push(...Array<string>(g.count).fill(g.mobId));
  return mobs;
}

/**
 * A location's map from a seed: a template, its rooms' types, enemies, threats and seeds.
 * An endless location's map is one stretch: its rooms lie `depthBase` deeper than their
 * distance from the stretch's way in, and its X room is the way deeper.
 */
export function generateMap(location: LocationDef, seed: string, depthBase = 0): DungeonMap {
  const rng = createRng(`${seed}|map`);
  const template = location.templates[rng.int(0, location.templates.length - 1)];
  const mirrored = rng.chance(0.5);
  const { cells, doors, width, height } = parseTemplate(template, mirrored);
  const charOf = new Map(cells.map(({ cell, char }) => [roomId(cell), char]));
  const start = roomId(cells.find((c) => c.char === 'S')!.cell);
  const small = template.small === true;
  /** The template's fixed room types, keyed by cell and flipped with the mirror. */
  const fixedTypes = new Map<string, RoomType>();
  const fixedEnemies = new Map<string, string[]>();
  const fixedThreats = new Map<string, ActiveThreat[]>();
  const flipCell = (cell: string) => {
    const [x, y] = cell.split(',').map(Number);
    return roomId(mirrored ? [width - 1 - x, y] : [x, y]);
  };
  if (template.fixedTypes) for (const [cell, type] of Object.entries(template.fixedTypes)) if (type) fixedTypes.set(flipCell(cell), type);
  if (template.fixedEnemies) for (const [cell, enemies] of Object.entries(template.fixedEnemies)) if (enemies) fixedEnemies.set(flipCell(cell), enemies);
  if (template.fixedThreats) for (const [cell, threats] of Object.entries(template.fixedThreats)) if (threats) fixedThreats.set(flipCell(cell), threats);

  // Types: the fixed rooms first, then the outer and wing rooms drawn by weight.
  const types = new Map<string, RoomType>();
  /** The fixed fight rooms: the gatekeeper and the wing ends keep their own enemies and scale. */
  const special = new Map<string, 'gate' | 'wingEnd'>();
  for (const [id, char] of charOf) {
    if (char === 'S') types.set(id, 'start');
    else if (char === 'G') {
      types.set(id, 'fight');
      special.set(id, 'gate');
    } else if (char === 'D') types.set(id, 'nothing');
    else if (char === 'X') types.set(id, location.endless ? 'deeper' : 'boss');
    else if (WING_ENDS[char]) {
      types.set(id, 'fight');
      special.set(id, 'wingEnd');
    }
  }
  const weightOf = (weights: Record<string, number>) => rng.weighted(Object.keys(weights) as RoomType[], (t) => weights[t]!);
  /** The rooms behind locked side doors, small map or not: loot rooms with their own, better table. */
  const sideRoomIds = new Set<string>();
  for (const door of doors.filter((d) => d.lock === 'side')) for (const id of [door.a, door.b]) if (charOf.get(id) === 'o' && neighbours(doors, id).length === 1) sideRoomIds.add(id);
  for (const id of sideRoomIds) types.set(id, 'loot');
  if (small) {
    // A small map: no gate, antechamber or wings — each room keeps its fixed type, or is drawn from the location's own roomWeights (the woods, the ravine).
    for (const [id, char] of charOf) if (char !== 'S' && char !== 'X' && !types.has(id)) types.set(id, fixedTypes.get(id) ?? (location.roomWeights ? weightOf(location.roomWeights) : 'nothing'));
  } else {
    const outer = shuffled(rng, [...charOf].filter(([id, char]) => char === 'o' && !types.has(id)).map(([id]) => id));
    for (const id of outer) types.set(id, weightOf(mapRules.outerWeights));
    // A fight right by the way in.
    const byStart = neighbours(doors, start).filter((id) => charOf.get(id) === 'o');
    if (!byStart.some((id) => types.get(id) === 'fight')) {
      const swap = byStart.find((id) => !sideRoomIds.has(id)) ?? byStart[0];
      const fight = outer.find((id) => types.get(id) === 'fight');
      if (fight && fight !== swap) types.set(fight, types.get(swap)!);
      types.set(swap, 'fight');
    }
    for (const wing of ['a', 'b', 'c']) {
      const rooms = [...charOf].filter(([, char]) => char === wing).map(([id]) => id);
      for (const id of rooms) types.set(id, weightOf(mapRules.wingWeights));
    }
    for (const [id, type] of fixedTypes) if (types.get(id) !== 'start' && types.get(id) !== 'boss') types.set(id, type);
  }

  // Enemies: the pools' fights and bosses.
  const pools = location.pools.map((id) => dungeonById[id]);
  const fights = pools.flatMap((d) => d.encounters.flatMap((e) => (e.type === 'fight' ? [e] : [])));
  const bandOf = () => rng.weighted(fights, (e) => e.weight).mobs.flatMap((g) => Array<string>(g.count).fill(g.mobId));
  const bosses = shuffled(rng, pools.map((d) => d.boss.id));
  const boss = bosses[0];
  const rival = bosses[1] ?? bosses[0];
  const weakMobs = [...new Set(fights.flatMap((e) => e.mobs.map((g) => g.mobId)))];
  // An endless stretch: each room's depth from the run's way in, and the roaming elite's rooms.
  const endless = location.endless;
  const depthOf = endless ? distancesFrom(doors, start) : null;
  const elites = new Set<string>();
  const enemiesOf = (id: string, type: RoomType): { enemies: string[]; scale: number } => {
    if (endless && type === 'fight') {
      const band = depthBand(endless, depthBase + (depthOf!.get(id) ?? 0));
      if (band >= endless.elite.fromBand && rng.chance(endless.elite.chance)) {
        elites.add(id);
        return { enemies: [...endless.elite.enemies], scale: 1 };
      }
      return { enemies: bandFight(endless, band, rng), scale: 1 };
    }
    if (special.get(id) === 'gate') return { enemies: [rival], scale: mapRules.scales.gatekeeper };
    if (special.get(id) === 'wingEnd') return { enemies: [rival, weakMobs[rng.int(0, weakMobs.length - 1)]], scale: mapRules.scales.miniBoss };
    if (type === 'fight') return { enemies: bandOf(), scale: 1 };
    if (type === 'boss') {
      // A story map's camp keeps its own guard instead of the pools' boss; `also` rides along with its chance.
      if (location.endRoom) {
        const enemies = [...location.endRoom.enemies];
        if (location.endRoom.also && rng.chance(location.endRoom.also.chance)) enemies.push(location.endRoom.also.mob);
        return { enemies, scale: location.endRoom.scale ?? 1 };
      }
      return { enemies: [boss], scale: 1 };
    }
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
    const { enemies, scale } = enemiesOf(id, type);
    // The location's enemyScale multiplies every room's enemies, on top of the room's own scale.
    const roomScale = scale * (location.enemyScale ?? 1);
    const fighting = enemies.length > 0;
    const zone = ZONES[char];
    // Daylight maps have no threats; a rockfall room always carries Traps (loose ledges), like a trap room.
    const count =
      type === 'trap' || type === 'rockfall' ? 0 : type === 'boss' ? mapRules.threats.boss : zone === 'gate' ? mapRules.threats.gate
        : !fighting ? 0 : zone === 'outer' ? (rng.chance(mapRules.outerThreatChance) ? 1 : 0) : mapRules.threats.wing;
    const threats: ActiveThreat[] = type === 'trap' || type === 'rockfall' ? [{ id: 'traps', level: levelOf(mapRules.trapLevels) }] : threatsFor(count, enemies);
    rooms[id] = {
      id,
      x,
      y,
      zone,
      type,
      seed: `${seed}|room|${id}`,
      enemies,
      scale: roomScale,
      threats,
      ...(WING_ENDS[char] ? { keyFor: WING_ENDS[char] } : {}),
      ...(sideRoomIds.has(id) ? { sideRoom: true } : {}),
      ...(depthOf ? { depth: depthBase + (depthOf.get(id) ?? 0) } : {}),
      ...(elites.has(id) ? { elite: true } : {}),
      // A template's fixed enemies and threats (small story maps like the trail's fork) override what was drawn.
      ...(fixedEnemies.has(id) ? { enemies: [...fixedEnemies.get(id)!], scale: location.enemyScale ?? 1 } : {}),
      ...(fixedThreats.has(id) ? { threats: fixedThreats.get(id)!.map((t) => ({ ...t })) } : {}),
    };
  }
  return { locationId: location.id, templateId: template.id, mirrored, seed, width, height, rooms, doors, start };
}

/**
 * Tamsin's room (act-one-part-2 §6): on a woods run where he's been heard of
 * but not yet rescued, the room furthest from the way in that isn't the X
 * room becomes his — a fight room with the fixed wolves and him cornered in it.
 * Returns the map unchanged when there's no such room.
 */
export function placeAllyRoom(map: DungeonMap, enemies: string[], ally: { id: string; hp: number }): DungeonMap {
  const dist = new Map<string, number>([[map.start, 0]]);
  const queue = [map.start];
  while (queue.length > 0) {
    const id = queue.shift()!;
    for (const next of neighbours(map.doors, id)) {
      if (!dist.has(next)) {
        dist.set(next, dist.get(id)! + 1);
        queue.push(next);
      }
    }
  }
  let pick: string | null = null;
  for (const [id, room] of Object.entries(map.rooms)) {
    if (id === map.start || room.type === 'boss' || room.type === 'deeper') continue;
    if ((dist.get(id) ?? -1) > (pick === null ? -1 : (dist.get(pick) ?? -1))) pick = id;
  }
  if (!pick) return map;
  const room = map.rooms[pick];
  return {
    ...map,
    rooms: {
      ...map.rooms,
      [pick]: { ...room, type: 'fight', enemies: [...enemies], scale: 1, threats: [{ id: 'beasts', level: 1 }], ally },
    },
  };
}

/**
 * Marrow's room (act-one-part-3 §4): on a ravine run where he's been heard of
 * but not rescued, one room picked from the seeded RNG — never the way in, the
 * X room or the locked side room, so he's always reachable without Cunning or
 * a pick — becomes his: no fight, no threats, just the cart he's pinned under.
 */
export function placeMarrowRoom(map: DungeonMap, rng: Rng): DungeonMap {
  const eligible = Object.values(map.rooms).filter((room) => room.id !== map.start && room.type !== 'boss' && !room.sideRoom);
  if (eligible.length === 0) return map;
  const pick = eligible[rng.int(0, eligible.length - 1)].id;
  const room = map.rooms[pick];
  return {
    ...map,
    rooms: {
      ...map.rooms,
      [pick]: { ...room, type: 'nothing', enemies: [], scale: 1, threats: [], marrow: true },
    },
  };
}

/**
 * Old one-eye, met once for sure (flow fixes §9): from the second woods run,
 * until he has been beaten, the first fight room at depth 6 or more (band 2)
 * becomes his — the roaming elite's enemies and mark. After that he roams as
 * before (band 3 and up, by chance).
 */
export function placeOneEye(map: DungeonMap, rules: EndlessRules): DungeonMap {
  const candidates = Object.values(map.rooms).filter((room) => room.type === 'fight' && !room.ally && depthBand(rules, room.depth ?? 0) >= 2);
  if (candidates.length === 0) return map;
  candidates.sort((a, b) => (a.depth ?? 0) - (b.depth ?? 0) || a.id.localeCompare(b.id));
  const pick = candidates[0];
  return {
    ...map,
    rooms: { ...map.rooms, [pick.id]: { ...pick, enemies: [...rules.elite.enemies], scale: 1, elite: true } },
  };
}

/**
 * The first woods run's gift (doc/design/endless-woods.md): the fight or loot
 * room nearest the way in holds a sure piece of the location's firstRunGift
 * family, so a squad can reach that family's first level on its first run.
 */
export function placeGiftRoom(map: DungeonMap): DungeonMap {
  const dist = distancesFrom(map.doors, map.start);
  const pick = Object.values(map.rooms)
    .filter((room) => (room.type === 'fight' || room.type === 'loot') && !room.ally && !room.elite)
    .sort((a, b) => (dist.get(a.id) ?? 99) - (dist.get(b.id) ?? 99) || a.id.localeCompare(b.id))[0];
  if (!pick) return map;
  return { ...map, rooms: { ...map.rooms, [pick.id]: { ...pick, gift: true } } };
}
