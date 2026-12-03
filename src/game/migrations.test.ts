import { SAVE_VERSION, migrateSave, migrateV1toV2, migrateV2toV3, migrateV3toV4, migrateV4toV5, migrateV5toV6, type Save } from './migrations';
import type { Profile } from './profile';

/** A version 1 profile, as the app wrote it before lockpicks, the tutorial flag and the auto removal. */
const profileV1 = {
  roster: { heroes: [], gear: [] },
  consumables: { healingPotion: 2 },
  gold: 42,
  runsPlayed: 3,
  injured: {},
  squad: [
    { heroId: 'h1', row: 'front', auto: true },
    { heroId: 'h2', row: 'back', auto: false },
  ],
  freeRecruit: null,
  seed: 'seed',
} as unknown as Profile;

describe('the save migrations', () => {
  it('v1 → v2 drops the in-progress run, strips auto from the squad, adds lockpicks and the tutorial flag', () => {
    const v1 = { version: 1, offer: null, profile: profileV1, run: { status: 'exploring' } };
    const migrated = migrateV1toV2(v1);
    expect(migrated.run).toBeNull();
    expect(migrated.profile!.gold).toBe(42);
    expect(migrated.profile!.consumables).toEqual({ healingPotion: 2 });
    expect(migrated.profile!.lockpicks).toBe(0);
    expect(migrated.profile!.seenTutorial).toBe(false);
    expect(migrated.profile!.squad).toEqual([
      { heroId: 'h1', row: 'front' },
      { heroId: 'h2', row: 'back' },
    ]);
    expect('auto' in migrated.profile!.squad[0]).toBe(false);
  });

  it('v2 → v3 restarts a pending clock fight from tick 0, keeping the seed', () => {
    const run = { status: 'exploring', pending: { kind: 'fight', roomId: 'r1', from: 'r0', inputs: [{ round: 7, actions: [] }], round: 7 } };
    const migrated = migrateV2toV3({ offer: null, profile: null, run } as never);
    expect(migrated.run!.pending).toEqual({ kind: 'fight', roomId: 'r1', from: 'r0', inputs: [], tick: 0 });
    // A loot room or no run passes through untouched.
    const loot = { status: 'exploring', pending: { kind: 'loot', roomId: 'r1', finds: [] } };
    expect(migrateV2toV3({ offer: null, profile: null, run: loot } as never).run!.pending).toEqual(loot.pending);
    // migrateSave runs every step from the save's version, so a pre-v6 save ends in the v6 reset.
    expect(migrateSave({ offer: null, profile: null, run } as never, 2)).toEqual({ offer: null, profile: null, run: null, pendingSeen: [] });
  });

  it('v3 → v4 gives the profile the run-down inn tier', () => {
    const v3 = { offer: null, profile: { ...profileV1, lockpicks: 0, seenTutorial: true }, run: null };
    const migrated = migrateV3toV4(v3 as never);
    expect(migrated.profile!.innTier).toBe(0);
    expect(migrated.profile!.tavern).toEqual({ offer: [], hired: [] });
    // A null profile passes through.
    expect(migrateV3toV4({ offer: null, profile: null, run: null }).profile).toBeNull();
  });

  it('v4 → v5 gives the profile an empty tavern (v4 saves predate the tavern’s new faces)', () => {
    // A version 4 save as the guild-village build wrote it: innTier present, no tavern.
    const v4 = { offer: null, profile: { ...profileV1, lockpicks: 0, seenTutorial: true, innTier: 1 }, run: null };
    const migrated = migrateV4toV5(v4 as never);
    expect(migrated.profile!.tavern).toEqual({ offer: [], hired: [] });
    expect(migrated.profile!.innTier).toBe(1);
    expect(migrateV4toV5({ offer: null, profile: null, run: null }).profile).toBeNull();
  });

  it('v5 → v6 resets to a fresh save (before the first public build), landing on the new-game screen', () => {
    const v5 = { offer: null, profile: { ...profileV1, lockpicks: 0, seenTutorial: true, innTier: 1, tavern: { offer: [], hired: [] } }, run: null };
    expect(migrateV5toV6(v5 as never)).toEqual({ offer: null, profile: null, run: null, pendingSeen: [] });
    expect(migrateSave(v5 as never, 5)).toEqual({ offer: null, profile: null, run: null, pendingSeen: [] });
    // A v5 save with a run in progress resets too.
    expect(migrateSave({ ...v5, run: { status: 'exploring' } } as never, 5).run).toBeNull();
  });

  it('migrateSave applies the steps from the save’s version (pre-v6 saves end in the v6 reset) and passes the current one through', () => {
    const current: Save = { offer: null, profile: null, run: null, pendingSeen: [] };
    expect(migrateSave(current, SAVE_VERSION)).toEqual(current);
    // A v1 save is lifted step by step, then reset at v5 → v6.
    expect(migrateSave({ version: 1, offer: null, profile: profileV1, run: {} }, 1)).toEqual({ offer: null, profile: null, run: null, pendingSeen: [] });
    expect(migrateSave({ offer: null, profile: null, run: null }, 1)).toEqual({ offer: null, profile: null, run: null, pendingSeen: [] });
  });
});

