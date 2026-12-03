import type { AudioSource } from 'expo-audio';
import type { ImageSourcePropType } from 'react-native';

import type { StoryState } from '@/game/story';
import type { Recruit } from '@/game/roster/recruit';

import { heroClasses } from './heroes';
import { femaleNames } from './roster';

// Act I's story content (doc/design/act-one-part-1-prompt.md §1, §4, and
// doc/design/act-one-flow-fixes-prompt.md): the story cards each beat plays,
// the new-game screen's words, and the objective line's wording. No numbers or
// story text live anywhere else. The old "after Odda" bridge is retired: every
// gate reads its story flag directly (the caves wait for `actTwo`).

/** Act I's story tuning (part 2, flow fixes). All PLACEHOLDER, tune. */
export const storyRules = {
  /** Meat Odda wants for her larder before the kitchen opens. PLACEHOLDER, tune. */
  larderGoal: 40,
  /** Meat brought home in total (delivered or banked) at which Tamsin is heard of — about 45% of the goal. PLACEHOLDER, tune. */
  tamsinAt: 18,
  /** Tamsin's HP for the protect-fight engine (fight/ally.ts, scripts/pace/woods.ts). He no longer joins his room's fight, so play doesn't use it. PLACEHOLDER, tune. */
  tamsinHp: 22,
  /** An enemy attack picks Tamsin with this weight against each hero's usual weight. PLACEHOLDER, tune. */
  tamsinTargetWeight: 5,
  /** The fixed wolves cornering Tamsin in his room. PLACEHOLDER, tune. */
  tamsinEnemies: ['forestGreyWolf', 'forestGreyWolf', 'forestWolfPup'],
  /** The timber Tamsin's rescue pays on top of the room's loot when the wolves are fought. PLACEHOLDER, tune. */
  tamsinTimber: 5,
  /** The meat luring the wolves off Tamsin costs, spent from the run's loot. PLACEHOLDER, tune. */
  tamsinLureMeat: 3,
  /** Rooms explored (the way in doesn't count) before the cries sound on a woods run. PLACEHOLDER, tune. */
  criesAfterRooms: 2,
  /** The torch freeing Marrow costs. PLACEHOLDER, tune. */
  marrowTorchCost: 1,
} as const;

/** Odda's kitchen (flow fixes §3): cooking meat into provisions. All PLACEHOLDER, tune. */
export const kitchenRules = {
  /** Meat cooked into one provision. PLACEHOLDER, tune. */
  meatPerProvision: 1,
} as const;

/** The workshop's first use (flow fixes §8): torch bundles for the next run. All PLACEHOLDER, tune. */
export const workshopRules = {
  /** A bundle's price in timber, and the torches it adds to the next woods or ravine run. PLACEHOLDER, tune. */
  torchBundle: { timber: 3, torches: 2 },
} as const;

/** The hall's objective line (flow fixes §10): the wording of each row of `currentObjective` (game/story.ts). All PLACEHOLDER, tune. */
export const objectiveLines = {
  cellar: 'Clear the goblins from the cellar.',
  trail: 'Follow the tracks: rescue whoever they took.',
  woods: 'Hunt the woods: Odda needs meat.',
  tamsin: "Someone's trapped in the woods.",
  workshopCost: (gold: number, timber: number) => `Bring Tamsin ${gold} gold and ${timber} timber.`,
  building: (roomsLeft: number) => `Keep exploring: the workshop is going up (${roomsLeft} room${roomsLeft === 1 ? '' : 's'} left).`,
  ravine: "Find who's crying out in the ravine.",
  larder: (delivered: number, goal: number) => `Fill Odda's larder: ${delivered} / ${goal} meat.`,
  kitchen: 'Hire a sellsword, and ready the company.',
} as const;

/**
 * The ravine's one-time lines: the cries on a woods run, and Marrow's hot-and-cold
 * hints by graph distance from his room (rooms, through open doors).
 */
