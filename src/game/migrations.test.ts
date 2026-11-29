import { SAVE_VERSION, migrateSave, migrateV1toV2, type Save } from './migrations';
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

  it('migrateSave applies the steps from the save’s version and passes the current one through', () => {
    const current: Save = { offer: null, profile: null, run: null };
    expect(migrateSave(current, SAVE_VERSION)).toEqual(current);
    const migrated = migrateSave({ version: 1, offer: null, profile: profileV1, run: {} }, 1);
    expect(migrated.run).toBeNull();
    expect(migrated.profile!.squad[0]).toEqual({ heroId: 'h1', row: 'front' });
    expect(migrateSave({ offer: null, profile: null, run: null }, 1)).toEqual({ offer: null, profile: null, run: null });
  });
});
