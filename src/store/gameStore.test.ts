import AsyncStorage from '@react-native-async-storage/async-storage';

import { neighbours } from '@/game/dungeon/generate';
import { goDeeper } from '@/game/dungeon/run';
import type { FightOutcome } from '@/game/fight/fight';

import { storyCards } from '@/content/story';

import { SAVE_VERSION, useGameStore } from './gameStore';

/** The save as the store last wrote it. */
const saved = async () => JSON.parse((await AsyncStorage.getItem('pocket-mercenaries'))!) as { state: ReturnType<typeof useGameStore.getState>; version: number };
/** The app killed and opened again: the store forgets, then loads the save. */
async function relaunch() {
  const disk = await AsyncStorage.getItem('pocket-mercenaries');
  // Forgetting writes too: put the save back as it was on disk.
  useGameStore.setState({ offer: null, profile: null, run: null, pendingSeen: [] });
  await AsyncStorage.setItem('pocket-mercenaries', disk!);
  await useGameStore.persist.rehydrate();
}

describe('the save', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    useGameStore.setState({ offer: null, profile: null, run: null, pendingSeen: [] });
  });

  it('keeps the guild and the run through a relaunch, a room at a time', async () => {
    const store = useGameStore.getState();
    store.beginOffer();
    const offer = useGameStore.getState().offer!;
    useGameStore.getState().startGame(offer.slice(0, 3).map((r) => r.hero.id));
    // Past Odda's rescue, so the caves are open.
    useGameStore.getState().updateProfile((p) => ({ ...p, story: { ...p.story, flags: { ...p.story.flags, escaped: true, oddaRescued: true, actTwo: true } } }));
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
    useGameStore.getState().updateProfile((p) => ({ ...p, story: { ...p.story, flags: { ...p.story.flags, escaped: true, oddaRescued: true, actTwo: true } } }));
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

describe('the voiced intro’s cold open', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    useGameStore.setState({ offer: null, profile: null, run: null, pendingSeen: [] });
  });

  it('records cold-open cards in pendingSeen through a relaunch, and merges them into the story’s seenCards at startGame', async () => {
    useGameStore.getState().beginOffer();
    // intro-1 was shown before the app was killed.
    useGameStore.getState().markPendingSeen(storyCards['intro-1']);
    expect(useGameStore.getState().pendingSeen).toEqual(['intro-1']);
    // Recording the same card again changes nothing.
    useGameStore.getState().markPendingSeen(storyCards['intro-1']);
    expect(useGameStore.getState().pendingSeen).toEqual(['intro-1']);
    // The seen card survives a relaunch, so it never plays twice.
    await relaunch();
    expect(useGameStore.getState().pendingSeen).toEqual(['intro-1']);
    const offer = useGameStore.getState().offer!;
    useGameStore.getState().startGame(offer.slice(0, 3).map((r) => r.hero.id));
    const state = useGameStore.getState();
    expect(state.profile!.story.seenCards).toEqual(['intro-1']);
    expect(state.pendingSeen).toEqual([]);
    expect(state.offer).toBeNull();
  });
});

