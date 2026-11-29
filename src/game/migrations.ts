import type { Row } from './expeditions/simulate';
import type { RunState } from './dungeon/types';
import type { Profile } from './profile';
import type { Recruit } from './roster/recruit';

/** The saved state's shape version; bump it, with a migration step here, when the saved state changes. */
export const SAVE_VERSION = 2;

export type Save = { offer: Recruit[] | null; profile: Profile | null; run: RunState | null };

/** The saved state as version 1 wrote it: squad slots carried `auto`, and the profile had no lockpicks or tutorial flag. */
type SaveV1 = {
  offer: Recruit[] | null;
  profile: (Omit<Profile, 'lockpicks' | 'seenTutorial' | 'squad'> & {
    lockpicks?: number;
    seenTutorial?: boolean;
    squad: { heroId: string; row: Row; auto?: boolean }[];
  }) | null;
  run: unknown;
};

/**
 * v1 → v2: the dungeon's rooms and the squad's slots changed shape (blind
 * rooms, no auto), so an in-progress run can't be converted and is dropped.
 * The guild keeps everything it had, gains `lockpicks` and `seenTutorial`, and
 * its squad slots lose `auto`.
 */
export function migrateV1toV2(save: SaveV1): Save {
  const { offer, profile } = save;
  if (!profile) return { offer, profile: null, run: null };
  const { squad, ...rest } = profile;
  return {
    offer,
    profile: {
      ...rest,
      lockpicks: profile.lockpicks ?? 0,
      seenTutorial: profile.seenTutorial ?? false,
      squad: squad.map(({ heroId, row }) => ({ heroId, row })),
    },
    run: null,
  };
}

/** The migration steps, in order: step i lifts version i + 1 to i + 2. */
const steps = [migrateV1toV2];

/** Applies the steps from the save's version up to the current one. */
export function migrateSave(persisted: unknown, version: number): Save {
  let save = persisted as Save;
  for (let v = version; v < SAVE_VERSION; v++) save = steps[v - 1](save as SaveV1);
  return save;
}
