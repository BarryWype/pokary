import type { MaterialId } from '@/content/materials';

import type { Row, RunCarry } from './expeditions/simulate';
import type { RunState } from './dungeon/types';
import type { Profile } from './profile';
import type { Recruit } from './roster/recruit';
import type { GearInstance, HeroState, InnTier } from './types';

/** The saved state's shape version; bump it, with a migration step here, when the saved state changes. */
export const SAVE_VERSION = 14;

export type Save = { offer: Recruit[] | null; profile: Profile | null; run: RunState | null; pendingSeen: string[] };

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

/** The saved state as version 2 wrote it: a pending fight stored its inputs by `round`. */
type SaveV2 = Omit<Save, 'run' | 'pendingSeen'> & {
  run: (Omit<NonNullable<Save['run']>, 'pending'> & {
    pending:
      | { kind: 'loot'; roomId: string; finds: unknown[] }
      | { kind: 'fight'; roomId: string; from: string; inputs: unknown; round: number }
      | null;
  }) | null;
};

/**
 * v2 → v3: room fights run on per-character clocks, so a pending fight stores
 * `tick` instead of `round`. A fight in progress restarts from tick 0 with the
 * same seed and no inputs (allowed before the first public build).
 */
export function migrateV2toV3(save: SaveV2): Save {
  const { run } = save;
  if (!run || run.pending?.kind !== 'fight') return { ...save, pendingSeen: [] } as Save;
  const { round: _round, ...pending } = run.pending;
  return { ...save, run: { ...run, pending: { ...pending, inputs: [], tick: 0 } }, pendingSeen: [] } as Save;
}

/**
 * v1 → v2: the dungeon's rooms and the squad's slots changed shape (blind
 * rooms, no auto), so an in-progress run can't be converted and is dropped.
 * The guild keeps everything it had, gains `lockpicks` and `seenTutorial`, and
 * its squad slots lose `auto`.
 */
export function migrateV1toV2(save: SaveV1): Save {
  const { offer, profile } = save;
  if (!profile) return { offer, profile: null, run: null, pendingSeen: [] };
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
    pendingSeen: [],
  };
}

/** The saved state as version 3 wrote it: the profile had no `innTier`. */
type SaveV3 = Omit<Save, 'profile' | 'pendingSeen'> & { profile: (Omit<Profile, 'innTier' | 'tavern'> & { innTier?: InnTier; tavern?: Profile['tavern'] }) | null };

/**
 * v3 → v4: the guild hall's inn gained renovation stages, so the profile
 * carries `innTier`; existing guilds start at the run-down stage 0. The tavern
 * gained new faces after every run, so it carries `tavern`; existing guilds
 * start with nobody looking for work until their next run.
 */
export function migrateV3toV4(save: SaveV3): Save {
  if (!save.profile) return { ...save, pendingSeen: [] } as Save;
  return { ...save, profile: { ...save.profile, innTier: save.profile.innTier ?? 0, tavern: save.profile.tavern ?? { offer: [], hired: [] } }, pendingSeen: [] };
}

/** The saved state as version 4 wrote it: the profile had `innTier` but no `tavern` (v4 builds predate the tavern's new faces). */
type SaveV4 = Omit<Save, 'profile' | 'pendingSeen'> & { profile: (Omit<Profile, 'tavern'> & { tavern?: Profile['tavern'] }) | null };

/**
 * v4 → v5: the tavern's new faces are saved on the profile, so it carries
 * `tavern`. Version 4 saves from before that change start with nobody
 * looking for work until their next run.
 */
export function migrateV4toV5(save: SaveV4): Save {
  if (!save.profile) return { ...save, pendingSeen: [] } as Save;
  return { ...save, profile: { ...save.profile, tavern: save.profile.tavern ?? { offer: [], hired: [] } }, pendingSeen: [] };
}

/**
 * v5 → v6: the workshop and the shop rework changed the profile's shape
 * (buildings, shop stock, roomsExplored). Before the first public build, older
 * saves reset to a fresh save, which lands on the new-game screen.
 */
export function migrateV5toV6(_save: unknown): Save {
  return { offer: null, profile: null, run: null, pendingSeen: [] };
}

/** The saved state as version 6 wrote it: the profile had no cleared, materials or seenUnlocks. */
type SaveV6 = Omit<Save, 'profile' | 'pendingSeen'> & {
  profile: (Omit<Profile, 'cleared' | 'materials' | 'seenUnlocks'> & {
    cleared?: Record<string, number>;
    materials?: Partial<Record<MaterialId, number>>;
    seenUnlocks?: string[];
  }) | null;
};

/**
 * v6 → v7: the profile records bosses beaten per location (`cleared`), banked
 * materials (`materials`, iron ore from the Collapsed Mine) and the
 * location-unlock glints already shown (`seenUnlocks`). Existing guilds start
 * empty on all three; nothing they earned is lost.
 */
