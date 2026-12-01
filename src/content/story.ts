import type { ImageSourcePropType } from 'react-native';

import type { StoryState } from '@/game/story';
import type { Recruit } from '@/game/roster/recruit';

import { heroClasses } from './heroes';

// Act I part 1's story content (doc/design/act-one-part-1-prompt.md §1, §4):
// the bridge that keeps the rest of the game open once Odda is rescued, the
// story cards each beat plays, and the new-game screen's words. No numbers or
// story text live anywhere else.

/**
 * The bridge: until the later parts exist, everything gated "after Odda" opens
 * once she is rescued, so the game stays playable. Part 2 turns two pieces off
 * — hiring (the tavern's regular offer waits for the kitchen) and the
 * workshop (the west site's build row waits for Tamsin) — by reading the story
 * flags directly instead of the bridge. Still on the bridge for part 3: the
 * caves' and the shop's "after Odda" gates (`bridgeOpen`), and the mine's
 * workshop condition.
 */
export const storyBridge = { afterOdda: true } as const;

/** Whether the "after Odda" gates are open for this guild. */
export const bridgeOpen = (profile: { story: StoryState }): boolean => storyBridge.afterOdda && profile.story.flags.oddaRescued;

/** Act I's story tuning (part 2). All PLACEHOLDER, tune. */
export const storyRules = {
  /** Provisions Odda wants for her larder before the kitchen opens. PLACEHOLDER, tune. */
  larderGoal: 40,
  /** Provisions brought home in total (delivered or banked) at which Tamsin is heard of — about 45% of the goal. PLACEHOLDER, tune. */
  tamsinAt: 18,
  /** Tamsin's HP in his protect fight. PLACEHOLDER, tune. */
  tamsinHp: 20,
  /** An enemy attack picks Tamsin with this weight against each hero's usual weight. PLACEHOLDER, tune. */
  tamsinTargetWeight: 2,
  /** Explored rooms between wanderers at the inn's door, after the free recruit. PLACEHOLDER, tune. */
  wandererRooms: 30,
  /** The fixed wolves cornering Tamsin in his room. PLACEHOLDER, tune. */
  tamsinEnemies: ['forestGreyWolf', 'forestGreyWolf', 'forestWolfPup'],
  /** The timber a standing Tamsin earns on top of the room's loot. PLACEHOLDER, tune. */
  tamsinTimber: 5,
} as const;

/** A story card: who speaks (accented name), their portrait, and 1 to 3 lines. */
export type StoryCardDef = { id: string; speaker: string | null; portrait: ImageSourcePropType | null; lines: string[] };

/** The story portraits, copied from ../pocket-quartermaster/assets/characters/ (warrior/296.png, cook/181.png, monk/457.png). */
export const portraits = {
  captain: require('../../assets/images/portraits/captain.png') as ImageSourcePropType,
  odda: require('../../assets/images/portraits/odda.png') as ImageSourcePropType,
  tamsin: require('../../assets/images/portraits/tamsin.png') as ImageSourcePropType,
};

/** Names joined naturally: "Hilde, Krag and Mercy". */
export const namesJoined = (names: string[]): string =>
  names.length <= 1 ? (names[0] ?? '') : names.length === 2 ? `${names[0]} and ${names[1]}` : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;

/** The new-game screen's words: the pick reframed as the escape. */
export const newGameText = {
  title: 'Who carries you out?',
  line: 'The lord sold the pass. The company is finished. Choose three to get you out; the rest will hold the gap.',
  button: 'These three',
} as const;

/**
 * The escape cards, played after the pick and before the hall. Card 2 speaks
 * as the first picked hero; card 3 names the heroes left behind, so these are
 * generated from the offer rather than static.
 */