describe('v6 → v7', () => {
  it('adds cleared, materials and seenUnlocks to the profile, keeping everything else', async () => {
    const { migrateV6toV7 } = await import('./migrations');
    const v6profile = {
      ...profileV1,
      lockpicks: 2,
      seenTutorial: true,
      innTier: 1,
      tavern: { offer: [], hired: [] },
      buildings: { workshop: { state: 'built' } },
      roomsExplored: 20,
      shop: { tier: 1, stock: {}, gear: [], restockedAt: 20 },
      gold: 77,
    };
    const v6 = { offer: null, profile: v6profile, run: null };
    const migrated = migrateV6toV7(v6 as never);
    expect(migrated.profile!.cleared).toEqual({});
    expect(migrated.profile!.materials).toEqual({ ore: 0, meat: 0, provisions: 0, timber: 0, stone: 0 });
    expect(migrated.profile!.seenUnlocks).toEqual([]);
    expect(migrated.profile!.gold).toBe(77);
    expect(migrated.profile!.buildings).toEqual({ workshop: { state: 'built' } });
    // A null profile passes through.
    expect(migrateV6toV7({ offer: null, profile: null, run: null } as never).profile).toBeNull();
    // migrateSave lifts a v6 save through v7, and the later steps reset it (pre-first-build).
    const { migrateSave: run, SAVE_VERSION: v } = await import('./migrations');
    expect(v).toBe(14);
    expect(run(v6 as never, 6)).toEqual({ offer: null, profile: null, run: null, pendingSeen: [] });
  });
});

describe('v7 → v8', () => {
  it('resets to a fresh save (before the first public build), landing on the new-game screen', async () => {
    const { migrateV7toV8, migrateSave: run, SAVE_VERSION: v } = await import('./migrations');
    expect(v).toBe(14);
    const v7 = { offer: null, profile: { ...profileV1, tavern: { offer: [], hired: [] }, cleared: {}, materials: { ore: 0 }, seenUnlocks: [] }, run: null };
    expect(migrateV7toV8(v7 as never)).toEqual({ offer: null, profile: null, run: null, pendingSeen: [] });
    // A v7 save lifted to the current version resets by the end.
    expect(run(v7 as never, 7)).toEqual({ offer: null, profile: null, run: null, pendingSeen: [] });
    // A v7 save with a run in progress resets too.
    expect(run({ ...v7, run: { status: 'exploring' } } as never, 7).run).toBeNull();
  });
});