export const ravineText = {
  cries: 'Someone is shouting, down toward the ravine.',
  criesMarker: 'Toward the cries',
  criesConfirm: "Follow the cries? You'll bank what you've found.",
  /** The hint line under the map, by distance to Marrow's room. */
  marrowHints: {
    3: 'A faint cry, somewhere below.',
    2: 'The cries are closer.',
    1: "Very close now. Someone's calling for help.",
  } as Record<number, string>,
  /** His room's card, with a torch to spend. */
  marrowRoom: { title: 'A cart on its side', line: 'A pedlar pinned under his cart, waving a bruised hand. Careful now.' },
  marrowFree: (torches: number) => `Free him · ${torches} torch${torches === 1 ? '' : 'es'}`,
  marrowNeedsTorch: 'Needs a torch',
  marrowTooDark: 'Too dark to shift the cart. Come back with light.',
} as const;

/** The endless woods' lines (doc/design/endless-woods.md, flow fixes §6): the way deeper and its campfire, the first run's way out, the elite's tracks, the depth. */
export const woodsText = {
  stretch: (stretch: number, deep: number) => `Stretch ${stretch} · ${deep} room${deep === 1 ? '' : 's'} deep`,
  deeper: { title: 'The trail goes deeper', line: 'The packs run bigger the further in you go. Rest first, if the meat allows.' },
  /** The first woods run's far room: a way out, not a way deeper. */
  firstWayOut: { title: 'The far end of the stretch', line: 'The trail goes on, but not today.' },
  headHome: 'Head home',
  campfire: (cost: number, heal: number) => (cost > 0 ? `Campfire · ${cost} meat, +${Math.round(heal * 100)}% HP` : `Campfire · +${Math.round(heal * 100)}% HP`),
  campfireLit: 'The fire is lit',
  campfireShort: (cost: number) => `A campfire needs ${cost} meat`,
  goDeeper: 'Go deeper',
  eliteCaption: 'Huge tracks, one eye',
  deeperCaption: 'The trail goes on',
  summary: (deep: number, stretch: number) => `Deepest: ${deep} room${deep === 1 ? '' : 's'} in, stretch ${stretch}.`,
} as const;

/** Tamsin's room (flow fixes §4): his door shows him from anywhere; the room offers a fight or a lure, in the style of Marrow's room. */
export const tamsinText = {
  room: { title: 'A man up a broken tree', line: 'Wolves circle the trunk below him. He waves a hand, not a sword.' },
  fight: 'Fight the wolves',
  lure: (meat: number) => `Lure them off · ${meat} meat`,
  lureShort: (meat: number) => `Needs ${meat} meat`,
  lured: 'The wolves go for the meat. He climbs down.',
  treeCaption: 'Up a broken tree',
} as const;

/** Voiced narration playback (doc/design/intro-narration-prompt.md §4). */
export const narrationRules = {
  /** Pause after a voiced card's audio finishes before the card advances on its own. */
  advancePauseMs: 600,
} as const;

/** A story card: who speaks (accented name), their portrait, 1 to 3 lines, and an optional voice line that plays as the card appears. */
/** Whose voice reads a card (doc/act-one/voice-lines/): a card with a voiceName but no `voice` clip yet shows text only. */
export type VoiceName = 'captain' | 'hero_female' | 'hero_male' | 'odda' | 'tamsin' | 'marrow';

export type StoryCardDef = {
  id: string;
  speaker: string | null;
  portrait: ImageSourcePropType | null;
  lines: string[];
  voiceName?: VoiceName;
  voice?: AudioSource;
};