export function migrateV6toV7(save: SaveV6): Save {
  if (!save.profile) return { ...save, pendingSeen: [] } as Save;
  return {
    ...save,
    pendingSeen: [],
    profile: {
      ...save.profile,
      cleared: save.profile.cleared ?? {},
      materials: { ore: 0, meat: 0, provisions: 0, timber: 0, stone: 0, ...save.profile.materials },
      seenUnlocks: save.profile.seenUnlocks ?? [],
    },
  };
}

/**
 * v7 → v8: Act I part 1 changed the profile's shape (story state and wounds
 * replace the injury rule). Before the first public build, older saves reset
 * to a fresh save, which lands on the new-game screen.
 */
export function migrateV7toV8(_save: unknown): Save {
  return { offer: null, profile: null, run: null, pendingSeen: [] };
}

/**
 * v8 → v9: Act I part 2 changed the saved state (materials beyond ore, the
 * story quests and recruits, the woods). Before the first public build, older
 * saves reset to a fresh save, which lands on the new-game screen.
 */
export function migrateV8toV9(_save: unknown): Save {
  return { offer: null, profile: null, run: null, pendingSeen: [] };
}

/** The saved state as version 9 wrote it: no `pendingSeen` (the voiced intro's seen cards from before the guild exists). */
type SaveV9 = Omit<Save, 'pendingSeen'> & { pendingSeen?: string[] };

/**
 * v9 → v10: the voiced intro narration (doc/design/intro-narration-prompt.md)
 * records cards shown before the guild exists in `pendingSeen`, merged into
 * the story's seenCards when the squad is picked. Older saves start empty.
 */
export function migrateV9toV10(save: SaveV9): Save {
  return { ...save, pendingSeen: save.pendingSeen ?? [] };
}

/**
 * v10 → v11: Act I part 3 changed the saved state (the ravine's story flags
 * and quests, banked stone, the run's new room types and Marrow). Before the
 * first public build, older saves reset to a fresh save, which lands on the
 * new-game screen.
 */
export function migrateV10toV11(_save: unknown): Save {
  return { offer: null, profile: null, run: null, pendingSeen: [] };
}

/** The saved state as version 11 wrote it: heroes could roll Resurrection, and a run's carry held `bonusUses`. */
type SaveV11 = Omit<Save, 'offer' | 'profile' | 'run'> & {
  offer: (Omit<Recruit, 'hero'> & { hero: Omit<HeroState, 'special'> & { special?: string } })[] | null;
  profile: (Omit<Profile, 'roster'> & { roster: { heroes: (Omit<HeroState, 'special'> & { special?: string })[]; gear: GearInstance[] } }) | null;
  run: (Omit<NonNullable<Save['run']>, 'carry'> & { carry: (Omit<RunCarry, 'bonusUses'> & { bonusUses?: Record<string, number> }) | null }) | null;
};

/**
 * v11 → v12: hero specials moved to cooldowns (doc/design/skill-cooldowns-prompt.md),
 * so Resurrection is gone and every Cleric with it becomes Sanctuary; the run carry's
 * `bonusUses` (extra uses) is dropped, cooldown cuts don't carry. Nothing earned is lost.
 */
export function migrateV11toV12(save: SaveV11): Save {
  const resurrect = <H extends { special?: string }>(hero: H): H => (hero.special === 'resurrection' ? { ...hero, special: 'sanctuary' } : hero);
  const offer = (save.offer?.map((r) => ({ ...r, hero: resurrect(r.hero) })) ?? null) as Save['offer'];
  const profile = (
    save.profile ? { ...save.profile, roster: { ...save.profile.roster, heroes: save.profile.roster.heroes.map(resurrect) } } : null
  ) as Save['profile'];
  const run = (
    save.run
      ? {
          ...save.run,
          carry: save.run.carry ? (({ bonusUses: _bonusUses, ...carry }) => carry)(save.run.carry) : null,
        }
      : null
  ) as Save['run'];
  return { offer, profile, run, pendingSeen: save.pendingSeen ?? [] };
}

/**
 * v12 → v13: the Hunting Woods became endless (doc/design/endless-woods.md):
 * no boss, a way deeper where old one-eye's den was. A woods run in progress
 * keeps everything it carries: its den becomes the way deeper (a fight waiting
 * there is called off, the party stays where it stood), and it is in its first
 * stretch. Every other save is unchanged.
 */
export function migrateV12toV13(save: Save): Save {
  const run = save.run;
  if (!run || run.map?.locationId !== 'huntingWoods') return save;
  const rooms = Object.fromEntries(
    Object.entries(run.map.rooms).map(([id, room]) => [id, room.type === 'boss' ? { ...room, type: 'deeper' as const, enemies: [], threats: [] } : room]),
  );
  const pending = run.pending?.kind === 'fight' && run.map.rooms[run.pending.roomId]?.type === 'boss' ? null : run.pending;
  return { ...save, run: { ...run, map: { ...run.map, rooms }, pending, stretch: run.stretch ?? 1, depthBase: run.depthBase ?? 0 } };
}

