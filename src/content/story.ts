import type { AudioSource } from 'expo-audio';
import type { ImageSourcePropType } from 'react-native';

import type { StoryState } from '@/game/story';
import type { Recruit } from '@/game/roster/recruit';

import { heroClasses } from './heroes';
import { femaleNames } from './roster';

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
  /** Tamsin's HP in his protect fight: tuned with scripts/pace/woods.ts so he is still standing ~40% of the time on Auto. PLACEHOLDER, tune. */
  tamsinHp: 22,
  /** An enemy attack picks Tamsin with this weight against each hero's usual weight. PLACEHOLDER, tune. */
  tamsinTargetWeight: 5,
  /** Explored rooms between wanderers at the inn's door, after the free recruit. PLACEHOLDER, tune. */
  wandererRooms: 18,
  /** The fixed wolves cornering Tamsin in his room. PLACEHOLDER, tune. */
  tamsinEnemies: ['forestGreyWolf', 'forestGreyWolf', 'forestWolfPup'],
  /** The timber a standing Tamsin earns on top of the room's loot. PLACEHOLDER, tune. */
  tamsinTimber: 5,
} as const;

/** Voiced narration playback (doc/design/intro-narration-prompt.md §4). */
export const narrationRules = {
  /** Pause after a voiced card's audio finishes before the card advances on its own. */
  advancePauseMs: 600,
} as const;

/** A story card: who speaks (accented name), their portrait, 1 to 3 lines, and an optional voice line that plays as the card appears. */
export type StoryCardDef = { id: string; speaker: string | null; portrait: ImageSourcePropType | null; lines: string[]; voice?: AudioSource };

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
 * The voiced intro narration (doc/design/intro-narration-prompt.md): six
 * paragraphs in the captain's voice (their portrait, no speaker name), one audio file each, in order.
 * They replace escape cards 1 and 4 and wrap around the pick: intro-1 and
 * intro-2 play as a cold open before the pick screen, intro-3 to intro-6
 * after it. A voiced card can be longer than 3 lines, so card 3 shows whole.
 */
export const introCards: StoryCardDef[] = [
  {
    id: 'intro-1',
    speaker: null,
    portrait: portraits.captain,
    voice: require('../../assets/audio/narration/intro_1.m4a') as AudioSource,
    lines: ["They paid us to hold the pass. Then the lord's banners turned, and the warband came over the ridge like a black tide."],
  },
  {
    id: 'intro-2',
    speaker: null,
    portrait: portraits.captain,
    voice: require('../../assets/audio/narration/intro_2.m4a') as AudioSource,
    lines: ['We were twenty swords that morning. By nightfall, we were four. The rest stayed behind, so the rest of us could run.'],
  },
  {
    id: 'intro-3',
    speaker: null,
    portrait: portraits.captain,
    voice: require('../../assets/audio/narration/intro_3.m4a') as AudioSource,
    lines: ['We ran through the night. The road gave out at a tavern on the edge of nowhere. The door hung open. The tables were broken. There was blood on the floor, and small, clawed tracks leading into the woods.'],
  },
  {
    id: 'intro-4',
    speaker: null,
    portrait: portraits.captain,
    voice: require('../../assets/audio/narration/intro_4.m4a') as AudioSource,
    lines: ['Goblins. Scouts, for the warband that broke us.'],
  },
  {
    id: 'intro-5',
    speaker: null,
    portrait: portraits.captain,
    voice: require('../../assets/audio/narration/intro_5.m4a') as AudioSource,
    lines: ['No coin. No banner. No company. Just three tired blades, a cold hearth, and a trail to follow.'],
  },
  {
    id: 'intro-6',
    speaker: null,
    portrait: portraits.captain,
    voice: require('../../assets/audio/narration/intro_6.m4a') as AudioSource,
    lines: ['So we follow it.'],
  },
];

/** The cold open: the two intro paragraphs that play before the new-game pick. */
export const introColdOpen: StoryCardDef[] = introCards.slice(0, 2);

/** The cards that play after the pick, before the hall: the escape cards, then the rest of the narration. */
export function afterPickCards(offer: Recruit[], picked: string[]): StoryCardDef[] {
  return [...escapeCards(offer, picked), ...introCards.slice(2)];
}

/** The escape cards' voice files: escape-2 is spoken by the leader, in a female or male voice. */
const escapeVoiceFiles = {
  'escape-2-f': require('../../assets/audio/narration/escape_2_f.m4a') as AudioSource,
  'escape-2-m': require('../../assets/audio/narration/escape_2_m.m4a') as AudioSource,
  'escape-3': require('../../assets/audio/narration/escape_3.m4a') as AudioSource,
};

/** An escape card's voice, from its id and speaker (also re-attaches it when a seen escape card is replayed). */
export function escapeVoice(card: Pick<StoryCardDef, 'id' | 'speaker'>): AudioSource | undefined {
  if (card.id === 'escape-2') return escapeVoiceFiles[card.speaker && femaleNames.has(card.speaker) ? 'escape-2-f' : 'escape-2-m'];
  if (card.id === 'escape-3') return escapeVoiceFiles['escape-3'];
  return undefined;
}

/**
 * The escape cards, played after the pick and before the hall. Card 2 speaks
 * as the first picked hero; card 3 (the captain's narration) names the heroes left behind, so these are
 * generated from the offer rather than static. (The narration's intro cards
 * tell the gate and the tavern, so those two cards are gone.)
 */
export function escapeCards(offer: Recruit[], picked: string[]): StoryCardDef[] {
  const leader = offer.find((r) => picked.includes(r.hero.id));
  const leftBehind = offer.filter((r) => !picked.includes(r.hero.id)).map((r) => r.hero.name);
  const cards: StoryCardDef[] = [
    {
      id: 'escape-2',
      speaker: leader?.hero.name ?? null,
      portrait: leader ? heroClasses[leader.hero.classId].icon : null,
      lines: ["You're the company now, Captain. Get out, keep the name alive, and make him pay."],
    },
    { id: 'escape-3', speaker: null, portrait: portraits.captain, lines: [`${namesJoined(leftBehind)} turn back toward the gap. We don't look back.`] },
  ];
  return cards.map((card) => ({ ...card, voice: escapeVoice(card) }));
}

/** The static cards, by id (the voiced intro cards included, so the replay finds them). */
export const storyCards: Record<string, StoryCardDef> = {
  ...Object.fromEntries(introCards.map((card) => [card.id, card])),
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