describe('a rescued story ally', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    useGameStore.setState({ offer: null, profile: null, run: null, pendingSeen: [] });
  });

  it('finishFight sets tamsinRescued from the run’s rescued marker, so it survives a mid-run app kill', async () => {
    useGameStore.getState().beginOffer();
    useGameStore.getState().startGame(useGameStore.getState().offer!.slice(0, 3).map((r) => r.hero.id));
    useGameStore.getState().updateProfile((p) => ({ ...p, story: { ...p.story, flags: { ...p.story.flags, escaped: true, oddaRescued: true, tamsinHeard: true } } }));
    useGameStore.getState().startRun('huntingWoods');
    const run = useGameStore.getState().run!;
    const allyRoom = Object.values(run.map.rooms).find((r) => r.ally)!;
    // Walk the run straight into his room (the map walk to it is covered elsewhere).
    useGameStore.getState().updateRun((r) => ({ ...r, pending: { kind: 'fight', roomId: allyRoom.id, from: r.at, inputs: [], tick: 0 } }));
    expect(useGameStore.getState().run!.pending!.kind).toBe('fight');
    const won: FightOutcome = {
      result: 'won',
      rounds: 2,
      ticks: 20,
      heroes: run.heroes.map((h) => ({ heroId: h.heroId, hp: 5, out: false, consumableCharges: 0, potionLeft: false })).concat([{ heroId: 'tamsin', hp: 8, out: false, consumableCharges: 0, potionLeft: false }]),
      carry: null as unknown as FightOutcome['carry'],
      encounter: {} as unknown as FightOutcome['encounter'],
      extraLootRolls: 0,
      stolen: { gold: 0, consumables: [] },
    };
    useGameStore.getState().finishFight(won);
    expect(useGameStore.getState().run!.rescued).toBe('tamsin');
    expect(useGameStore.getState().profile!.story.flags.tamsinRescued).toBe(true);
    // And it survives a relaunch mid-run.
    await relaunch();
    expect(useGameStore.getState().run!.rescued).toBe('tamsin');
    expect(useGameStore.getState().profile!.story.flags.tamsinRescued).toBe(true);
  });

  it('lureAlly spends the run’s meat and sets tamsinRescued, surviving a relaunch', async () => {
    useGameStore.getState().beginOffer();
    useGameStore.getState().startGame(useGameStore.getState().offer!.slice(0, 3).map((r) => r.hero.id));
    useGameStore.getState().updateProfile((p) => ({ ...p, story: { ...p.story, flags: { ...p.story.flags, escaped: true, oddaRescued: true, tamsinHeard: true } } }));
    useGameStore.getState().startRun('huntingWoods');
    const run = useGameStore.getState().run!;
    const allyRoom = Object.values(run.map.rooms).find((r) => r.ally)!;
    // Stand next to his room, with meat in the run's loot.
    const door = run.map.doors.find((d) => d.a === allyRoom.id || d.b === allyRoom.id)!;
    const nextTo = door.a === allyRoom.id ? door.b : door.a;
    useGameStore.getState().updateRun((r) => ({ ...r, visited: [...r.visited, nextTo], at: nextTo, loot: { ...r.loot, materials: { meat: 3 } } }));
    useGameStore.getState().lureAlly(allyRoom.id);
    expect(useGameStore.getState().run!.rescued).toBe('tamsin');
    expect(useGameStore.getState().run!.loot.materials.meat).toBe(0);
    expect(useGameStore.getState().profile!.story.flags.tamsinRescued).toBe(true);
    await relaunch();
    expect(useGameStore.getState().run!.rescued).toBe('tamsin');
    expect(useGameStore.getState().profile!.story.flags.tamsinRescued).toBe(true);
  });

  it('a won fight against old one-eye sets oneEyeBeaten once, and stops the guaranteed placement on the run', async () => {
    useGameStore.getState().beginOffer();
    useGameStore.getState().startGame(useGameStore.getState().offer!.slice(0, 3).map((r) => r.hero.id));
    useGameStore.getState().updateProfile((p) => ({
      ...p,
      story: { ...p.story, flags: { ...p.story.flags, escaped: true, oddaRescued: true, woodsFirstDone: true } },
    }));
    useGameStore.getState().startRun('huntingWoods');
    expect(useGameStore.getState().run!.oneEyeDue).toBe(true);
    // Go deeper until a stretch holds the guaranteed one-eye (depth 6+, band 2).
    let eyeRoom: string | undefined;
    for (let stretch = 0; stretch < 6 && !eyeRoom; stretch++) {
      useGameStore.getState().updateRun((r) => ({ ...r, visited: Object.keys(r.map.rooms), at: Object.values(r.map.rooms).find((x) => x.type === 'deeper')!.id, pending: null }));
      useGameStore.getState().updateRun(goDeeper);
      eyeRoom = Object.values(useGameStore.getState().run!.map.rooms).find((r) => r.elite && r.enemies.includes('oldOneEye'))?.id;
    }
    expect(eyeRoom).toBeDefined();
    useGameStore.getState().updateRun((r) => ({ ...r, pending: { kind: 'fight', roomId: eyeRoom!, from: r.at, inputs: [], tick: 0 } }));
    const won: FightOutcome = {
      result: 'won',
      rounds: 2,
      ticks: 20,
      heroes: useGameStore.getState().run!.heroes.map((h) => ({ heroId: h.heroId, hp: 5, out: false, consumableCharges: 0, potionLeft: false })),
      carry: null as unknown as FightOutcome['carry'],
      encounter: {} as unknown as FightOutcome['encounter'],
      extraLootRolls: 0,
      stolen: { gold: 0, consumables: [] },
    };
    useGameStore.getState().finishFight(won);
    expect(useGameStore.getState().profile!.story.flags.oneEyeBeaten).toBe(true);
    expect(useGameStore.getState().run!.oneEyeDue).toBe(false);
  });
});

