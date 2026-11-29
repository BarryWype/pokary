import { dungeonById } from '@/content/dungeons';

import type { Briefing } from '../types';
import golden from './__fixtures__/pq-runs.json';
import { simulateRun, type PartyMember } from './simulate';

// Runs recorded with Pocket Quartermaster's own simulateRun (tier 1 reference
// teams over Rat Cellar and Goblin Warren, with and without threats): the
// port must play every one of them the same, down to the tally.
type GoldenRun = { party: number; seed: string; dungeonId: string; briefing: Briefing; result: unknown };
const { parties, runs } = golden as unknown as { parties: PartyMember[][]; runs: GoldenRun[] };

describe('the port of PQ’s simulator', () => {
  it.each(runs.map((run) => [run.seed, run] as const))('plays %s as PQ did', (_seed, run) => {
    const result = simulateRun(parties[run.party], dungeonById[run.dungeonId], run.seed, { briefing: run.briefing, tally: true });
    expect(JSON.parse(JSON.stringify(result))).toEqual(run.result);
  });
});