/** The saved state as version 13 wrote it: provisions were the woods' only food, the story still had wanderers, and no actTwo / woodsFirstDone / oneEyeBeaten flags or torchBundle. */
type SaveV13 = Omit<Save, 'profile' | 'run'> & {
  profile: (Omit<Profile, 'materials' | 'story' | 'torchBundle'> & {
    materials?: Partial<Record<MaterialId, number>> & { provisions?: number };
    story?: Omit<Profile['story'], 'flags' | 'recruits'> & {
      flags?: Partial<Profile['story']['flags']>;
      recruits?: { firstOffered: boolean; wandererAt?: number | null; wanderer?: Recruit | null };
    };
    torchBundle?: boolean;
  }) | null;
  run: (Omit<NonNullable<Save['run']>, 'loot' | 'pending' | 'firstWoods' | 'oneEyeDue'> & {
    loot?: { materials?: Partial<Record<MaterialId, number>> & { provisions?: number } };
    pending?: NonNullable<Save['run']>['pending'];
    firstWoods?: boolean;
    oneEyeDue?: boolean;
  }) | null;
};

/**
 * v13 → v14 (doc/design/act-one-flow-fixes-prompt.md §0): the woods' food
 * split into meat (raw, banked from the woods) and provisions (cooked at
 * Odda's kitchen), so banked provisions become meat and provisions start at
 * 0. The wanderers at the door are gone: a pending one is simply dropped. The
 * new story flags (actTwo, woodsFirstDone, oneEyeBeaten) default to false,
 * and the profile gains `torchBundle` (false). A woods run in progress keeps
 * its carried loot (provisions become meat, in the loot and any pending
 * finds) and is marked as a first run when no woods run was banked yet.
 */
export function migrateV13toV14(save: SaveV13): Save {
  const profile = save.profile
    ? (() => {
        const old = save.profile!.materials ?? {};
        const materials: Record<MaterialId, number> = {
          ore: old.ore ?? 0,
          meat: (old.meat ?? 0) + (old.provisions ?? 0),
          provisions: 0,
          timber: old.timber ?? 0,
          stone: old.stone ?? 0,
        };
        const story = save.profile!.story;
        return {
          ...save.profile!,
          materials,
          torchBundle: save.profile!.torchBundle ?? false,
          story: story
            ? {
                ...story,
                flags: { actTwo: false, woodsFirstDone: false, oneEyeBeaten: false, ...story.flags },
                recruits: { firstOffered: story.recruits?.firstOffered ?? false },
              }
            : story,
        } as Profile;
      })()
    : null;
  const run = save.run
    ? (() => {
        const materials = save.run!.loot?.materials ? { ...save.run!.loot.materials } : undefined;
        if (materials && materials.provisions !== undefined) {
          materials.meat = (materials.meat ?? 0) + materials.provisions;
          delete materials.provisions;
        }
        const pending =
          save.run!.pending?.kind === 'loot'
            ? { ...save.run!.pending, finds: save.run!.pending.finds.map((f) => (f.kind === 'material' && f.id === 'provisions' ? { ...f, id: 'meat' as const } : f)), ...(save.run!.pending.stolen ? { stolen: save.run!.pending.stolen.map((f) => (f.kind === 'material' && f.id === 'provisions' ? { ...f, id: 'meat' as const } : f)) } : {}) }
            : save.run!.pending;
        const flags = (profile?.story as Profile['story'] | undefined)?.flags;
        const firstWoods = save.run!.map?.locationId === 'huntingWoods' && profile !== null && !flags?.woodsFirstDone ? true : (save.run!.firstWoods ?? undefined);
        const oneEyeDue = save.run!.map?.locationId === 'huntingWoods' && !!flags?.woodsFirstDone && !flags?.oneEyeBeaten ? true : (save.run!.oneEyeDue ?? undefined);
        return {
          ...save.run!,
          ...(materials ? { loot: { ...save.run!.loot!, materials } } : {}),
          ...(pending !== save.run!.pending ? { pending } : {}),
          ...(firstWoods !== undefined ? { firstWoods } : {}),
          ...(oneEyeDue !== undefined ? { oneEyeDue } : {}),
        } as NonNullable<Save['run']>;
      })()
    : null;
  return { ...save, profile, run, pendingSeen: save.pendingSeen ?? [] } as Save;
}

/** The migration steps, in order: step i lifts version i + 1 to i + 2. */
const steps = [migrateV1toV2, migrateV2toV3, migrateV3toV4, migrateV4toV5, migrateV5toV6, migrateV6toV7, migrateV7toV8, migrateV8toV9, migrateV9toV10, migrateV10toV11, migrateV11toV12, migrateV12toV13, migrateV13toV14];

/** Applies the steps from the save's version up to the current one. */
export function migrateSave(persisted: unknown, version: number): Save {
  let save = persisted as Save;
  for (let v = version; v < SAVE_VERSION; v++) save = steps[v - 1](save as SaveV1 & SaveV2 & SaveV3 & SaveV4 & SaveV6 & SaveV11);
  return save;
}
