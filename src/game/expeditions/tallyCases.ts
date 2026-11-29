import { dungeons } from '@/content/dungeons';

import type { Briefing, DungeonDef, ThreatId } from '../types';
import golden from './__fixtures__/pq-runs.json';
import type { PartyMember, RunOptions } from './simulate';

const { parties } = golden as unknown as { parties: PartyMember[][] };
const THREATS: ThreatId[] = ['beasts', 'darkness', 'traps', 'poison', 'holy', 'armoured'];

/** A varied run for the tally checks: one of the recorded parties, a dungeon, up to two threats and a seed, all from `i`. */
export function tallyCase(i: number): { party: PartyMember[]; dungeon: DungeonDef; options: RunOptions; seed: string } {
  const threats: Briefing['threats'] = THREATS.filter((_, k) => (i >> k) % 3 === 0)
    .slice(0, 2)
    .map((id, k) => ({ id, level: ((i + k) % 3) + 1 }) as Briefing['threats'][number]);
  return {
    party: parties[i % parties.length],
    dungeon: dungeons[i % dungeons.length],
    options: { briefing: { threats, restriction: null, opportunity: null } },
    seed: `tally:${i}`,
  };
}