describe('v8 → v9', () => {
  it('resets to a fresh save (before the first public build), landing on the new-game screen', async () => {
    const { migrateV8toV9, migrateSave: run, SAVE_VERSION: v } = await import('./migrations');
    expect(v).toBe(14);
    const v8 = { offer: null, profile: { ...profileV1, tavern: { offer: [], hired: [] }, cleared: {}, materials: { ore: 0 }, seenUnlocks: [], story: {} }, run: null };
    expect(migrateV8toV9(v8 as never)).toEqual({ offer: null, profile: null, run: null, pendingSeen: [] });
    // migrateSave lifts a v8 save to v9 by resetting it.
    expect(run(v8 as never, 8)).toEqual({ offer: null, profile: null, run: null, pendingSeen: [] });
    // A v8 save with a run in progress resets too.
    expect(run({ ...v8, run: { status: 'exploring' } } as never, 8).run).toBeNull();
    // The current version passes through untouched.
    const current: Save = { offer: null, profile: null, run: null, pendingSeen: [] };
    expect(run(current, v)).toEqual(current);
  });
});

describe('v9 → v10', () => {
  it('defaults pendingSeen to empty and keeps what a v10-shaped save already has', async () => {
    const { migrateV9toV10, migrateSave: run, SAVE_VERSION: v } = await import('./migrations');
    expect(v).toBe(14);
    const v9 = { offer: null, profile: null, run: null };
    expect(migrateV9toV10(v9 as never)).toEqual({ offer: null, profile: null, run: null, pendingSeen: [] });
    // migrateSave lifts a v9 save to v10 untouched, then the v10 → v11 step resets it (act-one-part-3's save bump).
    const v9save = { offer: [{ hero: { id: 'h1' } }], profile: null, run: null };
    expect(run(v9save as never, 9)).toEqual({ offer: null, profile: null, run: null, pendingSeen: [] });
    expect(migrateV9toV10({ ...v9, pendingSeen: ['intro-1'] } as never).pendingSeen).toEqual(['intro-1']);
    // The current version passes through untouched.
    const current: Save = { offer: null, profile: null, run: null, pendingSeen: ['intro-1'] };
    expect(run(current, v)).toEqual(current);
  });
});

describe('v10 → v11', () => {
  it('resets to a fresh save (before the first public build), landing on the new-game screen', async () => {
    const { migrateV10toV11, migrateSave: run, SAVE_VERSION: v } = await import('./migrations');
    expect(v).toBe(14);
    const v10 = { offer: null, profile: { ...profileV1, story: {} }, run: null, pendingSeen: [] };
    expect(migrateV10toV11(v10 as never)).toEqual({ offer: null, profile: null, run: null, pendingSeen: [] });
    // A v10 save lifted to the current version resets by the end, run in progress or not.
    expect(run(v10 as never, 10)).toEqual({ offer: null, profile: null, run: null, pendingSeen: [] });
    expect(run({ ...v10, run: { status: 'exploring' } } as never, 10).run).toBeNull();
    // The current version passes through untouched.
    const current: Save = { offer: null, profile: null, run: null, pendingSeen: [] };
    expect(run(current, v)).toEqual(current);
  });
});

describe('v11 → v12', () => {
  it('maps Resurrection to Sanctuary in the roster and the offer, and drops the carry\'s bonusUses', async () => {
    const { migrateV11toV12, migrateSave: run, SAVE_VERSION: v } = await import('./migrations');
    expect(v).toBe(14);
    const hero = { id: 'h1', special: 'resurrection' };
    const v11 = {
      offer: [{ hero, gear: [] }],
      profile: { roster: { heroes: [{ ...hero }, { id: 'h2', special: 'cleave' }], gear: [] } },
      run: { status: 'exploring', carry: { specialsSpent: [], bonusUses: { h1: 1 } } },
      pendingSeen: [],
    };
    const migrated = migrateV11toV12(v11 as never);
    expect(migrated.offer![0].hero.special).toBe('sanctuary');
    expect(migrated.profile!.roster.heroes.map((h) => h.special)).toEqual(['sanctuary', 'cleave']);
    expect('bonusUses' in (migrated.run!.carry as object)).toBe(false);
    // A v11 save lifted to the current version is mapped, not reset (the v13 → v14 step adds the new fields on top).
    const { migrateV13toV14 } = await import('./migrations');
    expect(run(v11 as never, 11)).toEqual(migrateV13toV14(migrated as never));
  });
});

