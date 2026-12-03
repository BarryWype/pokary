import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { locationById } from '@/content/locations';
import { workshopRules, type StoryCardDef } from '@/content/story';
import type { FightOutcome, InputLog } from '@/game/fight/fight';
import * as runRules from '@/game/dungeon/run';
import type { Door, RunState } from '@/game/dungeon/types';
import { isUnlocked } from '@/game/locations';
import { SAVE_VERSION, migrateSave } from '@/game/migrations';
import * as guild from '@/game/profile';
import type { Recruit } from '@/game/roster/recruit';
import { seenEntry, markEntrySeen } from '@/game/story';
import { renovateInn as applyRenovation } from '@/game/village/renovate';
import { startBuilding as applyStartBuilding, type BuildingId } from '@/game/village/build';
import { buyGear as applyBuyGear, openMarrowShop as applyOpenMarrowShop, upgradeShop as applyUpgradeShop } from '@/game/village/shop';
import { cookProvisions as applyCook } from '@/game/taverns/kitchen';
import { makeTorchBundle as applyTorchBundle } from '@/game/village/workshop';

export { SAVE_VERSION };

type GameState = {
  /** The player has passed the main menu this session (not saved: every launch opens on the menu). */
  entered: boolean;
  /** Leaves the main menu for the game. */
  enter: () => void;
  /** Erases the guild and the run, and draws a new player's offer. */
  newGame: () => void;
  /** A new player's offer, until they pick their squad. */
  offer: Recruit[] | null;
  /** Story cards shown before the guild exists (the voiced intro's cold open), merged into the story's seenCards at startGame. */
  pendingSeen: string[];
  profile: guild.Profile | null;
  run: RunState | null;
  beginOffer: () => void;
  /** Records a story card shown while only the offer exists (the cold open), so it never plays twice after a restart. */
  markPendingSeen: (card: StoryCardDef) => void;
  startGame: (picked: string[]) => void;
  updateProfile: (change: (profile: guild.Profile) => guild.Profile) => void;
  /** Buys the inn's next renovation stage from the tavern panel. */
  renovateInn: () => void;
  /** Starts a building's work on its rubble site from the site panel. */
  startBuilding: (id: BuildingId) => void;
  /** Buys a gear piece from the shop's grid. */
  buyGear: (uid: string) => void;
  /** Upgrades the shop to its next tier from the shop panel. */
  upgradeShop: () => void;
  startRun: (locationId: string) => void;
  /** Applies a run rule that needs only the run, or the run and the roster. */
  updateRun: (change: (run: RunState, profile: guild.Profile) => RunState) => void;
  enterRoom: (id: string) => void;
  /** Frees Marrow from his cart: the torch is spent and the rescue (and the shop) can't be lost, even to a wipe. */
  freeMarrow: () => void;
  /** Lures the wolves off Tamsin with the run's meat: no fight, he's rescued (the flag survives a wipe). */
  lureAlly: (roomId: string) => void;
  /** Cooks all banked meat into provisions at Odda's kitchen. */
  cook: () => void;
  /** Makes a torch bundle at the workshop for the next woods or ravine run. */
  makeTorchBundle: () => void;
  openDoor: (door: Door, how: 'cunning' | 'lockpick') => void;
  /** Digs through a rubble door, paying in torches (the dark deepens by the rest). */
  digThrough: (door: Door) => void;
  recordFight: (inputs: InputLog, tick: number) => void;
  finishFight: (outcome: FightOutcome) => void;
  /** Banks the finished run at the guild. */
  bankRun: () => void;
};