/** The story portraits, copied from ../pocket-quartermaster/assets/characters/ (warrior/296.png, cook/181.png, monk/457.png, monk/459.png). */
export const portraits = {
  captain: require('../../assets/images/portraits/captain.png') as ImageSourcePropType,
  odda: require('../../assets/images/portraits/odda.png') as ImageSourcePropType,
  tamsin: require('../../assets/images/portraits/tamsin.png') as ImageSourcePropType,
  marrow: require('../../assets/images/portraits/marrow.png') as ImageSourcePropType,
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
 * intro-2 play as a cold open before the pick screen, intro-3 after it, and
 * intro-4 to intro-6 once the cellar is cleared (storySequences.cellar), where
 * they tell the player what to do next. A voiced card can be longer than 3 lines, so card 3 shows whole.
 */
export const introCards: StoryCardDef[] = [
  {
    id: 'intro-1',
    speaker: null,
    portrait: portraits.captain,
    voiceName: 'captain',
    voice: require('../../assets/audio/narration/intro_1.m4a') as AudioSource,
    lines: ["They paid us to hold the pass. Then the lord's banners turned, and the warband came over the ridge like a black tide."],
  },
  {
    id: 'intro-2',
    speaker: null,
    portrait: portraits.captain,
    voiceName: 'captain',
    voice: require('../../assets/audio/narration/intro_2.m4a') as AudioSource,
    lines: ['We were twenty swords that morning. By nightfall, we were four. The rest stayed behind, so the rest of us could run.'],
  },
  {
    id: 'intro-3',
    speaker: null,
    portrait: portraits.captain,
    voiceName: 'captain',
    voice: require('../../assets/audio/narration/intro_3.m4a') as AudioSource,
    lines: ['We ran through the night. The road gave out at a tavern on the edge of nowhere. The door hung open. The tables were broken. There was blood on the floor, and small, clawed tracks leading into the woods.'],
  },
  {
    id: 'intro-4',
    speaker: null,
    portrait: portraits.captain,
    voiceName: 'captain',
    voice: require('../../assets/audio/narration/intro_4.m4a') as AudioSource,
    lines: ['Goblins. Scouts, for the warband that broke us.'],
  },
  {
    id: 'intro-5',
    speaker: null,
    portrait: portraits.captain,
    voiceName: 'captain',
    voice: require('../../assets/audio/narration/intro_5.m4a') as AudioSource,
    lines: ['No coin. No banner. No company. Just three tired blades, a cold hearth, and a trail to follow.'],
  },
  {
    id: 'intro-6',
    speaker: null,
    portrait: portraits.captain,
    voiceName: 'captain',
    voice: require('../../assets/audio/narration/intro_6.m4a') as AudioSource,
    lines: ['So we follow it.'],
  },
];

/** The cold open: the two intro paragraphs that play before the new-game pick. */
export const introColdOpen: StoryCardDef[] = introCards.slice(0, 2);

/** The cards that play after the pick, before the hall: the escape cards, then intro-3. */
export function afterPickCards(offer: Recruit[], picked: string[]): StoryCardDef[] {
  return [...escapeCards(offer, picked), introCards[2]];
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
      voiceName: leader && femaleNames.has(leader.hero.name) ? 'hero_female' : 'hero_male',
    },
    {
      id: 'escape-3',
      speaker: null,
      portrait: portraits.captain,
      lines: [`${namesJoined(leftBehind)} turn back toward the gap. We don't look back.`],
      voiceName: 'captain',
    },
  ];
  return cards.map((card) => ({ ...card, voice: escapeVoice(card) }));
}