describe('v13 → v14', () => {
  it('turns banked provisions into meat, drops the wanderers, defaults the new flags and torchBundle, and keeps the rest', async () => {
    const { migrateV13toV14, migrateSave: run, SAVE_VERSION: v } = await import('./migrations');
    expect(v).toBe(14);
    const v13 = {
      offer: null,
      profile: {
        ...profileV1,
        materials: { ore: 1, provisions: 17, timber: 4, stone: 2 },
        story: { flags: { oddaRescued: true }, quests: { larder: { delivered: 5, done: false } }, recruits: { firstOffered: true, wandererAt: 40, wanderer: { hero: { id: 'w1' }, gear: [] } }, seenCards: ['cellar-1'] },
      },
      run: null,
      pendingSeen: ['intro-1'],
    };
    const migrated = migrateV13toV14(v13 as never);
    expect(migrated.profile!.materials).toEqual({ ore: 1, meat: 17, provisions: 0, timber: 4, stone: 2 });
    expect(migrated.profile!.story.recruits).toEqual({ firstOffered: true });
    expect(migrated.profile!.story.flags).toMatchObject({ oddaRescued: true, actTwo: false, woodsFirstDone: false, oneEyeBeaten: false });
    expect(migrated.profile!.torchBundle).toBe(false);
    expect(migrated.profile!.story.seenCards).toEqual(['cellar-1']);
    expect(migrated.pendingSeen).toEqual(['intro-1']);
    // A null profile passes through.
    expect(migrateV13toV14({ offer: null, profile: null, run: null, pendingSeen: [] } as never).profile).toBeNull();
    // migrateSave lifts a v13 save to the current version by this step alone.
    expect(run(v13 as never, 13)).toEqual(migrated);
  });

  it('moves a woods run in progress’s carried and pending provisions to meat, and marks it a first run when none was banked', async () => {
    const { migrateV13toV14 } = await import('./migrations');
    const run = {
      map: { locationId: 'huntingWoods' },
      loot: { materials: { provisions: 3, timber: 1 } },
      pending: { kind: 'loot', roomId: 'r1', finds: [{ kind: 'material', id: 'provisions', amount: 2 }] },
    };
    const profile = { story: { flags: { woodsFirstDone: false }, recruits: { firstOffered: false } }, materials: { provisions: 9 } };
    const migrated = migrateV13toV14({ offer: null, profile, run, pendingSeen: [] } as never);
    expect(migrated.run!.loot.materials).toEqual({ meat: 3, timber: 1 });
    expect(migrated.run!.pending).toEqual({ kind: 'loot', roomId: 'r1', finds: [{ kind: 'material', id: 'meat', amount: 2 }] });
    expect(migrated.run!.firstWoods).toBe(true);
    // Once a woods run was banked, a run in progress is not a first run.
    const banked = migrateV13toV14({ offer: null, profile: { ...profile, story: { ...profile.story, flags: { woodsFirstDone: true } } }, run, pendingSeen: [] } as never);
    expect(banked.run!.firstWoods).toBeUndefined();
    // A non-woods run is left alone.
    const cave = migrateV13toV14({ offer: null, profile, run: { ...run, map: { locationId: 'cave' } }, pendingSeen: [] } as never);
    expect(cave.run!.firstWoods).toBeUndefined();
    expect(cave.run!.loot.materials).toEqual({ meat: 3, timber: 1 });
  });
});