describe('the workshop’s torch bundle', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    useGameStore.setState({ offer: null, profile: null, run: null, pendingSeen: [] });
  });

  it('the next woods run starts with 8 torches and consumes the bundle; other locations do not', () => {
    useGameStore.getState().beginOffer();
    useGameStore.getState().startGame(useGameStore.getState().offer!.slice(0, 3).map((r) => r.hero.id));
    useGameStore.getState().updateProfile((p) => ({
      ...p,
      buildings: { workshop: { state: 'built' } },
      materials: { ...p.materials, timber: 10 },
      story: { ...p.story, flags: { ...p.story.flags, escaped: true, cellarCleared: true, oddaRescued: true, ravineHeard: true } },
    }));
    useGameStore.getState().makeTorchBundle();
    expect(useGameStore.getState().profile!.torchBundle).toBe(true);
    expect(useGameStore.getState().profile!.materials.timber).toBe(7);
    useGameStore.getState().startRun('huntingWoods');
    expect(useGameStore.getState().run!.torches).toBe(8);
    expect(useGameStore.getState().profile!.torchBundle).toBe(false);
    // A bundle made again waits for a ravine run; the cave starts plain.
    useGameStore.getState().updateProfile((p) => ({ ...p, torchBundle: true }));
    useGameStore.getState().startRun('ravine');
    expect(useGameStore.getState().run!.torches).toBe(8);
    expect(useGameStore.getState().profile!.torchBundle).toBe(false);
  });
});

describe("Marrow's rescue", () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    useGameStore.setState({ offer: null, profile: null, run: null, pendingSeen: [] });
  });

  it('freeMarrow spends the torch, rescues him for good (a wipe keeps the flag) and opens the shop, stocked from now', async () => {
    useGameStore.getState().beginOffer();
    useGameStore.getState().startGame(useGameStore.getState().offer!.slice(0, 3).map((r) => r.hero.id));
    useGameStore.getState().updateProfile((p) => ({ ...p, story: { ...p.story, flags: { ...p.story.flags, escaped: true, oddaRescued: true, ravineHeard: true } } }));
    useGameStore.getState().startRun('ravine');
    const run = useGameStore.getState().run!;
    const room = Object.values(run.map.rooms).find((r) => r.marrow)!;
    // Walk the run straight into his room (the map walk to it is covered elsewhere).
    useGameStore.getState().updateRun((r) => ({ ...r, at: room.id, visited: [...r.visited, room.id] }));
    useGameStore.getState().freeMarrow();
    const after = useGameStore.getState();
    expect(after.run!.torches).toBe(run.torches - 1);
    expect(after.run!.map.rooms[room.id].marrow).toBeUndefined();
    expect(after.profile!.story.flags.marrowRescued).toBe(true);
    // The shop opened at his rescue: tier 0, stocked now, its clock counting from here.
    expect(after.profile!.shop.tier).toBe(0);
    expect(Object.keys(after.profile!.shop.stock)).toEqual(expect.arrayContaining(['healingPotion', 'lockpick']));
    expect(after.profile!.shop.restockedAt).toBe(after.profile!.roomsExplored);
    // A wipe afterwards keeps the rescue.
    useGameStore.getState().updateRun((r) => ({ ...r, status: 'wiped' as const }));
    useGameStore.getState().bankRun();
    expect(useGameStore.getState().profile!.story.flags.marrowRescued).toBe(true);
    expect(useGameStore.getState().run).toBeNull();
  });
});