/** The static cards, by id (the voiced intro cards included, so the replay finds them). */
export const storyCards: Record<string, StoryCardDef> = {
  ...Object.fromEntries(introCards.map((card) => [card.id, card])),
  'cellar-1': {
    id: 'cellar-1',
    speaker: null,
    portrait: portraits.captain,
    voiceName: 'captain',
    voice: require('../../assets/audio/narration/cellar_1.m4a') as AudioSource,
    lines: ['They took someone. The tracks lead into the trees.'],
  },
  // The trail won: the captain tells the rescue on the run's summary.
  'odda-rescue-1': {
    id: 'odda-rescue-1',
    speaker: null,
    portrait: portraits.captain,
    voiceName: 'captain',
    voice: require('../../assets/audio/narration/odda_rescue_1.m4a') as AudioSource,
    lines: ['The tracks ended at a goblin camp. We cut through the scouts and found a woman trussed to a spit, cursing them in three languages.'],
  },
  'odda-1': { id: 'odda-1', speaker: 'Odda', portrait: portraits.odda, voiceName: 'odda', voice: require('../../assets/audio/narration/odda_1.m4a') as AudioSource, lines: ['Took you long enough. They were going to eat me, I think.'] },
  'odda-rescue-2': {
    id: 'odda-rescue-2',
    speaker: null,
    portrait: portraits.captain,
    voiceName: 'captain',
    voice: require('../../assets/audio/narration/odda_rescue_2.m4a') as AudioSource,
    lines: ['Her name was Odda. The tavern was hers. We walked her home.'],
  },
  // Back in the hall: Odda's terms (healing at half price), the larder, and the travellers who might join.
  'odda-2': {
    id: 'odda-2',
    speaker: 'Odda',
    portrait: portraits.odda,
    voiceName: 'odda',
    voice: require('../../assets/audio/narration/odda_2.m4a') as AudioSource,
    lines: ["You lot can stay at my tavern as long as you please, and I'll patch you up for a little coin. Not full price, mind. You did save my neck."],
  },
  'odda-3': {
    id: 'odda-3',
    speaker: 'Odda',
    portrait: portraits.odda,
    voiceName: 'odda',
    voice: require('../../assets/audio/narration/odda_3.m4a') as AudioSource,
    lines: ["But a tavern with no meat is just a cold room. Bring me game from the woods and I'll cook for the travellers on the road. Their coin covers your discount."],
  },
  'odda-4': {
    id: 'odda-4',
    speaker: 'Odda',
    portrait: portraits.odda,
    voiceName: 'odda',
    voice: require('../../assets/audio/narration/odda_4.m4a') as AudioSource,
    lines: ['And hungry travellers talk. Some are lost souls with a blade and nowhere to go. Feed them well, and they might join your company.'],
  },
  // From the second woods run (endless woods, flow fixes §6): the captain on the woods' two threats and the families that answer them.
  'woods-families-1': {
    id: 'woods-families-1',
    speaker: null,
    portrait: portraits.captain,
    voiceName: 'captain',
    voice: require('../../assets/audio/narration/woods_families_1.m4a') as AudioSource,
    lines: ['Beasts hunt these woods. Wild answers them: a druid, leather, spears, a bow. Two Wild tags in the squad and they bite softer.'],
  },
  'woods-families-2': {
    id: 'woods-families-2',
    speaker: null,
    portrait: portraits.captain,
    voiceName: 'captain',
    voice: require('../../assets/audio/narration/woods_families_2.m4a') as AudioSource,
    lines: ['And once the torches are gone, it is Watch that answers the dark: a scholar, a tome, a sallet, a runestone.'],
  },
  // The first woods run with two Wild tags in the squad: Wild's first level, and the second one to aim for.
  'woods-wild-1': {
    id: 'woods-wild-1',
    speaker: null,
    portrait: portraits.captain,
    voiceName: 'captain',
    voice: require('../../assets/audio/narration/woods_wild_1.m4a') as AudioSource,
    lines: ['Two Wild tags: the beasts bite softer now. Get to four, and after every beast fight we win we patch ourselves up. Deeper in, that is what keeps us standing.'],
  },
  'first-recruit': { id: 'first-recruit', speaker: null, portrait: null, lines: ['Someone followed you back from the woods: a sellsword who saw you fight and wants in.'] },
  'kitchen-1': { id: 'kitchen-1', speaker: 'Odda', portrait: portraits.odda, voiceName: 'odda', voice: require('../../assets/audio/narration/kitchen_1.m4a') as AudioSource, lines: ["Now that's a larder. Smell that? The road will, too."] },
  'kitchen-2': {
    id: 'kitchen-2',
    speaker: 'Odda',
    portrait: portraits.odda,
    voiceName: 'odda',
    voice: require('../../assets/audio/narration/kitchen_2.m4a') as AudioSource,
    lines: ["Travellers stop where there's hot food, and some of them carry swords. Go and have a look."],
  },
  // A woods run with Tamsin's room: at the run's start the captain sees him up his tree from the trail's edge (flow fixes §4 — no cry; "cries" belong to the ravine and Marrow).
  'tamsin-found-1': {
    id: 'tamsin-found-1',
    voice: require('../../assets/audio/narration/tamsin_found_1.m4a') as AudioSource,
    speaker: null,
    portrait: portraits.captain,
    voiceName: 'captain',
    lines: ["Wolves, circling a broken oak. Above them, clinging to what's left of a branch, a bald man in a blue scarf."],
  },
  'tamsin-found-2': {
    id: 'tamsin-found-2',
    voice: require('../../assets/audio/narration/tamsin_found_2.m4a') as AudioSource,
    speaker: 'Tamsin',
    portrait: portraits.tamsin,
    voiceName: 'tamsin',
    lines: ["You there, with the swords! Chase them off, would you? I'll stay up here. Well out of the way."],
  },
  'tamsin-1': { id: 'tamsin-1', speaker: 'Tamsin', portrait: portraits.tamsin, voiceName: 'tamsin', voice: require('../../assets/audio/narration/tamsin_1.m4a') as AudioSource, lines: ["Three hours up that tree. Three! I'm a carpenter, not a squirrel."] },
  'tamsin-2': {
    id: 'tamsin-2',
    voice: require('../../assets/audio/narration/tamsin_2.m4a') as AudioSource,
    speaker: 'Tamsin',
    portrait: portraits.tamsin,
    voiceName: 'tamsin',
    lines: ["Name's Tamsin. I built half the houses in Hollowmere, back when there was a Hollowmere. Walk me home, and I'll find a way to pay you back."],
  },
  // Back in the hall after the rescue (replaces the old build tutorial): what he can do, and what he needs.
  // tamsin-hall-3 says the workshop's price aloud: keep it in step with buildings.workshop.cost (content/village.ts).
  'tamsin-hall-1': {
    id: 'tamsin-hall-1',
    voice: require('../../assets/audio/narration/tamsin_hall_1.m4a') as AudioSource,
    speaker: 'Tamsin',
    portrait: portraits.tamsin,
    voiceName: 'tamsin',
    lines: ['So this is your guild. Cosy. And that heap of rubble left of the inn? Wasted ground. I can raise you a workshop there.'],
  },
  'tamsin-hall-2': {
    id: 'tamsin-hall-2',
    voice: require('../../assets/audio/narration/tamsin_hall_2.m4a') as AudioSource,
    speaker: 'Tamsin',
    portrait: portraits.tamsin,
    voiceName: 'tamsin',
    lines: ["Give me a workshop and I can patch up Odda's inn, fit out a proper shop, and put up whatever else the guild needs."],
  },
  'tamsin-hall-3': {
    id: 'tamsin-hall-3',
    voice: require('../../assets/audio/narration/tamsin_hall_3.m4a') as AudioSource,
    speaker: 'Tamsin',
    portrait: portraits.tamsin,
    voiceName: 'tamsin',
    lines: ["Sixty gold and ten timber gets me started. Then keep exploring: the walls go up while you're out. I work faster when nobody's watching."],
  },
  'ravine-lockpick-1': {
    id: 'ravine-lockpick-1',
    speaker: 'Odda',
    portrait: portraits.odda,
    voiceName: 'odda',
    voice: require('../../assets/audio/narration/ravine_lockpick_1.m4a') as AudioSource,
    lines: ["The ravine? Folk lose their footing down there, and their purses. Take this: my late husband's. Don't ask what he used it for."],
  },
  'marrow-1': { id: 'marrow-1', speaker: 'Marrow', portrait: portraits.marrow, voiceName: 'marrow', voice: require('../../assets/audio/narration/marrow_1.m4a') as AudioSource, lines: ["Careful with that wheel, it's worth more than me. Well. About the same."] },
  'marrow-2': { id: 'marrow-2', speaker: 'Marrow', portrait: portraits.marrow, voiceName: 'marrow', voice: require('../../assets/audio/narration/marrow_2.m4a') as AudioSource, lines: ["Keep the road safe and I'll set up by your inn. Fair prices. Fairish."] },
  // Flow fixes §9: Marrow promises the shop's upgrade (text-only for now).
  'marrow-3': { id: 'marrow-3', speaker: 'Marrow', portrait: portraits.marrow, voiceName: 'marrow', lines: ["A cart's a start. Get your carpenter to knock me up some shelves, and you'll see what I can really sell."] },
  // Flow fixes §6: the first time the way deeper shows (from the second woods run), one captain card before it.
  'woods-deeper-1': {
    id: 'woods-deeper-1',
    speaker: null,
    portrait: portraits.captain,
    voiceName: 'captain',
    lines: ['The trail runs on past where we turned back last time. We could go further. Bring meat for a fire.'],
  },
  // Flow fixes §8: the first hall view after the workshop stands (text-only for now).
  'tamsin-stone-1': {
    id: 'tamsin-stone-1',
    speaker: 'Tamsin',
    portrait: portraits.tamsin,
    voiceName: 'tamsin',
    lines: ["Done, and not a splinter out of place. Next I'll want stone for the inn, and there's none on this side of the ravine. Folk say it's not safe down there."],
  },
  // Flow fixes §9: the first time old one-eye's tracks show on a map, once (text-only for now).
  'one-eye-1': { id: 'one-eye-1', speaker: null, portrait: portraits.captain, voiceName: 'captain', lines: ['Those tracks. Something big hunts these woods.'] },
};