const newSeed = () => `${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;

// Everything the player has is saved on each change: the guild, the run (after
// every room), and a fight's input log and round, so a fight the app lost
// replays to where it stopped.
export const useGameStore = create<GameState>()(
  persist(
    (set, get) => {
      const withRun = (change: (run: RunState, profile: guild.Profile) => RunState) => {
        const { run, profile } = get();
        if (run && profile) set({ run: change(run, profile) });
      };
      return {
        entered: false,
        enter: () => set({ entered: true }),
        newGame: () => set({ profile: null, run: null, offer: guild.startingOffer(newSeed()), pendingSeen: [], entered: true }),
        offer: null,
        pendingSeen: [],
        profile: null,
        run: null,
        beginOffer: () => set({ offer: guild.startingOffer(newSeed()), pendingSeen: [] }),
        markPendingSeen: (card) => {
          const entry = seenEntry(card);
          set((state) => (state.pendingSeen.includes(entry) ? state : { pendingSeen: [...state.pendingSeen, entry] }));
        },
        startGame: (picked) => {
          const { offer, pendingSeen } = get();
          if (offer) {
            const profile = guild.newProfile(offer, picked, newSeed());
            // The cold open's cards were seen before the guild existed: they are the story's first seenCards.
            const story = pendingSeen.reduce(markEntrySeen, profile.story);
            set({ profile: { ...profile, story }, offer: null, pendingSeen: [] });
          }
        },
        updateProfile: (change) => {
          const profile = get().profile;
          if (profile) set({ profile: change(profile) });
        },
        renovateInn: () => {
          const profile = get().profile;
          if (profile) set({ profile: applyRenovation(profile) });
        },
        startBuilding: (id) => {
          const profile = get().profile;
          if (profile) set({ profile: applyStartBuilding(profile, id) });
        },
        buyGear: (uid) => {
          const profile = get().profile;
          if (profile) set({ profile: applyBuyGear(profile, uid) });
        },
        upgradeShop: () => {
          const profile = get().profile;
          if (profile) set({ profile: applyUpgradeShop(profile) });
        },
        startRun: (locationId) => {
          const profile = get().profile;
          if (!profile || profile.squad.length === 0) return;
          // The /squad route can be reached with any location param: refuse a locked one.
          const location = locationById[locationId];
          if (!location || !isUnlocked(profile, location)) return;
          // A waiting torch bundle adds its torches to the next woods or ravine run, and is spent by it.
          const bundle = profile.torchBundle && (locationId === 'huntingWoods' || locationId === 'ravine');
          set({
            run: runRules.startRun(profile.roster, profile.squad, locationId, `${profile.seed}|run${profile.runsPlayed}`, profile.wounds, profile.story, bundle ? workshopRules.torchBundle.torches : 0),
            ...(bundle ? { profile: { ...profile, torchBundle: false } } : {}),
          });
        },
        updateRun: withRun,
        enterRoom: (id) => {
          const { run, profile } = get();
          if (!run || !profile) return;
          const next = runRules.enterRoom(run, profile.roster, id);
          // The cries sound as the room is entered (act-one-part-3 §2). The flag is set the moment the line
          // appears — before the marker is taken or the run ends — so a wipe can't miss the ravine.
          const story = profile.story;
          if (runRules.criesOnEnter(next, story)) {
            set({ run: { ...next, cries: true }, profile: { ...profile, story: { ...story, flags: { ...story.flags, ravineHeard: true } } } });
            return;
          }
          set({ run: next });
        },
        freeMarrow: () => {
          const { run, profile } = get();
          if (!run || !profile) return;
          const next = runRules.freeMarrow(run);
          if (next === run) return;
          // He's rescued the moment he's freed, and the shop opens now, stocked, its clock running from here.
          set({ run: next, profile: applyOpenMarrowShop(profile) });
        },
        // A lockpick is spent from the profile's stock; the run only records the door opened.
        openDoor: (door, how) => {
          const { run, profile } = get();
          if (!run || !profile) return;
          if (how === 'lockpick' && profile.lockpicks <= 0) return;
          set({
            run: runRules.openDoor(run, profile.roster, door, how, profile.lockpicks),
            profile: how === 'lockpick' ? { ...profile, lockpicks: profile.lockpicks - 1 } : profile,
          });
        },
        digThrough: (door) => withRun((run, profile) => runRules.digThrough(run, profile.roster, door)),
        recordFight: (inputs, tick) => withRun((run) => runRules.recordInputs(run, inputs, tick)),
        lureAlly: (roomId) => {
          const { run, profile } = get();
          if (!run || !profile) return;
          const next = runRules.lureAlly(run, roomId);
          if (next === run) return;
          // Lured or fought, he's rescued the moment it happens, so a wipe can't lose it.
          const rescued = next.rescued === 'tamsin' && !profile.story.flags.tamsinRescued;
          set({
            run: next,
            profile: rescued ? { ...profile, story: { ...profile.story, flags: { ...profile.story.flags, tamsinRescued: true } } } : profile,
          });
        },
        cook: () => {
          const profile = get().profile;
          if (profile) set({ profile: applyCook(profile) });
        },
        makeTorchBundle: () => {
          const profile = get().profile;
          if (profile) set({ profile: applyTorchBundle(profile) });
        },
        finishFight: (outcome) => {
          const { run, profile } = get();
          if (!run || !profile) return;
          const next = runRules.resolveFight(run, outcome);
          // A story ally rescued in the fight (run.rescued) sets its flag here, so it survives a mid-run app kill.
          const rescued = next.rescued && !profile.story.flags.tamsinRescued && next.rescued === 'tamsin';
          // Beating old one-eye once is enough: after that he roams as before (flow fixes §9).
          const fightRoom = run.pending?.kind === 'fight' ? run.map.rooms[run.pending.roomId] : null;
          const oneEye = outcome.result === 'won' && !!fightRoom?.elite && fightRoom.enemies.includes('oldOneEye') && !profile.story.flags.oneEyeBeaten;
          const flags = { ...profile.story.flags, ...(rescued ? { tamsinRescued: true } : {}), ...(oneEye ? { oneEyeBeaten: true } : {}) };
          set({ run: oneEye ? { ...next, oneEyeDue: false } : next, profile: rescued || oneEye ? { ...profile, story: { ...profile.story, flags } } : profile });
        },
        bankRun: () => {
          const { run, profile } = get();
          if (!run || !profile || run.status === 'exploring') return;
          set({ profile: guild.bankRun(profile, run), run: null });
        },
      };
    },
    {
      name: 'pocket-mercenaries',
      version: SAVE_VERSION,
      storage: createJSONStorage(() => AsyncStorage),
      // The run's lastCaveIn is transient UI state (the map's cave-in effect): never written to the save.
      partialize: (state) => ({ offer: state.offer, profile: state.profile, run: state.run ? { ...state.run, lastCaveIn: undefined } : null, pendingSeen: state.pendingSeen }),
      migrate: (persisted, version) => migrateSave(persisted, version),
    },
  ),
);
