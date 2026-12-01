import AsyncStorage from '@react-native-async-storage/async-storage';

import { neighbours } from '@/game/dungeon/generate';

import { SAVE_VERSION, useGameStore } from './gameStore';

/** The save as the store last wrote it. */
const saved = async () => JSON.parse((await AsyncStorage.getItem('pocket-mercenaries'))!) as { state: ReturnType<typeof useGameStore.getState>; version: number };
/** The app killed and opened again: the store forgets, then loads the save. */
async function relaunch() {
  const disk = await AsyncStorage.getItem('pocket-mercenaries');
  // Forgetting writes too: put the save back as it was on disk.
  useGameStore.setState({ offer: null, profile: null, run: null });
  await AsyncStorage.setItem('pocket-mercenaries', disk!);
  await useGameStore.persist.rehydrate();
}

describe('the save', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    useGameStore.setState({ offer: null, profile: null, run: null });
  });

  it('keeps the guild and the run through a relaunch, a room at a time', async () => {
    const store = useGameStore.getState();
    store.beginOffer();
    const offer = useGameStore.getState().offer!;
    useGameStore.getState().startGame(offer.slice(0, 3).map((r) => r.hero.id));
    // Past Odda's rescue, so the caves are open.
    useGameStore.getState().updateProfile((p) => ({ ...p, story: { ...p.story, flags: { ...p.story.flags, escaped: true, oddaRescued: true } } }));
    useGameStore.getState().startRun('cave');
    const run = useGameStore.getState().run!;
    const room = neighbours(run.map.doors, run.map.start).find((id) => run.map.rooms[id].type === 'fight')!;
    useGameStore.getState().enterRoom(room);
    expect((await saved()).version).toBe(SAVE_VERSION);
    await relaunch();
    expect(useGameStore.getState().profile!.roster.heroes).toHaveLength(3);
    expect(useGameStore.getState().run!.pending).toMatchObject({ kind: 'fight', roomId: room });
    expect(useGameStore.getState().run!.torches).toBe(run.torches - 1);
  });

  it('resets a pre-v6 save on load (before the first public build), landing on the new-game screen', async () => {
    const v1Profile = {
      roster: { heroes: [], gear: [] },
      consumables: {},
      gold: 7,
      runsPlayed: 1,
      injured: {},
      squad: [{ heroId: 'h1', row: 'front', auto: true }],
      freeRecruit: null,
      seed: 'old',
    };
    await AsyncStorage.setItem('pocket-mercenaries', JSON.stringify({ state: { offer: null, profile: v1Profile, run: { status: 'exploring' } }, version: 1 }));
    await useGameStore.persist.rehydrate();
    const { profile, run } = useGameStore.getState();
    // The v5 → v6 step resets older saves: no guild, no run, and the save is rewritten at the current version.
    expect(run).toBeNull();
    expect(profile).toBeNull();
    expect((await saved()).version).toBe(SAVE_VERSION);
  });

  it('keeps a fight’s input log and round, to replay it where the app lost it', async () => {
    useGameStore.getState().beginOffer();
    useGameStore.getState().startGame(useGameStore.getState().offer!.slice(0, 3).map((r) => r.hero.id));
    useGameStore.getState().updateProfile((p) => ({ ...p, story: { ...p.story, flags: { ...p.story.flags, escaped: true, oddaRescued: true } } }));
    useGameStore.getState().startRun('cave');
    const run = useGameStore.getState().run!;
    const room = neighbours(run.map.doors, run.map.start).find((id) => run.map.rooms[id].type === 'fight')!;
    useGameStore.getState().enterRoom(room);
    const inputs = [{ tick: 2, actions: [{ kind: 'focus' as const, enemy: 1 }] }];
    useGameStore.getState().recordFight(inputs, 4);
    await relaunch();
    expect(useGameStore.getState().run!.pending).toMatchObject({ kind: 'fight', inputs, tick: 4 });
  });
});