/** The sequence each beat plays. */
export const storySequences = {
  /** Keyed on 'cellar-1' (the hall plays it until that card is seen), so older saves behave. */
  cellar: ['intro-4', 'cellar-1', 'intro-5', 'intro-6'],
  /** On the trail's won summary, keyed on 'odda-1'. */
  oddaRescue: ['odda-rescue-1', 'odda-1', 'odda-rescue-2'],
  /** On the first hall view after the rescue, keyed on 'odda-2' (older saves saw it with the rescue). */
  oddaHall: ['odda-2', 'odda-3', 'odda-4'],
  kitchen: ['kitchen-1', 'kitchen-2'],
  /** On the map, the second woods run and after (endless woods); keyed on 'woods-families-1'. */
  woodsFamilies: ['woods-families-1', 'woods-families-2'],
  /** On the map, the first woods run with Wild's first level in the squad; keyed on 'woods-wild-1'. */
  woodsWild: ['woods-wild-1'],
  /** On the map, at the start of a woods run with Tamsin's room; keyed on 'tamsin-found-1'. */
  tamsinFound: ['tamsin-found-1', 'tamsin-found-2'],
  /** On the won run's summary, keyed on 'tamsin-1'. */
  tamsin: ['tamsin-1', 'tamsin-2'],
  /** On the first hall view after the rescue, while the workshop isn't started (profile.seenBuildTutorial). */
  tamsinHall: ['tamsin-hall-1', 'tamsin-hall-2', 'tamsin-hall-3'],
  ravineLockpick: ['ravine-lockpick-1'],
  marrow: ['marrow-1', 'marrow-2', 'marrow-3'],
  /** On the map, the first time the way deeper shows (from the second woods run); keyed on 'woods-deeper-1'. */
  woodsDeeper: ['woods-deeper-1'],
  /** Under the map, the first time old one-eye's tracks show; keyed on 'one-eye-1'. */
  oneEye: ['one-eye-1'],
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

/** Odda's recorded teases, by line (the tease card is built from its line, so its clip is found the same way). */
const teaseVoices: Record<string, AudioSource> = {
  [oddaTeaseLines[0]]: require('../../assets/audio/narration/tease_1.m4a') as AudioSource,
  [oddaTeaseLines[1]]: require('../../assets/audio/narration/tease_2.m4a') as AudioSource,
  [oddaTeaseLines[2]]: require('../../assets/audio/narration/tease_3.m4a') as AudioSource,
  [oddaTeaseLines[3]]: require('../../assets/audio/narration/tease_4.m4a') as AudioSource,
  [larderTeaseLine]: require('../../assets/audio/narration/tease_larder.m4a') as AudioSource,
};

/** Odda's card stopping the player at the kitchen, one seeded line. It is never saved to seenCards. */
export const teaseCard = (line: string): StoryCardDef => ({ id: 'tease', speaker: 'Odda', portrait: portraits.odda, voiceName: 'odda', voice: teaseVoices[line], lines: [line] });

/** The tavern panel while the inn is boarded up: the escape card's line again. */
export const tavernBoarded = { title: 'Boarded up', line: 'At dawn, a tavern on the old road. The door is smashed, the tables overturned. Muddy little footprints everywhere.' } as const;

/** The boarded inn's way into its cellar, while the cellar is uncleared: the first run starts from the tavern itself. */
export const tavernCellarExplore = { line: 'Something scrabbles under the broken floor.', button: 'Explore the cellar' } as const;

/**
 * After the cellar, a one-off pointer at the Dungeons tab (the trail starts there now, not at the inn).
 * Kept in story.seenCards under its id once dismissed; not a story card, so "Replay the story" skips it.
 */
export const dungeonsHint = { id: 'hint-dungeons', line: 'The tracks lead into the trees. Open Dungeons to follow them.' } as const;