export function escapeCards(offer: Recruit[], picked: string[]): StoryCardDef[] {
  const leader = offer.find((r) => picked.includes(r.hero.id));
  const leftBehind = offer.filter((r) => !picked.includes(r.hero.id)).map((r) => r.hero.name);
  return [
    { id: 'escape-1', speaker: null, portrait: portraits.captain, lines: ["The lord's men opened the gate and stood aside. You took a blade in the side in the first hour."] },
    {
      id: 'escape-2',
      speaker: leader?.hero.name ?? null,
      portrait: leader ? heroClasses[leader.hero.classId].icon : null,
      lines: ["You're the company now, Captain. Get out, keep the name alive, and make him pay."],
    },
    { id: 'escape-3', speaker: null, portrait: null, lines: [`${namesJoined(leftBehind)} turn back toward the gap. You don't look back.`] },
    { id: 'escape-4', speaker: null, portrait: null, lines: ['At dawn, a tavern on the old road. The door is smashed, the tables overturned. Muddy little footprints everywhere.'] },
  ];
}

/** The static cards, by id. */
export const storyCards: Record<string, StoryCardDef> = {
  'cellar-1': { id: 'cellar-1', speaker: null, portrait: null, lines: ['Goblins. They took someone, and the tracks lead into the trees.'] },
  'odda-1': { id: 'odda-1', speaker: 'Odda', portrait: portraits.odda, lines: ['Took you long enough. They were going to eat me, I think.'] },
  'odda-2': {
    id: 'odda-2',
    speaker: 'Odda',
    portrait: portraits.odda,
    lines: ["The inn's yours, as long as you keep the goblins off it. I'll patch your lot up for half what I'd charge anyone else. Not for free, mind: I can't afford free."],
  },
  'odda-3': { id: 'odda-3', speaker: 'Odda', portrait: portraits.odda, lines: ["And bring me food. They took every scrap. I can't cook with nothing."] },
  'first-recruit': { id: 'first-recruit', speaker: null, portrait: null, lines: ['Someone followed you back from the woods: a sellsword who saw you fight and wants in.'] },
  'kitchen-1': { id: 'kitchen-1', speaker: 'Odda', portrait: portraits.odda, lines: ["Now that's a larder. Smell that? The road will, too."] },
  'kitchen-2': {
    id: 'kitchen-2',
    speaker: 'Odda',
    portrait: portraits.odda,
    lines: ["Travellers stop where there's hot food, and some of them carry swords. Go and have a look."],
  },
  'tamsin-1': { id: 'tamsin-1', speaker: 'Tamsin', portrait: portraits.tamsin, lines: ["Three hours up that tree. Three! I'm a carpenter, not a squirrel."] },
  'tamsin-2': {
    id: 'tamsin-2',
    speaker: 'Tamsin',
    portrait: portraits.tamsin,
    lines: ["I owe you. That rubble west of the inn: bring me timber and a bit of coin, and I'll make you a workshop."],
  },
};

/** The sequence each beat plays. */
export const storySequences = {
  cellar: ['cellar-1'],
  odda: ['odda-1', 'odda-2', 'odda-3'],
  kitchen: ['kitchen-1', 'kitchen-2'],
  tamsin: ['tamsin-1', 'tamsin-2'],
} as const;

/** Which flag marks each one-time story location as done (it disappears from Set Out). */
export const storyLocationDone: Record<string, keyof StoryState['flags']> = { tavernCellar: 'cellarCleared', goblinTrail: 'oddaRescued' };

/** Odda's teasing lines when the guild can pay for healing but taps the kitchen anyway. */
export const oddaTeaseLines = [
  'I can hear your purse jingling from here. Put the apron down.',
  "Wash my plates with that much gold on you? Pay up, Captain, you're not that poor.",
  "Nice try. Coin first, suds when you're broke.",
  "Those hands are for swords. Your gold is for me.",
] as const;

/** The teasing line for when it's the provisions that could pay for a hot meal. */
export const larderTeaseLine = "There's a larder full of food out back, and you want to scrub plates? Eat, Captain.";

/** Odda's card stopping the player at the kitchen, one seeded line. */
export const teaseCard = (line: string): StoryCardDef => ({ id: 'tease', speaker: 'Odda', portrait: portraits.odda, lines: [line] });

/** The tavern panel while the inn is boarded up: the escape card's line again. */
export const tavernBoarded = { title: 'Boarded up', line: 'At dawn, a tavern on the old road. The door is smashed, the tables overturned. Muddy little footprints everywhere.' } as const;
