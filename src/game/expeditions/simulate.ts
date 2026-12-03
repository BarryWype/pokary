import { affixById, type AffixEffect } from '@/content/affixes';
import { expeditionRules } from '@/content/dungeons';
import { familyEffectRules, type FamilyEffectId, type FamilyId } from '@/content/families';
import { bossById, bossClockRules, bossEventRules, clockSpeedOf, isBigHit, mobById, moveOf, TIER_SCALE, windUpNameOf, type BossEventRule, type EnemyMove } from '@/content/enemies';
import { fightRules, formationRules } from '@/content/fight';
import { clockFillPerTick, emptyFx, frozenAt, slowAt, withFreeze, withHaste, withSlow, type ClockFx } from '../fight/speed';
import { eventById } from '@/content/events';
import { heroClasses } from '@/content/heroes';
import type { RestlessRules } from '@/content/locations';
import { restrictionRules } from '@/content/threats';
import { gearKeywordRules } from '@/content/equipment';
import { infusionRules } from '@/content/elements';
import { specials, specialRules, stealRules } from '@/content/specials';
import { traitById } from '@/content/traits';

import { beaterOf, beats, incomingMultiplier, weaponMultiplier, type Element } from '../elements';
import { createRng, type Rng } from '../generation/rng';
import { mobTags } from '../enemies/tags';
import { familyCountsOf, familyLevels, type FamilyLevels, type HeroFamilyTag } from '../families/families';
import { heroAnswers, type AnswersMember, type HeroAnswers } from '../threats/answers';
import { threatPenalties, type AppliedPenalty, type PenaltyReduction } from '../threats/penalties';
import { scoreBriefing, type ThreatScore } from '../threats/score';
import { penaltyReduction, signatureBriefing, type SignatureBriefing } from '../threats/signatures';
import type {
  Ability,
  BossDef,
  Briefing,
  ConsumableDef,
  DamageStat,
  DungeonDef,
  EncounterDef,
  ExpeditionOutcome,
  HeroClassId,
  Keyword,
  MaterialStack,
  MobDef,
  MobGroup,
  RestrictionId,
  SpecialDef,
  SpecialId,
  Tag,
  ThreatId,
} from '../types';
import { activeHookOwners, activeHooks, type ActiveHooks, type Attack, type FamilyBase, type Incoming } from './familyEffects';
import { createTally, type RunTally, type Share } from './tally';

/** A front-row hero takes most attacks; a back-row one fewer, and hits weaker in melee. */
export type Row = 'front' | 'back';

/** An enemy (by index in the fight) or a hero (by index in the party). */
export type TargetRef = { side: 'enemy' | 'hero'; index: number };

/** What the player does in a fight, applied at the start of the next round. */
export type PlayerAction =
  | { kind: 'special'; heroId: string; target?: TargetRef }
  | { kind: 'consumable'; heroId: string; target?: TargetRef }
  | { kind: 'focus'; enemy: number | null }
  | { kind: 'row'; heroId: string; row: Row };

/** What a round showed, in order, for the fight screen. Heroes and enemies by index. */
export type FightEvent =
  | { kind: 'hit'; hero: number | null; enemy: number; amount: number }
  | { kind: 'attack'; enemy: number; hero: number }
  | { kind: 'dodge'; enemy: number; hero: number }
  | { kind: 'hurt'; hero: number; amount: number }
  | { kind: 'heal'; hero: number; amount: number }
  | { kind: 'enemyDown'; enemy: number }
  | { kind: 'heroDown'; hero: number }
  | { kind: 'revive'; hero: number }
  | { kind: 'special'; hero: number; specialId: SpecialId }
  /** A special left to chance that didn't happen; its use is spent all the same. */
  | { kind: 'specialFailed'; hero: number; specialId: SpecialId }
  /** A Steal robbed an enemy: gold or a consumable, into the run's loot. */
  | { kind: 'stole'; hero: number; enemy: number; gold: number; itemId?: string }
  | { kind: 'consumable'; hero: number; itemId: string }
  | { kind: 'row'; hero: number; row: Row }
  | { kind: 'focus'; enemy: number | null }
  /** A big hit telegraphs (clock mode): the enemy winds up before striking. */
  | { kind: 'windUp'; enemy: number; name: string }
  /** A boss roared (clock mode): every hero's gauge restarted from 0. */
  | { kind: 'roar'; enemy: number }
  /** An undead fell but will rise: it lies as a mound for `seconds` (clock mode; one round in round mode). */
  | { kind: 'undeadDown'; enemy: number; seconds: number }
  /** A waiting mound rises back. */
  | { kind: 'rise'; enemy: number }
  /** An undead was finished for good: by fire, by a Faith hero, or by consecration. */
  | { kind: 'finished'; enemy: number; how: 'fire' | 'faith' | 'consecrated' }
  /** A boss event wind-up landed (the Toll): every mound rose, maybe with a summon. */
  | { kind: 'toll'; enemy: number }
  /** A blast mob was downed mid-fuse: its charge blew up its own side. */
  | { kind: 'selfBlast'; enemy: number }
  /** The Blastmaster lit every fuse: every standing blast mob winds up at once. */
  | { kind: 'lightFuses'; enemy: number };

export type ExpeditionRules = typeof expeditionRules;

/** A briefing with nothing in it: expeditions launched before briefings existed play this. */
export const EMPTY_BRIEFING: Briefing = { threats: [], restriction: null, opportunity: null };

/** One of a hero's gear keywords; magic pieces marked, strong ones doubled. */
export type GearKeywordEntry = { keyword: Keyword; magic: boolean; strong?: true };

/** A hero as they set out; stats stay fixed for the whole run. */
export type PartyMember = {
  heroId: string;
  name: string;
  classId: HeroClassId;
  /** Personal trait id; party-wide trait effects count once per trait. */
  traitId: string;
  /** The hero's special (see content/specials.ts), fired on its trigger during the run. */
  special?: SpecialId;
  weaponName: string | null;
  /** The weapon is a ranged one (bow, crossbow, throwing weapons): Volley reads it. */
  ranged?: boolean;
  /** The keywords of the hero's weapon, armour and off-hand. */
  gearKeywords: GearKeywordEntry[];
  /** The values of the affixes on the hero's worn pieces, summed by affix id. */
  affixes?: Record<string, number>;
  /** Any equipped piece is heavy (warhammer, plate). */
  heavy: boolean;
  /** Weapon and off-hand are each empty or Concealed; unarmed heroes with a free off-hand count. */
  concealed: boolean;
  maxHp: number;
  /** HP at the start of the run. */
  hp: number;
  /** The hero's stats; their hits roll with `damageStat` (see team/team.ts). */
  power: number;
  magic: number;
  damageStat: DamageStat;
  armour: number;
  resistance: number;
  /** An amulet's extra Resistance against magic hits of one element. */
  elementResist?: { element: Element; amount: number };
  /** % points: enemy hits are avoided with chance min(Evasion, evasionCap) %. */
  evasion: number;
  speed: number;
  /** % points: the hero's crit chance. */
  crit: number;
  luck: number;
  threat: number;
  /** Elements this hero takes no extra damage from (class resist, protective consumable). */
  resists: Element[];
  /** The hero's family tags, with their source (see heroFamilyTagSources). */
  familyTags: HeroFamilyTag[];
  /** Class abilities and trait effects. */
  abilities: Ability[];
  /** The infused weapon's element, or the class's innate one. */
  weaponElement?: Element;
  /** Potion or elixir. */
  consumable: ConsumableDef | null;
  /** The class's keywords for this hero: a Monk's fists add Pierce. */
  classKeywords?: Keyword[];
  /** The Alchemist's second slot: a healing consumable. */
  potion?: ConsumableDef | null;
  /** A story ally fighting beside the party (Tamsin): targetable, never acts, and his fall doesn't end the fight. */
  ally?: boolean;
};

/** A member's affixes grouped by effect kind, in their order, built once per affix record: fights ask for them on every hit. */
const byKindCache = new WeakMap<Record<string, number>, Map<AffixEffect['kind'], [AffixEffect, number, string][]>>();
function affixesByKind(affixes: Record<string, number>) {
  let byKind = byKindCache.get(affixes);
  if (!byKind) {
    byKind = new Map();
    for (const [id, value] of Object.entries(affixes)) {
      const effect = affixById[id]?.effect;
      if (!effect) continue;
      byKind.set(effect.kind, [...byKind.get(effect.kind) ?? [], [effect, value, id]]);
    }
    byKindCache.set(affixes, byKind);
  }
  return byKind;
}

/**
 * The member's summed affix values of one effect kind. The tagged families
 * (damageVs, damageFrom) count only against a foe that matches a tag, and a
 * warding affix only for a hit of its element.
 */
const affixTotal = (member: PartyMember, kind: AffixEffect['kind'], foe?: { tags?: Tag[]; element?: Element }): number => {
  if (!member.affixes) return 0;
  const tags = foe?.tags;
  const element = foe?.element;
  return (affixesByKind(member.affixes).get(kind) ?? []).reduce((sum, [effect, value]) => {
    if (tags !== undefined && 'tags' in effect && !effect.tags.some((tag) => tags.includes(tag))) return sum;
    if (element !== undefined && 'element' in effect && effect.element !== element) return sum;
    return sum + value;
  }, 0);
};

/** The member's affixes of one kind that count against the foe, by affix id, for the tally: `frac` split by their values. */
const affixShares = (member: PartyMember, kind: AffixEffect['kind'], frac: number, foe?: { tags?: Tag[]; element?: Element }): Share[] => {
  if (!member.affixes || !(frac > 0)) return [];
  const tags = foe?.tags;
  const element = foe?.element;
  const parts = (affixesByKind(member.affixes).get(kind) ?? []).filter(
    ([effect]) =>
      !(tags !== undefined && 'tags' in effect && !effect.tags.some((tag) => tags.includes(tag))) &&
      !(element !== undefined && 'element' in effect && effect.element !== element),
  );
  const total = parts.reduce((sum, [, value]) => sum + value, 0);
  return total > 0 ? parts.map(([, value, id]) => ({ kind: 'affix', id, heroId: member.heroId, frac: (frac * value) / total })) : [];
};

/** An ability that changed an encounter, for the log. `heroId` is null for a local's tip. */
export type AbilityEffect = {
  heroId: string | null;
  key:
    | 'tagBonus'
    | 'tip'
    | 'trapReduce'
    | 'rage'
    | 'buff'
    | 'protect'
    | 'partyHeal'
    | 'crit'
    | 'cacheBonus'
    | 'advantage'
    /** The enemies struck first in this fight (an exposed fight). */
    | 'exposed'
    /** Poison wounds after the fight. */
    | 'poison'
    /** A Necromancer or Beastmaster bound this fight's fallen (`tag`) to the party. */
    | 'raise'
    /** Raised enemies (`tag`) fought for the party in this fight. */
    | 'allies'
    /** A Duelist's crit against a lone enemy. */
    | 'duel'
    /** A Cook's bite to eat after the fight. */
    | 'fightHeal'
    /** A Diplomat talked this band out of a fight (a quiet step). */
    | 'parley'
    /** A Druid calmed a beast of this fight, which walked away. */
    | 'calmBeast'
    /** A Thief opened this hidden cache. */
    | 'cacheOpen'
    /** An Alchemist drank the potion in their second slot. */
    | 'secondPotion'
    /** A hero's special fired (`specialId`); once per firing, however often it fires. */
    | 'special'
    /** A hero used their consumable (`itemId`). */
    | 'consumable'
    /** A family effect fired (`familyEffect`); once per encounter. */
    | 'family';
  tag?: Tag;
  /** The ally a `protect` shielded. */
  allyId?: string;
  /** The special behind a `special` note. */
  specialId?: SpecialId;
  /** The item behind a `consumable` note. */
  itemId?: string;
  /** How many enemies or hits a `special` note covered. */
  count?: number;
  /** A Double or nothing that missed. */
  missed?: boolean;
  /** The family effect behind a `family` note. */
  familyEffect?: FamilyEffectId;
};

export type EncounterResult = {
  kind: 'fight' | 'boss' | 'trap' | 'quiet' | 'mishap';
  /** Trap, NPC, event or boss name. */
  name: string;
  /** The enemies of a fight. */
  mobs: MobGroup[];
  cleared: boolean;
  rounds: number;
  dealt: Record<string, number>;
  taken: Record<string, number>;
  healed: Record<string, number>;
  /** Heroes who drank a potion or ate a ration here. */
  consumed: string[];
  knockedOut: string[];
  /** A live trap went off (a met threat's trap never catches anyone). */
  trapTriggered: boolean;
  gold: number;
  effects: AbilityEffect[];
};

export type RunResult = {
  encounters: EncounterResult[];
  encounterCount: number;
  encountersCleared: number;
  bossDefeated: boolean;
  outcome: ExpeditionOutcome;
  bonusGold: number;
  hp: { heroId: string; hp: number; maxHp: number }[];
  /** Heroes whose healing consumable (potion) was used up during the run. */
  consumed: string[];
  /** Heroes who attacked at least once. */
  attacked: string[];
  /** The briefing's threats scored against this party. */
  threats: ThreatScore[];
  /** The briefing as the party's signatures left it. */
  signed: SignatureBriefing;
  /** Alchemists who drank the potion in their second slot. */
  potionsDrunk: string[];
  /** Extra rolls of the main loot row a won run pays (a special's bonus). */
  extraLootRolls: number;
  /** Materials the family effects found in won fights (monster parts). */
  familyMaterials: MaterialStack[];
  /** The party's family levels the run played with. */
  families: FamilyLevels;
  /** Who did what (see tally.ts); only when the run was asked to keep it. */
  tally?: RunTally;
};

export type RunOptions = {
  /** The briefing: what the run plays against. Empty when left out. */
  briefing?: Briefing | null;
  rules?: ExpeditionRules;
  /** Keep the run's tally (see tally.ts) for the report. */
  tally?: boolean;
};

export type HeroState = {
  member: PartyMember;
  hp: number;
  out: boolean;
  /** Uses left in the consumable slot. */
  consumableCharges: number;
  /** The Alchemist's second potion, still to use. */
  potionLeft: boolean;
  row: Row;
  /** Loses their next attack (a row swap). */
  skipNext: boolean;
  /** The clock's action gauge, 0 to full (clock mode only; doc/design/per-character-clocks.md). */
  gauge: number;
  /** Timed gauge effects: haste, slow, freeze (clock mode only). */
  fx: ClockFx;
  /** The hero's keywords after the restriction, whatever their source. */
  keywords: Set<Keyword>;
  /** The hero's strong keywords the restriction left standing (see gearKeywordsOf). */
  strong: Set<Keyword>;
  /** The weakened-penalty damage factor. */
  weakened: number;
};
/** `armour` is the share of the enemy's armour still standing (a shred lowers it for the fight). */
/** An enemy's committed target on the clock (clock mode): who it will strike, the row they were in and the taunt then — re-rolled when any of those change. */
export type EnemyIntent = { heroId: string; row: Row; taunt: string | null } | 'all';

/** What an enemy's committed move will do, for its intent badge: the move, its damage type, and an average hit per hero it aims at. */
export type IntentPreview = { move: EnemyMove; damageType: DamageStat; hits: { hero: number; damage: number }[] };

export type EnemyState = {
  def: MobDef | BossDef;
  hp: number;
  maxHp: number;
  staggered: boolean;
  armour: number;
  /** The clock's action gauge (clock mode only). */
  gauge: number;
  /** The clock's committed intent, rolled when the gauge restarts (clock mode only). */
  intent: EnemyIntent | null;
  /** Seconds of wind-up left before a big hit lands, or null (clock mode only). */
  windUp: number | null;
  /** The wind-up attack's name, for the ticker (clock mode only). */
  windUpName: string | null;
  /** Timed gauge effects: haste, slow, freeze (clock mode only). */
  fx: ClockFx;
  /** Seconds left before a restless enemy rises (rounds in round mode); null while it stands or is gone. */
  mound: number | null;
  /** Times this enemy has risen back. */
  rose: number;
  /** A boss-event wind-up that lands as an event instead of a blow (the Toll). */
  bossEvent: 'toll' | null;
};

/**
 * What a killing hit was: its element (an infused weapon, an innate fire class,
 * a Firebomb) and whether the striker carries the Faith family. Summons, poison
 * ticks and reflects are `indirect`: they finish a restless enemy only through
 * consecration.
 */
export type FinishHit = { element?: Element; faith?: boolean; indirect?: boolean };

/** Whether a killing hit finishes a restless enemy for good, and how it reads on screen. */
export function isFinished(hit: FinishHit, fight: { consecrated: boolean }): 'fire' | 'faith' | 'consecrated' | null {
  if (fight.consecrated) return 'consecrated';
  if (hit.indirect) return null;
  if (hit.element === 'fire') return 'fire';
  if (hit.faith) return 'faith';
  return null;
}

/** A party member as `heroAnswers` sees them: their family tags. */
export function answersMemberOf(member: PartyMember): AnswersMember {
  return {
    heroId: member.heroId,
    classId: member.classId,
    traitId: member.traitId,
    familyTags: member.familyTags,
  };
}

/**
 * The hero's combat keywords after the restriction, whatever their source:
 * class, trait or gear. Anti-magic drops the magic sources.
 */
function combatKeywords(member: PartyMember, restriction: RestrictionId | null): Set<Keyword> {
  const caster = heroClasses[member.classId].damageStat === 'magic';
  const kept = (source: 'class' | 'trait' | 'gear', magic: boolean, keyword: Keyword) => {
    if (restriction === 'antiMagic' && magic) return false;
    return true;
  };
  const set = new Set<Keyword>();
  const add = (keyword: Keyword, source: 'class' | 'trait' | 'gear', magic = false) => {
    if (kept(source, magic, keyword)) set.add(keyword);
  };
  for (const keyword of member.classKeywords ?? heroClasses[member.classId].keywords) add(keyword, 'class', caster);
  for (const effect of traitById[member.traitId]?.effects ?? []) if (effect.kind === 'keyword') add(effect.keyword, 'trait');
  for (const entry of member.gearKeywords) add(entry.keyword, 'gear', entry.magic);
  return set;
}

export function emptyResult(kind: EncounterResult['kind'], name: string, mobs: MobGroup[] = []): EncounterResult {
  return {
    kind,
    name,
    mobs,
    cleared: false,
    rounds: 0,
    dealt: {},
    taken: {},
    healed: {},
    consumed: [],
    knockedOut: [],
    trapTriggered: false,
    gold: 0,
    effects: [],
  };
}

const add = (map: Record<string, number>, key: string, amount: number) => {
  map[key] = (map[key] ?? 0) + amount;
};

/** The penalties of one kind, narrowed from the applied list. */
type PenaltyOfKind<K extends AppliedPenalty['kind']> = Extract<AppliedPenalty, { kind: K }>;

/**
 * Everything a run reads that no rng draw touches: the party's signatures, the
 * answers, the briefing's penalties and the heroes as they set out. One
 * preparation serves any number of runs of the same party, dungeon and options.
 */
export type PreparedSimulation = {
  rules: ExpeditionRules;
  dungeon: DungeonDef;
  signed: SignatureBriefing;
  activeBriefing: Briefing;
  restriction: Briefing['restriction'];
  answers: HeroAnswers[];
  scores: ReturnType<typeof scoreBriefing>;
  /** The heroes as they set out; each run takes its own copy. */
  heroStart: HeroState[];
  weakenedAgainst: number;
  beastDamage: number;
  undeadHp: number;
  exposedPenalties: PenaltyOfKind<'exposed'>[];
  poisonWounds: PenaltyOfKind<'fightWounds'>[];
  trapWounds: number;
  elementThreat: Briefing['threats'][number] | null;
  elementalDamage: number;
  magicFactor: number;
  partyHealFactor: number;
  healing: number;
  /** The party's family levels, from the tags the restriction leaves standing (as the threats see them). */
  families: FamilyLevels;
  hooks: ActiveHooks;
  /** Keep the run's tally; with it, the family effect behind each hook and the threat behind each penalty kind. */
  tally: boolean;
  hookOwners: Record<keyof ActiveHooks, FamilyEffectId[]>;
  penaltyThreat: Partial<Record<AppliedPenalty['kind'], ThreatId>>;
};

/**
 * Prepares a party's run of a dungeon: everything the outcome reads that no rng
 * draw touches, so the odds preview can compute it once for all its runs.
 */
export function prepareSimulation(
  party: PartyMember[],
  dungeon: DungeonDef,
  { rules = expeditionRules, briefing = null, tally = false }: RunOptions = {},
): PreparedSimulation {
  // The party's signatures first: a cancelled restriction, a lowered threat.
  const classIds = party.map((member) => member.classId);
  const signed = signatureBriefing(briefing ?? EMPTY_BRIEFING, party.map(answersMemberOf));
  const activeBriefing: Briefing = signed.briefing;
  const restriction = activeBriefing.restriction;
  // The briefing against this party: what was met, and what it costs.
  // A Sorcerer attunes to the element that beats the dungeon's: the Element threat's, else the boss's or the first elemental foe's.
  const dungeonElement =
    activeBriefing.threats.find((t) => t.id === 'element' && t.element)?.element ??
    [dungeon.boss, ...dungeon.encounters.flatMap((e) => (e.type === 'fight' ? e.mobs.map((g) => mobById[g.mobId]) : []))].find((def) => def.element)?.element;
  const members = party.map((member) =>
    dungeonElement && !member.weaponElement && member.abilities.some((a) => a.kind === 'attunement')
      ? { ...member, weaponElement: beaterOf(dungeonElement) }
      : member,
  );
  const answers: HeroAnswers[] = members.map((member) => heroAnswers(answersMemberOf(member)));
  const scores = scoreBriefing(activeBriefing, answers);
  const reduce: PenaltyReduction = penaltyReduction(classIds);
  const penalties: AppliedPenalty[] = scores.threats.flatMap((score) => threatPenalties(score, undefined, reduce));
  const ofKind = <K extends AppliedPenalty['kind']>(kind: K) =>
    penalties.filter((p): p is Extract<AppliedPenalty, { kind: K }> => p.kind === kind);
  const weakenedAgainst = ofKind('weakenedAgainst').reduce((m, p) => m * (1 - p.pct), 1);
  const weakened = Math.max(0, ofKind('weakened').reduce((m, p) => m * (1 - p.pct), 1));
  const heroStart: HeroState[] = members.map((member) => {
    const hp = Math.min(member.maxHp, Math.max(0, member.hp));
    const keywords = combatKeywords(member, restriction);
    return {
      member,
      hp,
      // A hero with no HP to start with can't act at all.
      out: hp <= 0,
      consumableCharges: member.consumable !== null ? 1 : 0,
      potionLeft: !!member.potion,
      row: 'front',
      skipNext: false,
      gauge: 0,
      fx: emptyFx(),
      keywords,
      strong: new Set(member.gearKeywords.filter((k) => k.strong && keywords.has(k.keyword)).map((k) => k.keyword)),
      weakened,
    };
  });
  const beastDamage = ofKind('enemyDamage').reduce((m, p) => m * (1 + p.pct), 1);
  const undeadHp = ofKind('enemyHp').reduce((m, p) => m * (1 + p.pct), 1);
  const exposedPenalties = ofKind('exposed');
  const poisonWounds = ofKind('fightWounds');
  const trapWounds = ofKind('trapWounds')[0]?.pct ?? 0;
  const elementThreat = activeBriefing.threats.find((t) => t.id === 'element' && t.element) ?? null;
  const elementalDamage = ofKind('elementalDamage')[0]?.multiplier ?? 1;
  const magicFactor = restriction === 'antiMagic' ? restrictionRules.antiMagic : 1;
  const partyHealFactor = restriction === 'antiMagic' ? restrictionRules.antiMagic : 1;
  const healing = restriction === 'noHealing' ? restrictionRules.noHealing : 1;
  const families = familyLevels(familyCountsOf(answers.flatMap((a) => a.tags)));
  return {
    rules,
    dungeon,
    signed,
    activeBriefing,
    restriction,
    answers,
    scores,
    heroStart,
    weakenedAgainst,
    beastDamage,
    undeadHp,
    exposedPenalties,
    poisonWounds,
    trapWounds,
    elementThreat,
    elementalDamage,
    magicFactor,
    partyHealFactor,
    healing,
    families,
    hooks: activeHooks(families),
    tally,
    hookOwners: activeHookOwners(families),
    penaltyThreat: Object.fromEntries(penalties.map((p) => [p.kind, p.threatId])),
  };
}

/** A fight in progress: it pauses before each round for that round's player actions. */
export type FightRun = Generator<void, void, PlayerAction[]>;

/** Raised enemies who fight for the party in its next fight. */
type Raised = { def: MobDef | BossDef; damage: number; heroId: string; tag: Tag };

/** What a run remembers from one fight to the next, beyond the heroes' HP and consumables. */
export type RunCarry = {
  /** Heroes whose once-per-run special is spent. */
  specialsSpent: string[];
  /** Heroes whose Unyielding save already fired. */
  lastStands: string[];
  /** The family effects' once-a-run flags already used. */
  runOnce: string[];
  raised: Raised[];
  /** The threats whose fallen were already raised. */
  raisedFor: string[];
  parleyed: boolean;
  calmed: boolean;
  fightsSeen: number;
};

/** Plays a fight to its end with no player input. */
const drain = (run: FightRun) => {
  for (let step = run.next([]); !step.done; step = run.next([]));
};

/**
 * The world of one prepared run: its heroes, rng streams and fight rules. The
 * seed's first draw is the fortune; `playRun` then draws PQ's encounters and
 * fights them round by round, to the boss or the party's knock-out.
 */
export function createWorld(prepared: PreparedSimulation, seed: string, carry?: RunCarry, options?: { clock?: boolean }) {
  /** Clock mode (room fights only): ticks and per-actor gauges instead of shared rounds. `simulateRun` never sets it. */
  const clockMode = !!options?.clock;
  const {
    rules,
    dungeon,
    signed,
    activeBriefing,
    restriction,
    scores,
    heroStart,
    weakenedAgainst,
    beastDamage,
    undeadHp,
    exposedPenalties,
    poisonWounds,
    trapWounds,
    elementThreat,
    elementalDamage,
    magicFactor,
    partyHealFactor,
    healing,
    families,
    hooks,
    hookOwners,
    penaltyThreat,
  } = prepared;
  /** A water dungeon is underwater: on the clock the party's gauges fill slower all fight (doc section 2). */
  /** Seconds on the clock as ticks. */
  const ticksOf = (seconds: number) => Math.round((seconds * 1000) / fightRules.tickMs);
  const underwater =
    (activeBriefing.threats.find((t) => t.id === 'element' && t.element)?.element ?? dungeon.boss.element ?? undefined) === 'water';
  const rng = createRng(seed);
  // Specials draw from their own stream, so a special changes only what it does, not every later roll.
  const specialRng = createRng(`${seed}|specials`);
  /** A player action is playing: its hits roll on the specials stream, so the enemies' rolls stay as they were. */
  let acting = false;
  const dice = () => (acting ? specialRng : rng);
  // How the day goes for the whole party: a good day hits harder and gets hurt less.
  // Unlike per-hit variance this doesn't average out, so weaker teams keep a real chance.
  const fortune = 1 + (rng.next() * 2 - 1) * rules.fortune;
  // Every run fights with its own heroes: HP and consumables change with the run,
  // while the keyword sets are only ever read.
  const heroes: HeroState[] = heroStart.map((hero) => ({ ...hero }));
  const alive = () => heroes.filter((h) => !h.out);
  /** The party's fighters: a story ally's fall never ends the fight, only a hero's does. */
  const fightersAlive = () => heroes.some((h) => !h.out && !h.member.ally);
  /** What the running round showed, for the fight screen; drained after each round. */
  const events: FightEvent[] = [];
  /** The running fight, as the fight screen reads it between rounds. */
  let live: {
    enemies: EnemyState[];
    isBoss: boolean;
    focused: () => EnemyState | null;
    round: () => number;
    playable: (hero: HeroState) => boolean;
    /** The special's uses left (only a once-per-run special runs out now). */
    usesLeft: (hero: HeroState) => number;
    /** Seconds until a cooldown special is playable again (0 when ready). */
    cooldownLeft: (hero: HeroState) => number;
    /** The cooldown's full length in seconds (the ready wait before the first use). */
    cooldownTotal: (hero: HeroState) => number;
    /** The hero's timed special buffs standing now: key and seconds left (1 round = 4 s). */
    statusOf: (hero: HeroState) => { key: string; seconds: number }[];
    /** The enemy's timed special debuffs standing now: key and seconds left. */
    enemyStatusOf: (enemy: EnemyState) => { key: string; seconds: number }[];
    /** What the enemy's committed move will do (the intent badge), or null with none committed. */
    intentOf: (enemy: EnemyState) => IntentPreview | null;
  } | null = null;
  const heroIndex = (hero: HeroState) => heroes.indexOf(hero);
  /** The hero who stands in front: the front row's highest threat, or anyone's when the front row is empty. */
  const frontOf = (standing: HeroState[]) => {
    const front = standing.filter((h) => h.row === 'front');
    return (front.length > 0 ? front : standing).reduce((top, h) => (h.member.threat > top.member.threat ? h : top));
  };
  /** Who did what, when the run keeps it; nothing the tally does draws from the rng. */
  const tally = prepared.tally ? createTally(heroes.map((h) => h.member.heroId)) : null;
  /** The family effect whose hook is running: with a tally, what happens meanwhile is its doing. */
  let hookOwner: FamilyEffectId | null = null;
  /** Runs a hook list; with a tally, each hook as its effect (`hookOwner`), then `after` with it. */
  const runHooks = <K extends keyof ActiveHooks>(name: K, ctx: Parameters<ActiveHooks[K][number]>[0], after?: (owner: FamilyEffectId) => void) => {
    const list = hooks[name] as unknown as ((c: typeof ctx) => void)[];
    if (!tally) {
      for (const hook of list) hook(ctx);
      return;
    }
    const outer = hookOwner;
    const owners = hookOwners[name];
    for (let i = 0; i < list.length; i++) {
      hookOwner = owners[i];
      list[i](ctx);
      after?.(owners[i]);
    }
    hookOwner = outer;
  };
  /** Credits a hero's affixes of one kind, `total` split by their values. */
  const creditAffixes = (member: PartyMember, kind: AffixEffect['kind'], amount: 'damage' | 'prevented' | 'healing' | 'saves', total: number, foe?: { tags?: Tag[]; element?: Element }) => {
    for (const share of affixShares(member, kind, total, foe)) tally!.credit('affix', share.id, member.heroId, amount, share.frac);
  };

  /** The first conscious hero with an ability of this kind that passes `test`. */
  const withAbility = <K extends Ability['kind']>(kind: K, test: (ability: Extract<Ability, { kind: K }>) => boolean = () => true) => {
    for (const hero of alive()) {
      const ability = hero.member.abilities.find(
        (a): a is Extract<Ability, { kind: K }> => a.kind === kind && test(a as Extract<Ability, { kind: K }>),
      );
      if (ability) return { hero, ability };
    }
    return null;
  };
  /** A hero's own ability of this kind (not the party's). */
  const own = <K extends Ability['kind']>(hero: HeroState, kind: K) =>
    hero.member.abilities.find((a): a is Extract<Ability, { kind: K }> => a.kind === kind);
  const enemyElement = (def: MobDef | BossDef): Element | undefined => elementThreat?.element ?? def.element;
  const enemyTags = (def: MobDef | BossDef): Tag[] => {
    const element = enemyElement(def);
    return element ? [...def.tags, element] : mobTags(def);
  };

  const has = (hero: HeroState, keyword: Keyword, _tags?: Tag[]) => hero.keywords.has(keyword);
  const isStrong = (hero: HeroState, keyword: Keyword, _tags?: Tag[]) => hero.strong.has(keyword);

  /** ±variance, sometimes a crit; cursed luck means there are no crits. */
  const roll = (value: number, critChance = rules.enemyCritChance, onCrit?: () => void, critMultiplier = rules.critMultiplier) => {
    const varied = value * (1 + (dice().next() * 2 - 1) * rules.damageVariance);
    if (restriction === 'cursedLuck' || !dice().chance(critChance)) return varied;
    onCrit?.();
    return varied * critMultiplier;
  };
  const elementFactor = (hero: HeroState, attack?: Element) => incomingMultiplier(attack, { resists: hero.member.resists });

  const potionsDrunk: string[] = [];
  /** A Monk's own damage ignores some restrictions. */
  const ignores = (hero: HeroState, id: RestrictionId) => own(hero, 'ignoresRestrictions')?.restrictions.includes(id) ?? false;
  /** Raised enemies who fight for the party in the next fight, and the threats whose fallen were already raised. */
  let raised: Raised[] = carry?.raised ?? [];
  /** The fight being run was ambushed by the party (Watch 2): its enemies lose their first turn. */
  let surprised: { effect: FamilyEffectId; heroId: string | null } | null = null;
  /** The room's restless rules (the Old Cemetery); undefined elsewhere, so PQ's runs don't move. */
  let roomRestless: RestlessRules | undefined;
  const raisedFor = new Set<string>(carry?.raisedFor);
  /** A Diplomat's parley and a Druid's calming work once a run. */
  let parleyed = carry?.parleyed ?? false;
  let calmed = carry?.calmed ?? false;
  /** Heroes whose once-per-expedition special already fired. */
  const specialRunSpent = new Set<string>(carry?.specialsSpent);
  /** Heroes whose next hit is a sure crit (Aimed strike). */
  const sureCrits = new Set<string>();
  /** A hero's next attack, multiplied (Focus). */
  const nextAttackMultiplier = new Map<string, number>();
  /** Extra rolls of the main loot row a won run pays (Steal, Cunning 3). */
  let extraLootRolls = 0;
  const familyMaterials: MaterialStack[] = [];
  /** The hero's special, when they have one. */
  const specialOf = (hero: HeroState) => (hero.member.special ? specials[hero.member.special] : undefined);
  /** The Bulwark shields of the running fight, so hurt() can spend them; null between fights. */
  let fightShields: Map<string, number> | null = null;
  /** Heroes whose Unyielding save already fired this run. */
  const lastStands = new Set<string>(carry?.lastStands);
  /** The family effects' once-only flags: the running fight's, and the run's. */
  let fightOnce = new Set<string>();
  const runOnce = new Set<string>(carry?.runOnce);
  /** The family hooks' shared tools, logging into `result`. */
  const familyBase = (result: EncounterResult): FamilyBase => ({
    once: (key, scope = 'fight') => {
      const used = scope === 'run' ? runOnce : fightOnce;
      if (used.has(key)) return false;
      used.add(key);
      return true;
    },
    log: (effect, heroId, allyId) => {
      if (result.effects.some((e) => e.key === 'family' && e.familyEffect === effect)) return;
      result.effects.push({ heroId, key: 'family', familyEffect: effect, ...(allyId ? { allyId } : {}) });
    },
    heroOf: (family) => alive().find((h) => h.member.familyTags.some((t) => t.family === family)) ?? alive()[0],
    alive,
    chance: (p) => p >= 1 || rng.chance(p),
    pick: (items) => items[rng.int(0, items.length - 1)],
    heal: (hero, share) => {
      const before = hero.hp;
      heal(hero, share, result);
      const healed = hero.hp - before;
      if (tally && hookOwner) tally.credit('family', hookOwner, null, 'healing', healed);
      return healed;
    },
  });

  /** The party's cooldown cut from Rally 3 (a share off every cooldown, run-wide). */
  // Worked out for every fight, not only the run's first: the live game builds each fight's world with the run's carry.
  let rallyCooldownCut = 0;
  {
    const start = { cooldownCut: 0 };
    for (const hook of hooks.runStart) hook(start);
    rallyCooldownCut = start.cooldownCut;
  }
  /** Loot a Steal robbed during the run: gold and consumables, joining the run's loot like a drop. */
  const stolen = { gold: 0, consumables: [] as string[] };

  /** Heals the hero; the HP healed. */
  const heal = (hero: HeroState, share: number, result: EncounterResult) => {
    const amount = Math.min(hero.member.maxHp - hero.hp, share * hero.member.maxHp * healing);
    hero.hp += amount;
    add(result.healed, hero.member.heroId, amount);
    if (amount > 0) events.push({ kind: 'heal', hero: heroIndex(hero), amount });
    return amount;
  };

  /** A Potion affinity multiplies the healing consumables used on the hero. */
  const potionFactor = (hero: HeroState) => 1 + affixTotal(hero.member, 'potionHealing') / 100;
  /** Credits a healing consumable's healing, the Potion affinity's part apart. */
  const creditPotion = (hero: HeroState, itemId: string, healed: number, result: EncounterResult) => {
    const plain = healed / potionFactor(hero);
    tally!.credit('consumable', itemId, hero.member.heroId, 'healing', plain);
    creditAffixes(hero.member, 'potionHealing', 'healing', healed - plain);
    tally!.fired(itemId, hero.member.heroId, result);
  };

  const hurt = (hero: HeroState, raw: number, result: EncounterResult) => {
    // The fight's Bulwark shield soaks damage before it lands.
    const shield = fightShields?.get(hero.member.heroId) ?? 0;
    if (shield > 0) fightShields!.set(hero.member.heroId, Math.max(0, shield - raw));
    if (tally && shield > 0) creditAffixes(hero.member, 'fightShield', 'prevented', Math.min(shield, raw));
    const amount = Math.max(0, raw - shield) * (own(hero, 'damageTaken')?.multiplier ?? 1);
    hero.hp -= amount;
    if (amount > 0) events.push({ kind: 'hurt', hero: heroIndex(hero), amount: Math.min(amount, amount + hero.hp) });
    add(result.taken, hero.member.heroId, amount);
    if (hero.hp <= 0) {
      let revive: number | null = null;
      let reviver: FamilyEffectId | null = null;
      if (hooks.knockout.length > 0) {
        const knockout = { ...familyBase(result), hero, revive };
        runHooks('knockout', knockout, tally ? (owner) => {
          if (knockout.revive !== null && reviver === null) reviver = owner;
        } : undefined);
        revive = knockout.revive;
      }
      if (revive !== null) {
        // A family revival gets the hero back up; the run still counts them as knocked out.
        hero.hp = Math.max(1, Math.round(revive * hero.member.maxHp));
        result.knockedOut.push(hero.member.heroId);
        if (tally && reviver) {
          tally.credit('family', reviver, null, 'healing', hero.hp);
          tally.credit('family', reviver, null, 'saves', 1);
        }
      } else {
        // Unyielding may hold the hero at 1 HP at their first would-be fall of the expedition.
        const lastStand = affixTotal(hero.member, 'lastStand');
        const firstFall = lastStand > 0 && !lastStands.has(hero.member.heroId);
        if (firstFall) lastStands.add(hero.member.heroId);
        if (firstFall && rng.chance(lastStand / 100)) {
          hero.hp = 1;
          if (tally) creditAffixes(hero.member, 'lastStand', 'saves', 1);
        } else {
          hero.hp = 0;
          hero.out = true;
          events.push({ kind: 'heroDown', hero: heroIndex(hero) });
          result.knockedOut.push(hero.member.heroId);
          return;
        }
      }
    }
  };

  /** Heroes who attacked at least once. */
  const attacked = new Set<string>();

  const fight = function* (
    enemyDefs: (MobDef | BossDef)[],
    result: EncounterResult,
    enemiesFirst: boolean,
    isBoss = false,
    allies: typeof raised = [],
  ): FightRun {
    const enemies: EnemyState[] = enemyDefs.map((def) => {
      const maxHp = def.hp;
      // The dead walk here: undead are harder to put down.
      return { def, hp: maxHp * (enemyTags(def).includes('undead') ? undeadHp : 1), maxHp, staggered: false, armour: 1, gauge: 0, intent: null, windUp: null, windUpName: null, fx: emptyFx(), mound: null, rose: 0, bossEvent: null };
    });
    const isElite = (enemy: EnemyState) => isBoss || 'effect' in enemy.def || enemy.def.id.includes(':elite');
    /** Enemies whose fall the events already showed. */
    const downed = new Set<EnemyState>();
    const announceDowns = () => {
      for (const enemy of enemies) {
        if (enemy.hp > 0 || downed.has(enemy)) continue;
        downed.add(enemy);
        events.push({ kind: 'enemyDown', enemy: enemies.indexOf(enemy) });
      }
    };
    if (tally) {
      // The undead's extra HP is what a missed threat cost.
      for (const enemy of enemies) if (enemy.hp > enemy.maxHp) tally.threat(penaltyThreat.enemyHp, 'lost', enemy.hp - enemy.maxHp);
    }
    /** With a tally: the hit's kill, and whose doing its damage was (a running family hook's, else the shares'). A risen kill counts `killShare`. */
    const tallyHit = (enemy: EnemyState, heroId: string | null, amount: number, standing: boolean, shares?: Share[], killShare = 1) => {
      if (hookOwner) tally!.credit('family', hookOwner, null, 'damage', amount);
      else if (shares) tally!.shares(shares, amount);
      if (standing && enemy.hp <= 0) tally!.kill(heroId, isBoss && enemy === enemies[0], isElite(enemy), enemyTags(enemy.def), killShare);
    };
    /**
     * Wounds an enemy, credited to the hero (summons aren't: `dealt` false).
     * `src` says what the hit was: `indirect` for poison ticks, reflects and
     * summons (they finish a restless enemy only through consecration), and an
     * explicit `element` for a Firebomb or Holy water.
     */
    const hitEnemy = (enemy: EnemyState, heroId: string | null, amount: number, shares?: Share[], dealt = true, src: { indirect?: boolean; element?: Element } = {}) => {
      const standing = enemy.hp > 0;
      if (standing && amount > 0) {
        const hero = dealt && heroId !== null ? heroes.findIndex((h) => h.member.heroId === heroId) : -1;
        events.push({ kind: 'hit', hero: hero >= 0 ? hero : null, enemy: enemies.indexOf(enemy), amount: Math.min(amount, enemy.hp) });
      }
      enemy.hp -= amount;
      let killShare = 1;
      if (standing && enemy.hp <= 0) {
        const indirect = !!src.indirect || !dealt;
        const hero = heroId !== null ? heroes.find((h) => h.member.heroId === heroId) : undefined;
        const element = src.element ?? (indirect ? undefined : hero?.member.weaponElement);
        const how = canRise(enemy)
          ? isFinished({ element, faith: !indirect && !!hero?.member.familyTags.some((t) => t.family === 'faith'), indirect }, { consecrated })
          : null;
        if (how !== null) {
          // Finished for good: the fall is told as `finished`, not as a plain down.
          downed.add(enemy);
          events.push({ kind: 'finished', enemy: enemies.indexOf(enemy), how });
        } else if (canRise(enemy)) {
          // It lies as a mound and will rise; the kill counts half, as it will have to be beaten twice.
          enemy.mound = clockMode ? roomRestless!.delaySeconds : 1;
          announceDowns();
          events.push({ kind: 'undeadDown', enemy: enemies.indexOf(enemy), seconds: roomRestless!.delaySeconds });
          killShare = 0.5;
        } else announceDowns();
        // A blast mob downed mid-fuse drops its charge: it blows up its own side, not the party's.
        if (enemy.def.blast && enemy.windUp !== null && !inSelfBlast) {
          inSelfBlast = true;
          try {
            const raw = enemy.def.damage * enemy.def.blast.ownShare;
            events.push({ kind: 'selfBlast', enemy: enemies.indexOf(enemy) });
            for (const other of enemies) {
              if (other === enemy || other.hp <= 0) continue;
              // No crit, through the enemies' armour like a Power hit; credited to the hero who downed it.
              const blocked = (other.def.armour ?? 0) * other.armour;
              hitEnemy(other, heroId, raw * (1 - blocked), undefined, true, { indirect: true });
            }
            enemy.windUp = null;
            enemy.windUpName = null;
          } finally {
            inSelfBlast = false;
          }
        }
      }
      if (dealt && heroId !== null) add(result.dealt, heroId, amount);
      // Blessed strikes: a share of the hero's direct hits (not damage over time) heals the weakest conscious ally.
      if (!src.indirect && dealt && heroId !== null && amount > 0 && ctx.lifesteal?.heroId === heroId) {
        const weakest = alive().reduce((low, h) => (h.hp / h.member.maxHp < low.hp / low.member.maxHp ? h : low));
        const healed = heal(weakest, ctx.lifesteal.share * (amount / weakest.member.maxHp), result);
        if (tally) tally.healBy(heroId, healed);
      }
      if (tally) tallyHit(enemy, heroId, amount, standing, shares, killShare);
    };
    /** Enemies a family effect staggered, to credit the turn they lose. */
    const staggeredBy = tally ? new Map<EnemyState, FamilyEffectId>() : null;
    fightOnce = new Set();
    const family = familyBase(result);
    /** The enemies strike first in round 1; a family effect may turn the ambush. */
    let ambush = enemiesFirst;
    if (hooks.fightStart.length > 0) {
      const ctx = {
        ...family,
        enemies,
        isBoss,
        ambush,
        strikeDown: (hero: HeroState, enemy: EnemyState) => {
          const standing = enemy.hp > 0;
          const dealt = Math.max(0, enemy.hp);
          add(result.dealt, hero.member.heroId, dealt);
          enemy.hp = 0;
          if (tally) tallyHit(enemy, hero.member.heroId, dealt, standing);
        },
        strike: (hero: HeroState, enemy: EnemyState, amount: number) => {
          const standing = enemy.hp > 0;
          const dealt = Math.min(Math.max(0, enemy.hp), amount);
          add(result.dealt, hero.member.heroId, dealt);
          enemy.hp -= dealt;
          if (tally) tallyHit(enemy, hero.member.heroId, dealt, standing);
        },
      };
      runHooks('fightStart', ctx);
      ambush = ctx.ambush;
    }
    if (ambush) result.effects.push({ heroId: null, key: 'exposed' });
    if (tally && ambush && enemiesFirst) tally.threat(penaltyThreat.exposed, 'firstStrikes', 1);
    /** How many big hits each hero's Brace has softened in this fight. */
    const braced = new Map<string, number>();
    /** Logs an effect once per encounter and hero. */
    const note = (heroId: string | null, key: AbilityEffect['key'], extra: Partial<AbilityEffect> = {}) => {
      if (!result.effects.some((e) => e.key === key && e.heroId === heroId)) result.effects.push({ heroId, key, ...extra });
    };
    /** The tags of every enemy of this fight, for the keywords that hold against any of them. */
    const anyTags = [...new Set(enemies.flatMap((e) => enemyTags(e.def)))];
    /** This fight's special-ability state: cooldowns, and the effects that last. */
    const ctx: {
      /** The fight-clock second each hero's cooldown special can be played again at. */
      readyAt: Map<string, number>;
      /** Heroes whose cooldown special has fired this fight. */
      fired: Set<string>;
      /** The Riposte counters left, by hero. */
      counters: Map<string, { hits: number; share: number }>;
      /** Vanish left, by hero. */
      dodges: Map<string, { rounds: number; share: number; physicalOnly?: boolean }>;
      /** The hits left that a Mana shield or Ward absorbs, by hero. */
      absorbs: Map<string, number>;
      taunt: { heroId: string; rounds: number; damageTaken: number } | null;
      shield: { rounds: number } | null;
      hot: { pct: number; rounds: number; heroId: string } | null;
      party: { multiplier: number; rounds: number } | null;
      /** Bulwark: the party's damage taken cut, for `rounds` rounds. */
      bulwark: { amount: number; rounds: number } | null;
      /** Evasion: the party's dodge chance, for `rounds` rounds. */
      evasion: { chance: number; rounds: number } | null;
      /** Blessed strikes: a share of the hero's direct hits heals the weakest ally, for `rounds` rounds. */
      lifesteal: { heroId: string; share: number; rounds: number } | null;
      /** Hex: damage cuts on one enemy each, for `rounds` rounds. */
      hexes: Map<EnemyState, { amount: number; rounds: number }>;
      /** Enemies already robbed by a Steal. */
      robbed: Set<EnemyState>;
      dots: { heroId: string; enemy: EnemyState; damage: number; rounds: number; source?: 'venomous'; shares?: Share[] }[];
      summons: { heroId: string; damage: number; rounds: number | null; shares?: Share[] }[];
    } = {
      readyAt: new Map(),
      fired: new Set(),
      counters: new Map(),
      dodges: new Map(),
      absorbs: new Map(),
      taunt: null,
      shield: null,
      hot: null,
      party: null,
      bulwark: null,
      evasion: null,
      lifesteal: null,
      hexes: new Map(),
      robbed: new Set(),
      dots: [],
      summons: [],
    };

    // A Bulwark affix shields its wearer for this fight, and only for this fight.
    fightShields = new Map(
      alive()
        .map((hero) => [hero.member.heroId, (affixTotal(hero.member, 'fightShield') / 100) * hero.member.maxHp] as [string, number])
        .filter(([, shield]) => shield > 0),
    );
    const living = () => enemies.filter((e) => e.hp > 0);
    /** The party wins only when no enemy stands and no mound is waiting to rise. */
    const allGone = () => enemies.every((e) => e.hp <= 0 && e.mound === null);
    /** Whether this enemy will rise again when it falls (the room's restless rules). */
    const canRise = (enemy: EnemyState) => {
      if (!roomRestless || enemy.rose >= roomRestless.times) return false;
      const tags = enemyTags(enemy.def);
      return tags.includes(roomRestless.tag) && !roomRestless.except.some((tag) => tags.includes(tag));
    };
    /** The fight is consecrated (Holy water): every fall finishes for good. */
    let consecrated = false;
    /** While a downed mid-fuse blast mob's charge blows up its own side (no chains). */
    let inSelfBlast = false;
    /** A waiting mound rises back at `hpShare` of its max HP, once per `times`. */
    const rise = (enemy: EnemyState) => {
      enemy.mound = null;
      enemy.hp = Math.round(enemy.maxHp * roomRestless!.hpShare);
      enemy.rose += 1;
      downed.delete(enemy);
      restartGauge(enemy);
      events.push({ kind: 'rise', enemy: enemies.indexOf(enemy) });
    };
    /** HP shares whose boss event already fired this fight, and the summons let in. */
    const bossEventsFired = new Set<number>();
    let summonsFired = 0;
    /** Adds a summoned enemy, scaled like the room's own enemies (their defs arrived pre-scaled). */
    const summonMob = (mobId: string) => {
      const base = mobById[mobId];
      const ref = enemies[0];
      const refBase = ref ? mobById[ref.def.id] ?? bossById[ref.def.id] ?? ref.def : null;
      const hpScale = ref && refBase && refBase.hp > 0 ? ref.def.hp / refBase.hp : 1;
      const damageScale = ref && refBase && refBase.damage > 0 ? ref.def.damage / refBase.damage : 1;
      const def = { ...base, hp: Math.round(base.hp * hpScale), damage: Math.round(base.damage * damageScale) };
      const joined: EnemyState = { def, hp: def.hp, maxHp: def.hp, staggered: false, armour: 1, gauge: 0, intent: null, windUp: null, windUpName: null, fx: emptyFx(), mound: null, rose: 0, bossEvent: null };
      enemies.push(joined);
      if (clockMode) joined.intent = rollIntent(joined);
    };
    /** The Toll lands: every waiting mound rises at once, then maybe a summon. */
    const landToll = (boss: EnemyState) => {
      const rule = (bossEventRules as Record<string, BossEventRule | undefined>)[boss.def.id];
      if (!rule || rule.kind !== 'toll') return;
      for (const enemy of enemies) if (enemy.mound !== null) rise(enemy);
      const allies = enemies.filter((e) => e !== boss && e.hp > 0).length;
      if (allies < rule.summonBelowAllies && summonsFired < rule.maxSummons) {
        summonsFired++;
        summonMob(rule.summon);
      }
      events.push({ kind: 'toll', enemy: enemies.indexOf(boss) });
    };
    /** The boss's event, the first time it crosses each of its HP shares: a Toll wind-up on the clock, landing at the next round's start in round mode. */
    const checkBossEvents = (landDirectly: boolean) => {
      const roarer = bossOf();
      if (!roarer || roarer.hp <= 0) return;
      const rule = (bossEventRules as Record<string, BossEventRule | undefined>)[roarer.def.id];
      if (!rule) return;
      for (const share of rule.atHpShares) {
        if (bossEventsFired.has(share) || roarer.hp >= roarer.maxHp * share) continue;
        bossEventsFired.add(share);
        if (rule.kind === 'toll') {
          if (landDirectly) landToll(roarer);
          else {
            roarer.windUp = fightRules.clock.windUpSeconds;
            roarer.windUpName = rule.name;
            roarer.bossEvent = 'toll';
            roarer.gauge = 0;
            events.push({ kind: 'windUp', enemy: enemies.indexOf(roarer), name: rule.name });
          }
        } else if (rule.kind === 'lightFuses') {
          // Every standing blast mob lights its fuse at once; if none stands, one scurries in (once per fight).
          const fuses = enemies.filter((e) => e.hp > 0 && e.def.blast);
          if (fuses.length > 0 && !landDirectly) {
            for (const fuse of fuses) {
              fuse.windUp = fightRules.clock.windUpSeconds;
              fuse.windUpName = windUpNameOf(fuse.def, 'effect' in fuse.def);
              events.push({ kind: 'windUp', enemy: enemies.indexOf(fuse), name: fuse.windUpName });
            }
          }
          if (fuses.length === 0 && summonsFired < rule.maxSummons) {
            summonsFired++;
            summonMob(rule.summon);
          }
          events.push({ kind: 'lightFuses', enemy: enemies.indexOf(roarer) });
        }
      }
    };
    /** The enemy the player tapped: the party's normal attacks go to it while it stands. */
    let focused: EnemyState | null = null;
    /** Who the party's hits go to: the focused enemy, else the first one standing. */
    const firstFoe = () => (focused && focused.hp > 0 ? focused : living()[0]);
    /** A summon joining the party's side, after the family effects that scale it. */
    const summoned = (hero: HeroState, damage: number, rounds: number | null): { damage: number; rounds: number | null; shares?: Share[] } => {
      if (hooks.summon.length === 0) return { damage, rounds };
      const joining = { ...family, hero, damage, rounds };
      const shares: Share[] = [];
      let last = damage;
      runHooks('summon', joining, tally ? (owner) => {
        if (joining.damage > last) shares.push({ kind: 'family', id: owner, heroId: null, frac: 1 - last / joining.damage });
        last = joining.damage;
      } : undefined);
      return { damage: joining.damage, rounds: joining.rounds, ...(tally ? { shares } : {}) };
    };
    const bossOf = () => (isBoss ? enemies[0] : enemies.find((e) => 'effect' in e.def));
    const strongest = (foes: EnemyState[]) => foes.reduce((best, e) => (e.def.damage > best.def.damage ? e : best));
    /** Each conscious hero's speed this round, after the family effects. */
    let roundSpeed = new Map<HeroState, number>();
    /** The fight clock in seconds: clock mode ticks, round mode counts 4 s rounds. */
    const timeNow = () => (clockMode ? (currentTick * fightRules.tickMs) / 1000 : currentRound * 4);
    /** A cooldown special's length in seconds for this hero: scaled, cut (Rally 3, an Arcane helmet), whole rounds in round mode. */
    const cooldownSecondsOf = (def: SpecialDef, hero: HeroState): number => {
      if (typeof def.uses !== 'object') return 0;
      const scaled =
        def.uses.cooldown * specialRules.cooldownScale * (1 - rallyCooldownCut) * (1 - affixTotal(hero.member, 'specialCooldown') / 100);
      return clockMode ? scaled : Math.ceil(scaled / 4) * 4;
    };
    /** The ready wait before a cooldown special's first use: scaled, never cut. */
    const readySecondsOf = (def: SpecialDef): number => {
      if (typeof def.uses !== 'object') return 0;
      const scaled = (def.uses.ready ?? 0) * specialRules.cooldownScale;
      return clockMode ? scaled : Math.ceil(scaled / 4) * 4;
    };
    /** Whether the hero's special can be played now: conscious, and its use or cooldown is up. */
    const hasUseLeft = (hero: HeroState, def: SpecialDef) => {
      if (def.uses === 'afterFight') return false;
      if (def.uses === 'perExpedition') return !specialRunSpent.has(hero.member.heroId);
      return timeNow() >= (ctx.readyAt.get(hero.member.heroId) ?? 0);
    };
    // Each hero's cooldown special opens on its ready wait (0 s for most).
    for (const hero of heroes) {
      const def = specialOf(hero);
      if (def && typeof def.uses === 'object') ctx.readyAt.set(hero.member.heroId, readySecondsOf(def));
    }
    /**
     * A normal hit of `hero` on `target`: the hero's own attack maths (fortune,
     * buffs, wheel, armour, weakened, crits), with the overrides a
     * special needs — a crit chance, a multiplier, or the whole hit through the
     * elemental wheel.
     */
    const normalHit = (
      hero: HeroState,
      target: EnemyState,
      {
        critChance,
        multiplier = 1,
        elemental = false,
        main = false,
      }: { critChance?: number; multiplier?: number; elemental?: boolean; main?: boolean } = {},
    ) => {
      const id = hero.member.heroId;
      const tags = enemyTags(target.def);
      const pierce = has(hero, 'pierce', tags);
      // The target's natural armour, and the armour a missed Armoured threat lends every enemy.
      const armour = 1 - (1 - (target.def.armour ?? 0)) * weakenedAgainst;
      const element = hero.member.weaponElement;
      const targetElement = enemyElement(target.def);
      let attack: Attack | undefined;
      /** With a tally: what each family hook changed on this hit, as ratios. */
      let changes: { owner: FamilyEffectId; multiplier: number; critAdd: number; armourKept: number; advantageScale: number; allEnemies: boolean }[] | undefined;
      if (hooks.beforeAttack.length > 0) {
        attack = {
          ...family,
          hero,
          target,
          tags,
          elite: isElite(target),
          round: currentRound,
          multiplier: 1,
          critAdd: 0,
          armourKept: 1,
          armoured: !pierce && armour > 0 && target.armour > 0,
          poisoned: ctx.dots.some((d) => d.enemy === target),
          beats: !!element && !!targetElement && beats(element, targetElement),
          advantageScale: 1,
          main,
          allEnemies: false,
        };
        if (tally) {
          const a = attack;
          const found: NonNullable<typeof changes> = (changes = []);
          const snap = () => ({ multiplier: a.multiplier, critAdd: a.critAdd, armourKept: a.armourKept, advantageScale: a.advantageScale, allEnemies: a.allEnemies });
          let before = snap();
          runHooks('beforeAttack', a, (owner) => {
            const after = snap();
            if (Object.keys(after).every((key) => after[key as keyof typeof after] === before[key as keyof typeof before])) return;
            found.push({
              owner,
              multiplier: before.multiplier > 0 ? after.multiplier / before.multiplier : 1,
              critAdd: after.critAdd - before.critAdd,
              armourKept: before.armourKept > 0 ? after.armourKept / before.armourKept : 1,
              advantageScale: before.advantageScale > 0 ? after.advantageScale / before.advantageScale : 1,
              allEnemies: after.allEnemies && !before.allEnemies,
            });
            before = after;
          });
        } else {
          for (const hook of hooks.beforeAttack) hook(attack);
        }
      }
      // An armoured target blunts Power in full and Magic only partly; Pierce ignores it.
      const armourFactorOf = (armourShare: number, kept: number) => {
        const blocked = armourShare * target.armour * kept;
        return pierce ? 1 : hero.member.damageStat === 'power' ? 1 - blocked : 1 - rules.magicArmourShare * blocked;
      };
      const armourFactor = armourFactorOf(armour, attack?.armourKept ?? 1);
      // The best buff of a conscious hero lifts everyone; buffs don't stack.
      let buffer: { buff: Extract<Ability, { kind: 'partyDamageBuff' }> } | undefined;
      for (const other of alive()) {
        const buff = own(other, 'partyDamageBuff');
        if (buff && (!buffer || buff.multiplier > buffer.buff.multiplier)) buffer = { buff };
      }
      let bonus =
        (buffer?.buff?.multiplier ?? 1) *
        (alive().some((h) => has(h, 'inspire', anyTags))
          ? alive().some((h) => isStrong(h, 'inspire', anyTags))
            ? gearKeywordRules.strong.inspire.multiplier
            : gearKeywordRules.inspire.multiplier
          : 1) *
        hero.weakened *
        armourFactor;
      for (const ability of hero.member.abilities) {
        if (ability.kind !== 'damageVsTag' || !tags.includes(ability.tag)) continue;
        bonus *= ability.multiplier;
        note(id, 'tagBonus', { tag: ability.tag });
      }
      // A damageVs affix lifts the hit against a foe it names.
      const vs = affixTotal(hero.member, 'damageVs', { tags });
      if (vs > 0) bonus *= 1 + vs / 100;
      // A standing Commander lifts the whole party's hits; the best one counts.
      const command = Math.max(0, ...alive().map((h) => affixTotal(h.member, 'partyDamage')));
      if (command > 0) bonus *= 1 + command / 100;
      // Sacred ground dulls every weapon it can see.
      if (restriction === 'sacredGround' && !hero.member.concealed && !ignores(hero, 'sacredGround')) {
        bonus *= restrictionRules.sacredGround;
      }
      const rage = own(hero, 'rage');
      if (rage && hero.hp < rage.belowPct * hero.member.maxHp) {
        bonus *= rage.multiplier;
        note(id, 'rage');
      }
      const advantage = own(hero, 'elementalAdvantage');
      // The wheel only touches the elemental part of a hit; the tally asks it again, quietly, with another scale.
      const wheel = (element: Element | undefined, scale = attack?.advantageScale ?? 1, quiet = false) => {
        let multiplier = weaponMultiplier(element, targetElement);
        const channel = has(hero, 'channel', tags)
          ? isStrong(hero, 'channel', tags)
            ? gearKeywordRules.strong.channel.advantage
            : gearKeywordRules.channel.advantage
          : 1;
        if (element && targetElement && beats(element, targetElement)) {
          // Channel lifts the wheel's advantage; a family effect may scale the bonus above 1; Anti-magic then cuts that bonus in half.
          const lifted = !!advantage || channel > 1;
          if (lifted) multiplier = Math.max(advantage?.multiplier ?? multiplier, channel);
          multiplier = 1 + (multiplier - 1) * scale;
          if (lifted && restriction === 'antiMagic' && !ignores(hero, 'antiMagic')) multiplier = 1 + (multiplier - 1) * restrictionRules.antiMagic;
          if (advantage && !quiet) note(id, 'advantage');
        }
        return multiplier;
      };
      // Anti-magic halves Magic; Power only turns elemental through an infused weapon.
      const magic = hero.member.damageStat === 'magic';
      const base = magic ? hero.member.magic * (ignores(hero, 'antiMagic') ? 1 : magicFactor) : hero.member.power;
      const physical = elemental && element ? 0 : magic ? 0 : base * (element ? infusionRules.physicalShare : 1);
      const elementalOf = (scale?: number, quiet?: boolean) =>
        elemental && element
          ? base * wheel(element, scale, quiet)
          : magic
            ? base * wheel(element, scale, quiet)
            : element
              ? (base * infusionRules.elementalShare + hero.member.power * infusionRules.bonusShare) * wheel(element, scale, quiet)
              : 0;
      const elementalPart = elementalOf();
      const critBonus = hero.member.abilities.reduce((sum, a) => sum + (a.kind === 'critBonus' ? a.chance : 0), 0);
      // A Duelist's crits hit harder in a fight against a lone enemy.
      const duel = enemies.length === 1 ? own(hero, 'singleEnemyCrit') : undefined;
      let crit = false;
      const onCrit = () => {
        crit = true;
        if (duel) note(id, 'duel');
        else if (critBonus > 0) note(id, 'crit');
      };
      // An Aimed strike makes the hero's next hit a sure crit; an Opener affix sharpens the first round of the fight.
      const opener = currentRound === 1 ? affixTotal(hero.member, 'firstRoundCrit') / 100 : 0;
      // A Predator's eye sharpens the hero's crits against the foes it names.
      const predator = affixTotal(hero.member, 'critVs', { tags }) / 100;
      const sure = critChance === undefined && sureCrits.delete(id);
      const chance = critChance ?? (sure ? 1 : hero.member.crit / 100 + critBonus + opener + predator + (attack?.critAdd ?? 0));
      // A Thief's crits with a Concealed weapon cut deeper.
      const concealedCrit = hero.member.concealed ? (own(hero, 'concealedCrit')?.multiplier ?? 1) : 1;
      const critMultiplier = (duel?.multiplier ?? rules.critMultiplier) * concealedCrit;
      const hit = roll(physical + elementalPart, chance, onCrit, critMultiplier);
      // Melee from the back row lands weaker; ranged and magic hits don't care.
      const reach = hero.row === 'back' && !hero.member.ranged && hero.member.damageStat === 'power' ? formationRules.backRowMelee : 1;
      const damage = hit * fortune * bonus * multiplier * (ctx.party ? ctx.party.multiplier : 1) * (attack?.multiplier ?? 1) * reach;
      if (!tally) return { damage, crit, allEnemies: attack?.allEnemies ?? false };
      // The share of the hit each source made (marginal: the hit without it alone), and what missed threats took off it.
      const shares: Share[] = [];
      let allEnemiesBy: FamilyEffectId | undefined;
      if (vs > 0) shares.push(...affixShares(hero.member, 'damageVs', 1 - 1 / (1 + vs / 100), { tags }));
      if (command > 0) {
        const commander = alive().find((h) => affixTotal(h.member, 'partyDamage') === command)!;
        shares.push(...affixShares(commander.member, 'partyDamage', 1 - 1 / (1 + command / 100)));
      }
      for (const change of changes ?? []) {
        let kept = 1 / change.multiplier;
        if (change.armourKept !== 1 && armourFactor > 0) kept *= armourFactorOf(armour, attack!.armourKept / change.armourKept) / armourFactor;
        if (change.advantageScale !== 1 && physical + elementalPart > 0) {
          kept *= (physical + elementalOf(attack!.advantageScale / change.advantageScale, true)) / (physical + elementalPart);
        }
        if (kept < 1) shares.push({ kind: 'family', id: change.owner, heroId: null, frac: 1 - kept });
        if (change.allEnemies) allEnemiesBy = change.owner;
      }
      // A crit's extra damage, split over the chance each source added.
      if (crit && !sure && critChance === undefined && chance > 0 && critMultiplier > 1) {
        const perChance = (1 - 1 / critMultiplier) / chance;
        shares.push(...affixShares(hero.member, 'firstRoundCrit', opener * perChance));
        shares.push(...affixShares(hero.member, 'critVs', predator * perChance, { tags }));
        for (const change of changes ?? []) {
          if (change.critAdd > 0) shares.push({ kind: 'family', id: change.owner, heroId: null, frac: change.critAdd * perChance });
        }
      }
      const weakened = hero.weakened;
      if (weakened > 0 && weakened < 1 && penaltyThreat.weakened) shares.push({ kind: 'threat', id: penaltyThreat.weakened, heroId: null, frac: 1 / weakened - 1 });
      if (weakenedAgainst < 1 && armourFactor > 0 && penaltyThreat.weakenedAgainst) {
        const unarmoured = armourFactorOf(target.def.armour ?? 0, attack?.armourKept ?? 1);
        if (unarmoured > armourFactor) shares.push({ kind: 'threat', id: penaltyThreat.weakenedAgainst, heroId: null, frac: unarmoured / armourFactor - 1 });
      }
      return { damage, crit, allEnemies: attack?.allEnemies ?? false, shares, allEnemiesBy };
    };
    /**
     * Fires the hero's special in this fight: the effect, its use spent, and a
     * note pushed to the encounter. False when the effect found no target, so
     * the use is kept.
     */
    const fireSpecial = (hero: HeroState, def: SpecialDef, opts: { target?: EnemyState; victim?: HeroState } = {}): boolean => {
      const id = hero.member.heroId;
      // A Focus lens makes the special hit, heal and land more: its shares, heals and chances grow (chances up to sure).
      const lens = 1 + affixTotal(hero.member, 'specialPower') / 100;
      const sure = (chance: number) => Math.min(1, chance * lens);
      const log = (extra: Partial<AbilityEffect> = {}) => {
        result.effects.push({ heroId: id, key: 'special', specialId: def.id, ...extra });
        events.push({ kind: 'special', hero: heroIndex(hero), specialId: def.id });
      };
      /** With a tally: the hit's shares, with the lens's part of a special's hit. */
      const lensShares = tally && lens > 1 ? affixShares(hero.member, 'specialPower', 1 - 1 / lens) : [];
      const withLens = (shares?: Share[]) => (shares && lensShares.length > 0 ? [...shares, ...lensShares] : shares);
      /** Heals for the special, credited to the hero and the lens. */
      const specialHeal = (target: HeroState, share: number) => {
        const healed = heal(target, share, result);
        if (!tally) return;
        tally.healBy(id, healed);
        creditAffixes(hero.member, 'specialPower', 'healing', healed * (1 - 1 / lens));
      };
      switch (def.effect.kind) {
        case 'allEnemies': {
          const foes = living();
          if (foes.length === 0) return false;
          for (const foe of foes) {
            const hit = normalHit(hero, foe, { elemental: def.effect.elemental, multiplier: def.effect.share * lens });
            hitEnemy(foe, id, hit.damage, withLens(hit.shares));
          }
          log({ count: foes.length });
          break;
        }
        case 'sureCrit':
          sureCrits.add(id);
          log();
          break;
        case 'multiHit': {
          let foe = opts.target ?? firstFoe();
          if (!foe) return false;
          for (let i = 0; i < def.effect.hits && foe; i++) {
            const hit = normalHit(hero, foe, { multiplier: def.effect.share * lens });
            hitEnemy(foe, id, hit.damage, withLens(hit.shares));
            if (foe.hp <= 0) foe = living()[0];
          }
          log({ count: def.effect.hits });
          break;
        }
        case 'damageOverTime': {
          const foe = opts.target ?? firstFoe();
          if (!foe) return false;
          // The damage is computed once, when applied.
          const hit = normalHit(hero, foe, { multiplier: def.effect.share * lens });
          ctx.dots.push({ heroId: id, enemy: foe, damage: hit.damage, rounds: def.effect.rounds, ...(tally ? { shares: withLens(hit.shares) } : {}) });
          log();
          break;
        }
        case 'strike': {
          const e = def.effect;
          const foe =
            e.target === 'boss'
              ? bossOf()
              : e.target === 'tags'
                ? living().find((x) => enemyTags(x.def).some((tag) => e.tags!.includes(tag)))
                : e.target === 'belowHp'
                  ? living().find((x) => x.hp < x.maxHp * e.belowPct!)
                  : opts.target ?? firstFoe();
          if (!foe || foe.hp <= 0) return false;
          if (e.missChance !== undefined && specialRng.chance(e.missChance)) {
            log({ missed: true });
            break;
          }
          const hit = normalHit(hero, foe, { multiplier: e.multiplier * lens });
          hitEnemy(foe, id, hit.damage, withLens(hit.shares));
          log();
          break;
        }
        case 'nextAttack':
          nextAttackMultiplier.set(id, def.effect.multiplier);
          log();
          break;
        case 'skipTurn': {
          const e = def.effect;
          const foes = (
            e.target === 'strongest'
              ? [living().length > 0 ? strongest(living()) : undefined]
              : e.target === 'one'
                ? [opts.target ?? firstFoe()]
                : e.target === 'boss'
                  ? [bossOf()]
                  : living()
          ).filter((foe): foe is EnemyState => !!foe && foe.hp > 0);
          if (foes.length === 0) return false;
          // The foes may shake it off: the use is spent either way.
          // On the clock this is an Interrupt: the foe's gauge restarts from 0.
          if (specialRng.chance(sure(e.chance)))
            foes.forEach((foe) => {
              // An Interrupt: the gauge restarts, and a wind-up it was telegraphing is cancelled.
              if (clockMode) {
                foe.windUp = null;
                foe.windUpName = null;
                restartGauge(foe);
                // Deep freeze is a frost special: the foes' gauges also pause.
                if (def.id === 'deepFreeze') foe.fx = withFreeze(foe.fx, currentTick + ticksOf(fightRules.clock.freezeSeconds));
              } else foe.staggered = true;
            });
          else break;
          log(e.target === 'all' ? { count: foes.length } : {});
          break;
        }
        case 'taunt':
          ctx.taunt = { heroId: id, rounds: def.effect.rounds, damageTaken: def.effect.damageTaken };
          log();
          break;
        case 'shieldWeakest':
          ctx.shield = { rounds: def.effect.rounds };
          log();
          break;
        case 'absorb': {
          const target =
            def.effect.target === 'self' || alive().length < 2
              ? hero
              : alive().filter((h) => h !== hero).reduce((low, h) => (h.hp / h.member.maxHp < low.hp / low.member.maxHp ? h : low));
          ctx.absorbs.set(target.member.heroId, def.effect.hits);
          log(def.effect.target === 'ally' && target !== hero ? { allyId: target.member.heroId } : {});
          break;
        }
        case 'dodge':
          ctx.dodges.set(id, { rounds: def.effect.rounds, share: def.effect.share, physicalOnly: def.effect.physicalOnly });
          log();
          break;
        case 'chainHits': {
          let foe = opts.target ?? firstFoe();
          if (!foe) return false;
          let landed = 0;
          for (let i = 0; i < def.effect.hits && foe; i++) {
            // Each hit rolls its chance; the first miss ends the chain.
            if (!specialRng.chance(sure(def.effect.chance))) break;
            const hit = normalHit(hero, foe, { multiplier: def.effect.share * lens });
            hitEnemy(foe, id, hit.damage, withLens(hit.shares));
            landed++;
            if (foe.hp <= 0) foe = living()[0];
          }
          log({ count: landed });
          break;
        }
        case 'lifesteal':
          ctx.lifesteal = { heroId: id, share: def.effect.share, rounds: def.effect.rounds };
          log();
          break;
        case 'partyDamageTaken':
          // Doesn't stack with itself: a recast refreshes it.
          ctx.bulwark = { amount: def.effect.amount, rounds: def.effect.rounds };
          log();
          break;
        case 'partyDodge':
          ctx.evasion = { chance: def.effect.chance, rounds: def.effect.rounds };
          log();
          break;
        case 'weaken': {
          const foe = opts.target ?? firstFoe();
          if (!foe) return false;
          ctx.hexes.set(foe, { amount: def.effect.amount, rounds: def.effect.rounds });
          log();
          break;
        }
        case 'slow': {
          const foe = opts.target ?? firstFoe();
          if (!foe) return false;
          // Clock mode only, like the other gauge effects; in round mode it does nothing.
          if (clockMode) foe.fx = withSlow(foe.fx, 1 - def.effect.amount, currentTick + ticksOf(def.effect.rounds * 4));
          log();
          break;
        }
        case 'steal': {
          const foe = opts.target ?? firstFoe();
          if (!foe) return false;
          const hit = normalHit(hero, foe, { multiplier: def.effect.share * lens });
          hitEnemy(foe, id, hit.damage, withLens(hit.shares));
          // Each enemy can be robbed once; a later Steal still hits.
          if (!ctx.robbed.has(foe)) {
            ctx.robbed.add(foe);
            const roll = specialRng.next();
            if (roll < stealRules.goldChance) {
              stolen.gold += stealRules.gold;
              events.push({ kind: 'stole', hero: heroIndex(hero), enemy: enemies.indexOf(foe), gold: stealRules.gold });
            } else if (roll < stealRules.goldChance + stealRules.consumableChance) {
              const itemId = stealRules.consumables[specialRng.int(0, stealRules.consumables.length - 1)];
              stolen.consumables.push(itemId);
              events.push({ kind: 'stole', hero: heroIndex(hero), enemy: enemies.indexOf(foe), gold: 0, itemId });
            } else events.push({ kind: 'specialFailed', hero: heroIndex(hero), specialId: def.id });
          } else events.push({ kind: 'specialFailed', hero: heroIndex(hero), specialId: def.id });
          log();
          break;
        }
        case 'counter':
          ctx.counters.set(id, { hits: def.effect.hits, share: def.effect.share });
          log();
          break;
        case 'heal': {
          const e = def.effect;
          const targets =
            e.target === 'self' ? [hero] : e.target === 'party' ? alive() : [alive().reduce((low, h) => (h.hp / h.member.maxHp < low.hp / low.member.maxHp ? h : low))];
          if (!targets.some((h) => h.hp < h.member.maxHp)) return false;
          targets.forEach((h) => specialHeal(h, e.pct * lens));
          log(e.target === 'weakest' ? { allyId: targets[0].member.heroId } : {});
          break;
        }
        case 'healOverTime':
          ctx.hot = { pct: def.effect.pct * lens, rounds: def.effect.rounds, heroId: id };
          log();
          break;
        case 'partyDamage':
          ctx.party = { multiplier: def.effect.multiplier, rounds: def.effect.rounds };
          // On the clock a rally also rouses: every ally's gauge leaps.
          if (clockMode) for (const ally of alive()) ally.gauge = Math.min(2, ally.gauge + fightRules.clock.rousePct);
          log();
          break;
        case 'removeEnemy': {
          const e = def.effect;
          // Never the boss.
          const foes = living().filter((foe) => !('effect' in foe.def));
          const foe = e.tags ? foes.find((x) => enemyTags(x.def).some((tag) => e.tags!.includes(tag))) : foes.length > 0 ? strongest(foes) : undefined;
          if (!foe) return false;
          // The foe may refuse: the use is spent either way.
          if (!specialRng.chance(sure(e.chance))) {
            events.push({ kind: 'specialFailed', hero: heroIndex(hero), specialId: def.id });
            break;
          }
          foe.hp = 0;
          if (tally) tallyHit(foe, id, 0, true);
          log();
          break;
        }
        case 'ally': {
          const foe = opts.target ?? firstFoe();
          if (!foe) return false;
          // The summon's damage is fixed at summoning, and never crits.
          const joined = summoned(hero, normalHit(hero, foe, { critChance: 0, multiplier: def.effect.share * lens }).damage, def.effect.rounds);
          ctx.summons.push({ heroId: id, ...joined, ...(tally ? { shares: withLens(joined.shares ?? []) } : {}) });
          log();
          break;
        }
        // Clock-mode gauge effects (doc section 2). In round mode they have no clock to act on.
        case 'actNow':
          if (clockMode) hero.gauge = Math.max(hero.gauge, 1);
          log();
          break;
        case 'haste':
          if (clockMode) hero.fx = withHaste(hero.fx, def.effect.mult, currentTick + ticksOf(def.effect.seconds));
          log();
          break;
        case 'rouse':
          if (clockMode) for (const ally of alive()) ally.gauge = Math.min(2, ally.gauge + def.effect.pct);
          log();
          break;
        case 'knockback':
        case 'freeze': {
          const e = def.effect;
          const foes = (
            e.target === 'strongest'
              ? [living().length > 0 ? strongest(living()) : undefined]
              : e.target === 'one'
                ? [opts.target ?? firstFoe()]
                : e.target === 'boss'
                  ? [bossOf()]
                  : living()
          ).filter((foe): foe is EnemyState => !!foe && foe.hp > 0);
          if (foes.length === 0) return false;
          if (!clockMode || !specialRng.chance(sure(e.chance))) break;
          if (e.kind === 'knockback') for (const foe of foes) foe.gauge = Math.max(0, foe.gauge - e.pct);
          else for (const foe of foes) foe.fx = withFreeze(foe.fx, currentTick + ticksOf(e.seconds));
          log(e.target === 'all' ? { count: foes.length } : {});
          break;
        }
      }
      // A special that fires goes on cooldown, even when its chance failed; per-run and after-fight specials keep their own bookkeeping.
      if (typeof def.uses === 'object') {
        ctx.readyAt.set(id, timeNow() + cooldownSecondsOf(def, hero));
        ctx.fired.add(id);
        if (rallyCooldownCut > 0) family.log('rally3', id);
      }
      if (def.uses === 'perExpedition') specialRunSpent.add(id);
      return true;
    };
    const heroesAttack = (attackers: HeroState[]) => {
      // Nobody is hurt while the heroes strike, so the conscious heroes hold for all of it.
      const conscious = alive();
      // The best buff of a conscious hero lifts everyone; buffs don't stack.
      let buffer: { h: HeroState; buff: Extract<Ability, { kind: 'partyDamageBuff' }> } | undefined;
      for (const hero of conscious) {
        const buff = own(hero, 'partyDamageBuff');
        if (buff && (!buffer || buff.multiplier > buffer.buff.multiplier)) buffer = { h: hero, buff };
      }
      if (buffer) note(buffer.h.member.heroId, 'buff');
      for (const hero of attackers) {
        // A story ally never acts: he has no attack and no clock.
        if (hero.member.ally) continue;
        // A row swap costs the hero this attack.
        if (hero.skipNext) {
          hero.skipNext = false;
          continue;
        }
        // A hero quicker than the fastest living enemy may land one second blow.
        const heroAttack = (second = false) => {
          let target = firstFoe();
          if (!target) return;
          const id = hero.member.heroId;
          if (target.hp <= 0) {
            target = firstFoe();
            if (!target) return;
          }
          const tags = enemyTags(target.def);
          const { damage: hit, crit, allEnemies, shares, allEnemiesBy } = normalHit(hero, target, { main: true });
          // Focus multiplies the hero's next attack.
          const focus = nextAttackMultiplier.get(id);
          if (focus !== undefined) nextAttackMultiplier.delete(id);
          const damage = hit * (focus ?? 1);
          // A family volley's blow on the other enemies is all its doing.
          const volley: Share[] | undefined = allEnemiesBy ? [{ kind: 'family', id: allEnemiesBy, heroId: null, frac: 1 }] : undefined;
          for (const foe of allEnemies ? enemies.filter((e) => e.hp > 0) : [target]) {
            hitEnemy(foe, id, damage, foe !== target && volley ? volley : shares);
          }
          attacked.add(id);
          if (clockMode) {
            // A water hit may chill the target: its gauge fills slower for a while.
            if (hero.member.weaponElement === 'water' && target.hp > 0 && rng.chance(fightRules.clock.chillChance))
              target.fx = withSlow(target.fx, fightRules.clock.slow.mult, currentTick + ticksOf(fightRules.clock.slow.seconds));
            // A strong Inspire rouses the party: every ally's gauge leaps.
            if (has(hero, 'inspire', tags) && isStrong(hero, 'inspire', tags))
              for (const ally of alive()) ally.gauge = Math.min(2, ally.gauge + fightRules.clock.rousePct);
          }
          if (hooks.onHit.length > 0 || hooks.onKill.length > 0) {
            const hit = {
              ...family,
              hero,
              target,
              tags,
              crit,
              damage,
              round: currentRound,
              elite: isElite(target),
              jump: (share: number) => {
                if (!hero.member.weaponElement) return null;
                const others = enemies.filter((e) => e.hp > 0 && e !== target);
                if (others.length === 0) return null;
                const second = others.find((e) => enemies.indexOf(e) > enemies.indexOf(target)) ?? others[0];
                const chained = normalHit(hero, second, { elemental: true, multiplier: share, critChance: 0 }).damage;
                hitEnemy(second, id, chained);
                return second;
              },
            };
            let wasStaggered = target.staggered;
            runHooks('onHit', hit, tally ? (owner) => {
              if (!wasStaggered && target.staggered) staggeredBy!.set(target, owner);
              wasStaggered = target.staggered;
            } : undefined);
            if (target.hp <= 0) runHooks('onKill', hit);
          }
          // A Bloodthirsty piece heals its wearer for every kill.
          const onKill = affixTotal(hero.member, 'healOnKill');
          if (onKill > 0 && target.hp <= 0) {
            const healed = heal(hero, onKill / 100, result);
            if (tally) {
              tally.healBy(id, healed);
              creditAffixes(hero.member, 'healOnKill', 'healing', healed);
            }
          }
          // A Venomous piece, or a family effect, may poison the hit's target: a share of the hit, ticking for three rounds.
          // An enemy carries at most a few Venomous poisons at a time: a proc past the cap refreshes the one closest to wearing off.
          const venom = affixTotal(hero.member, 'poisonOnHit');
          let poisons = false;
          /** With a tally: who made the hit poison, the Venomous affix or a family effect. */
          let poisonedBy: Share[] = [];
          if (venom > 0 || hooks.poisonChance.length > 0) {
            const roll = { ...family, hero, target, roll: rng.next(), affixChance: venom / 100, poisons: false };
            roll.poisons = roll.roll < roll.affixChance;
            if (tally && roll.poisons) poisonedBy = affixShares(hero.member, 'poisonOnHit', 1);
            runHooks('poisonChance', roll, tally ? (owner) => {
              if (roll.poisons && poisonedBy.length === 0) poisonedBy = [{ kind: 'family', id: owner, heroId: null, frac: 1 }];
            } : undefined);
            poisons = roll.poisons;
          }
          if (poisons) {
            const stacks = ctx.dots.filter((d) => d.enemy === target && d.source === 'venomous');
            let cap = familyEffectRules.venom.baseStacks;
            let share = familyEffectRules.venom.dotShare;
            if (hooks.poisonCap.length > 0) {
              const poisonCap = { ...family, hero, target, stacks: stacks.length, cap, share };
              let lastShare = share;
              let lastCap = cap;
              runHooks('poisonCap', poisonCap, tally ? (owner) => {
                // A poison past the base cap is all the raised cap's; a larger share, its part of each tick.
                if (poisonCap.cap > lastCap && stacks.length >= lastCap) {
                  poisonedBy = [{ kind: 'family', id: owner, heroId: null, frac: 1 }];
                } else if (poisonCap.share > lastShare) {
                  const kept = lastShare / poisonCap.share;
                  poisonedBy = [...poisonedBy.map((p) => ({ ...p, frac: p.frac * kept })), { kind: 'family', id: owner, heroId: null, frac: 1 - kept }];
                }
                lastShare = poisonCap.share;
                lastCap = poisonCap.cap;
              } : undefined);
              cap = poisonCap.cap;
              share = poisonCap.share;
            }
            const dotDamage = damage * share;
            if (stacks.length < cap) {
              ctx.dots.push({
                heroId: id,
                enemy: target,
                damage: dotDamage,
                rounds: familyEffectRules.venom.dotRounds,
                source: 'venomous',
                ...(tally ? { shares: poisonedBy } : {}),
              });
            } else {
              const lowest = stacks.reduce((low, d) => (d.rounds < low.rounds ? d : low));
              lowest.rounds = familyEffectRules.venom.dotRounds;
              lowest.damage = Math.max(lowest.damage, dotDamage);
            }
          }
          // Cleave splashes onto the next living enemy after the target.
          if (has(hero, 'cleave', tags)) {
            const splashTarget = enemies.slice(enemies.indexOf(target) + 1).find((e) => e.hp > 0);
            if (splashTarget) {
              const splash = damage * (isStrong(hero, 'cleave', tags) ? gearKeywordRules.strong.cleave.splash : gearKeywordRules.cleave.splash);
              hitEnemy(splashTarget, id, splash, shares);
            }
          }
          // Stagger makes the target lose its next attack, once at a time.
          if (
            has(hero, 'stagger', tags) &&
            target.hp > 0 &&
            !target.staggered &&
            rng.chance(isStrong(hero, 'stagger', tags) ? gearKeywordRules.strong.stagger.chance : gearKeywordRules.stagger.chance)
          ) {
            // On the clock the stagger is a knockback: the target's gauge loses half its fill, and a wind-up it is telegraphing is delayed.
            if (clockMode) {
              if (target.windUp !== null) target.windUp += fightRules.clock.windUpDelaySeconds;
              target.gauge = Math.max(0, target.gauge - fightRules.clock.staggerKnockback);
            } else target.staggered = true;
          }
          if (second) return;
          const living = enemies.filter((e) => e.hp > 0);
          const gap = living.length > 0 ? (roundSpeed.get(hero) ?? hero.member.speed) - Math.max(...living.map((e) => e.def.speed)) : 0;
          // Clock mode has no second-attack chance: more Speed already means more actions.
          if (!clockMode && gap > 0 && rng.chance(Math.min(rules.speed.secondAttackPerPoint * gap, rules.speed.max))) heroAttack(true);
        };
        heroAttack();
        if (hooks.afterAttack.length > 0 && !hero.out) {
          const after = { ...family, hero, round: currentRound, extra: false };
          let extraBy: FamilyEffectId | null = null;
          runHooks('afterAttack', after, tally ? (owner) => {
            if (after.extra && extraBy === null) extraBy = owner;
          } : undefined);
          if (after.extra) {
            // The extra blow is all the family effect's doing.
            const outer = hookOwner;
            if (tally) hookOwner = extraBy;
            heroAttack(true);
            hookOwner = outer;
          }
        }
      }
    };
    /** A protector takes a share of the hits aimed at the most hurt ally. */
    const shielded = (target: HeroState, amount: number) => {
      // A sweep can knock out the whole party before it reaches this hero.
      const living = alive();
      if (!living.includes(target)) return amount;
      const lowest = living.reduce((low, h) => (h.hp / h.member.maxHp < low.hp / low.member.maxHp ? h : low));
      if (lowest !== target) return amount;
      const protector = living.find((h) => h !== target && own(h, 'protect'));
      if (!protector) return amount;
      const moved = amount * own(protector, 'protect')!.share;
      note(protector.member.heroId, 'protect', { allyId: target.member.heroId });
      hurt(protector, moved, result);
      return amount - moved;
    };
    /** One enemy's attack: on its own gauge in clock mode, in the round's enemy phase otherwise. */
    /** The heroes an enemy may strike: a sweep takes all, a taunt its hero, a distraction spares the weakest. */
    const targetPool = (enemy: EnemyState) => {
      const boss: BossDef | null = isBoss || 'effect' in enemy.def ? (enemy.def as BossDef) : null;
      // A thrown charge sweeps the party like a boss's sweep (front-row rules don't apply to it).
      const sweeping = boss?.effect === 'sweep' || !!enemy.def.blast;
      // Nobody is hurt between these reads, so one pass over the conscious heroes serves.
      const living = alive();
      // While anyone stands in front, only the front row can be struck — unless the enemy reaches the back row.
      // A story ally stands behind the back row, but the wolves cornering him reach him all the same.
      const front = living.filter((h) => h.row === 'front');
      const inReach = !enemy.def.reachesBack && front.length > 0 ? front : living;
      const reachable = [...new Set([...inReach, ...living.filter((h) => h.member.ally)])];
      // A taunt pulls every single-target attack onto its hero; a distraction leaves the weakest ally alone.
      const taunting = ctx.taunt && living.find((h) => h.member.heroId === ctx.taunt!.heroId);
      const spared = ctx.shield && reachable.length > 1 ? reachable.reduce((low, h) => (h.hp / h.member.maxHp < low.hp / low.member.maxHp ? h : low)) : undefined;
      const pool = spared ? reachable.filter((h) => h !== spared) : reachable;
      const attackerTags = enemyTags(enemy.def);
      // A Dragon's gaze makes its wearer a less likely target.
      const threatOf = (h: HeroState) =>
        // A story ally carries his own target weight (storyRules.tamsinTargetWeight), no formation factor.
        h.member.ally
          ? h.member.threat
          : h.member.threat *
            (h.row === 'back' ? formationRules.backRowWeight : 1) *
            (1 - affixTotal(h.member, 'targetWeight') / 100) *
            (has(h, 'guard', attackerTags)
              ? isStrong(h, 'guard', attackerTags)
                ? gearKeywordRules.strong.guard.targetWeight
                : gearKeywordRules.guard.targetWeight
              : 1);
      return { sweeping, pool, taunting, threatOf };
    };
    /** Rolls the enemy's next target from the combat stream, with today's weights. */
    const rollTargets = (enemy: EnemyState, dice: Rng = rng): HeroState[] => {
      const { sweeping, pool, taunting, threatOf } = targetPool(enemy);
      // Zero-threat heroes can still be the only target left; then anyone will do.
      return sweeping ? pool : taunting ? [taunting] : pool.length ? [dice.weighted(pool, pool.some((h) => threatOf(h) > 0) ? threatOf : () => 1)] : [];
    };
    // Clock mode: an enemy commits its intent when its gauge restarts, from its own intent stream, so an
    // intent rolled by a player's interrupt never moves the combat rolls.
    const intentRngs = new Map<EnemyState, Rng>();
    const intentRngOf = (enemy: EnemyState) =>
      intentRngs.get(enemy) ?? intentRngs.set(enemy, createRng(`${seed}|intent|${enemies.indexOf(enemy)}`)).get(enemy)!;
    const rollIntent = (enemy: EnemyState): EnemyIntent => {
      if (targetPool(enemy).sweeping) return 'all';
      const hero = rollTargets(enemy, intentRngOf(enemy))[0];
      return hero ? { heroId: hero.member.heroId, row: hero.row, taunt: ctx.taunt?.heroId ?? null } : 'all';
    };
    /** The committed intent as targets, re-rolled when its hero fell, changed rows, or a taunt started since. */
    const resolveIntent = (enemy: EnemyState): HeroState[] | null => {
      const intent = enemy.intent;
      if (!intent) return null;
      const { pool } = targetPool(enemy);
      if (intent === 'all') return pool;
      const hero = alive().find((h) => h.member.heroId === intent.heroId);
      // Re-rolled when the target fell, changed rows, a taunt started, or they are no longer in the pool (a distraction spares them).
      if (!hero || !pool.includes(hero) || hero.row !== intent.row || (ctx.taunt?.heroId ?? null) !== intent.taunt) return null;
      return [hero];
    };
    /** The gauge restarts: intent is committed afresh (clock mode). */
    const restartGauge = (enemy: EnemyState) => {
      enemy.gauge = 0;
      if (clockMode) enemy.intent = enemy.hp > 0 ? rollIntent(enemy) : null;
    };

    /** An enemy's blow before the hero's defences: its damage, cut by a Hex, raised by an enrage and the beasts' threat. */
    const blowOf = (enemy: EnemyState) => {
      const boss: BossDef | null = isBoss || 'effect' in enemy.def ? (enemy.def as BossDef) : null;
      const enraged = boss?.effect === 'enrage' && enemy.hp < enemy.maxHp / 2;
      const beast = enemyTags(enemy.def).includes('beast');
      // A Hexed enemy deals less damage.
      const hex = ctx.hexes.get(enemy);
      return enemy.def.damage * (hex ? 1 - hex.amount : 1) * (enraged ? rules.enrageMultiplier : 1) * (beast ? beastDamage : 1);
    };
    /** The share of the blow each hero takes: a thrown charge's, a sweep's, or all of it. */
    const blowShareOf = (enemy: EnemyState, base: number) => {
      const boss: BossDef | null = isBoss || 'effect' in enemy.def ? (enemy.def as BossDef) : null;
      const blast = enemy.def.blast;
      return blast ? base * blast.share : boss?.effect === 'sweep' ? base * rules.sweepShare : base;
    };
    /**
     * An enemy's hit on a hero once it lands, from the rolled blow (already through the hero's elemental resists):
     * the Element threat, Armour or Resistance, Brace, the wearer's affixes, a taunt and a Bulwark.
     * `spendBrace` false only reads what Brace would do (the intent's preview).
     */
    const defended = (enemy: EnemyState, hero: HeroState, incoming: number, attackerTags: Tag[], spendBrace: boolean) => {
      const element = enemyElement(enemy.def);
      // The Element threat bites heroes without Resist.
      if (element !== undefined && element === elementThreat?.element && !hero.member.resists.includes(element)) {
        incoming *= elementalDamage;
      }
      // Power hits are blunted by Armour, Magic by Resistance.
      const { elementResist } = hero.member;
      const amulet = elementResist && elementResist.element === element ? elementResist.amount : 0;
      const defence = enemy.def.damageType === 'power' ? hero.member.armour : hero.member.resistance + amulet;
      let taken = (incoming * 100) / (100 + rules.defenseFactor * defence) / fortune;
      // Brace softens the first big hits of the fight (one, two when strong).
      const bracedSoFar = braced.get(hero.member.heroId) ?? 0;
      const braceHits = isStrong(hero, 'brace', attackerTags) ? gearKeywordRules.strong.brace.hits : 1;
      if (
        has(hero, 'brace', attackerTags) &&
        bracedSoFar < braceHits &&
        taken > gearKeywordRules.brace.above * hero.member.maxHp
      ) {
        if (spendBrace) braced.set(hero.member.heroId, bracedSoFar + 1);
        taken *= gearKeywordRules.brace.multiplier;
      }
      // The wearer's affixes blunt the hit: by the attacker's tags, its magic and its element.
      const from = affixTotal(hero.member, 'damageFrom', { tags: attackerTags });
      if (from > 0) taken *= 1 - from / 100;
      const spiritWard = enemy.def.damageType === 'magic' ? affixTotal(hero.member, 'magicDamageTaken') : 0;
      if (spiritWard > 0) taken *= 1 - spiritWard / 100;
      if (element !== undefined) {
        const ward = (1 - affixTotal(hero.member, 'warding', { element }) / 100) * (1 - affixTotal(hero.member, 'elementResistAll') / 100);
        if (ward < 1) taken *= ward;
      }
      // A taunting hero braces for the hits they draw.
      if (ctx.taunt?.heroId === hero.member.heroId) taken *= ctx.taunt.damageTaken;
      // A Bulwark cuts the damage the whole party takes; it stacks with the taunt's own cut.
      if (ctx.bulwark) taken *= 1 - ctx.bulwark.amount;
      return { taken, from, spiritWard };
    };
    /**
     * What the enemy's committed move will do, for the intent badge: no dice (no variance, crit or dodge), so an
     * average hit on each hero it aims at, after their defences, a ward that swallows it and the fight's shield.
     */
    const intentOf = (enemy: EnemyState): IntentPreview | null => {
      if (enemy.hp <= 0 || !enemy.intent) return null;
      if (enemy.bossEvent === 'toll') return { move: 'support', damageType: enemy.def.damageType, hits: [] };
      const move = moveOf(enemy.def, isBoss);
      const committed = resolveIntent(enemy);
      // A thrown charge lands on everyone standing; a stale target shows as it was committed (it re-rolls when it acts).
      const targets = enemy.def.blast
        ? alive()
        : (committed ?? (enemy.intent === 'all' ? targetPool(enemy).pool : alive().filter((h) => h.member.heroId === (enemy.intent as { heroId: string }).heroId)));
      const attackerTags = enemyTags(enemy.def);
      const share = blowShareOf(enemy, blowOf(enemy));
      const hits = targets.map((hero) => {
        if (enemy.staggered || (ctx.absorbs.get(hero.member.heroId) ?? 0) > 0) return { hero: heroIndex(hero), damage: 0 };
        const { taken } = defended(enemy, hero, share * elementFactor(hero, enemyElement(enemy.def)), attackerTags, false);
        const shield = fightShields?.get(hero.member.heroId) ?? 0;
        return { hero: heroIndex(hero), damage: Math.max(0, taken - shield) * (own(hero, 'damageTaken')?.multiplier ?? 1) };
      });
      return { move, damageType: enemy.def.damageType, hits };
    };

    const enemyAttack = (enemy: EnemyState, round: number, committed: HeroState[] | null = null) => {
        // A staggered enemy loses this attack.
        if (enemy.staggered) {
          enemy.staggered = false;
          const by = staggeredBy?.get(enemy);
          if (by) {
            tally!.credit('family', by, null, 'turns', 1);
            staggeredBy!.delete(enemy);
          }
          return;
        }
        const boss: BossDef | null = isBoss || 'effect' in enemy.def ? (enemy.def as BossDef) : null;
        const attackerTags = enemyTags(enemy.def);
        const beast = attackerTags.includes('beast');
        const base = blowOf(enemy);
        const sweeping = boss?.effect === 'sweep';
        // A blast charge is thrown: it hits every standing hero, committed intent or not.
        const blast = enemy.def.blast;
        const targets = blast ? alive() : committed ?? rollTargets(enemy);
        for (const hero of targets) {
          events.push({ kind: 'attack', enemy: enemies.indexOf(enemy), hero: heroIndex(hero) });
          // A Vanished hero dodges a share of power attacks (magic lands as usual).
          const vanish = ctx.dodges.get(hero.member.heroId);
          if (vanish && (!vanish.physicalOnly || enemy.def.damageType === 'power') && rng.chance(vanish.share)) {
            events.push({ kind: 'dodge', enemy: enemies.indexOf(enemy), hero: heroIndex(hero) });
            continue;
          }
          // The party's Evasion dodges a share of every attack, rolled per attack.
          if (ctx.evasion && rng.chance(ctx.evasion.chance)) {
            events.push({ kind: 'dodge', enemy: enemies.indexOf(enemy), hero: heroIndex(hero) });
            continue;
          }
          // Quick heroes slip out of the way.
          let evasion = hero.member.evasion;
          let evasionBy: FamilyEffectId | null = null;
          if (hooks.beforeDefend.length > 0) {
            const defend = { ...family, hero, attacker: enemy, evasion };
            runHooks('beforeDefend', defend, tally ? (owner) => {
              if (defend.evasion > evasion) evasionBy = owner;
            } : undefined);
            evasion = defend.evasion;
          }
          const dodgeDraw = rng.next();
          if (dodgeDraw < Math.min(evasion, rules.evasionCap) / 100) {
            events.push({ kind: 'dodge', enemy: enemies.indexOf(enemy), hero: heroIndex(hero) });
            // A dodge only the family's evasion made keeps the whole hit off, as it would have landed before its roll.
            if (tally && evasionBy && dodgeDraw >= Math.min(hero.member.evasion, rules.evasionCap) / 100) {
              const defence = enemy.def.damageType === 'power' ? hero.member.armour : hero.member.resistance;
              const estimate =
                ((sweeping ? base * rules.sweepShare : base) * elementFactor(hero, enemyElement(enemy.def)) * 100) / (100 + rules.defenseFactor * defence) / fortune;
              tally.credit('family', evasionBy, null, 'prevented', estimate);
            }
            if (hooks.onDodge.length === 0) continue;
            const dodge = {
              ...family,
              hero,
              attacker: enemy,
              counter: (share: number) => {
                if (enemy.hp <= 0 || hero.out) return;
                const back = normalHit(hero, enemy, { multiplier: share }).damage;
                hitEnemy(enemy, hero.member.heroId, back, undefined, true, { indirect: true });
              },
            };
            runHooks('onDodge', dodge);
            continue;
          }
          // Parry turns a physical hit away entirely.
          if (
            enemy.def.damageType === 'power' &&
            has(hero, 'parry', attackerTags) &&
            rng.chance(isStrong(hero, 'parry', attackerTags) ? gearKeywordRules.strong.parry.chance : gearKeywordRules.parry.chance)
          ) {
            continue;
          }
          const element = enemyElement(enemy.def);
          // A Steady head shrugs off some of the crushing blows.
          const steady = 1 - affixTotal(hero.member, 'critTaken') / 100;
          const incoming = roll(blowShareOf(enemy, base), rules.enemyCritChance * steady) * elementFactor(hero, element);
          const landing = defended(enemy, hero, incoming, attackerTags, true);
          let taken = landing.taken;
          const { from, spiritWard } = landing;
          // A water hit may chill the hero: their gauge fills slower for a while.
          if (clockMode && element === 'water' && rng.chance(fightRules.clock.chillChance))
            hero.fx = withSlow(hero.fx, fightRules.clock.slow.mult, currentTick + ticksOf(fightRules.clock.slow.seconds));
          // A Mana shield or Ward swallows the whole hit.
          const absorbed = ctx.absorbs.get(hero.member.heroId);
          if (absorbed !== undefined) {
            if (absorbed <= 1) ctx.absorbs.delete(hero.member.heroId);
            else ctx.absorbs.set(hero.member.heroId, absorbed - 1);
            continue;
          }
          const standing = alive();
          if (hooks.incoming.length > 0 && standing.length > 0) {
            /** What a hook passed on to another hero (a guard): moved, not kept off. */
            let moved = 0;
            const incoming: Incoming = {
              ...family,
              hero,
              attacker: enemy,
              tags: attackerTags,
              element,
              damage: taken,
              absorbed: false,
              front: frontOf(standing),
              weakest: standing.reduce((low, h) => (h.hp / h.member.maxHp < low.hp / low.member.maxHp ? h : low)),
              hurt: (other, amount) => {
                moved += amount;
                // What the hurt hero's specials do in answer isn't the hook's doing.
                const outer = hookOwner;
                hookOwner = null;
                hurt(other, amount, result);
                hookOwner = outer;
              },
            };
            if (tally) {
              const outer = hookOwner;
              for (let i = 0; i < hooks.incoming.length; i++) {
                const before = incoming.damage;
                moved = 0;
                hookOwner = hookOwners.incoming[i];
                hooks.incoming[i](incoming);
                tally.credit('family', hookOwner, null, 'prevented', before - (incoming.absorbed ? 0 : incoming.damage) - moved);
                if (incoming.absorbed) break;
              }
              hookOwner = outer;
            } else {
              for (const hook of hooks.incoming) {
                hook(incoming);
                if (incoming.absorbed) break;
              }
            }
            if (incoming.absorbed) continue;
            taken = incoming.damage;
          }
          if (tally) {
            // What the hit would have been without each defence of the hero's, and what missed threats added to it.
            const without = (factor: number) => (factor > 0 && factor < 1 ? taken * (1 / factor - 1) : 0);
            if (from > 0) creditAffixes(hero.member, 'damageFrom', 'prevented', without(1 - from / 100), { tags: attackerTags });
            if (spiritWard > 0) creditAffixes(hero.member, 'magicDamageTaken', 'prevented', without(1 - spiritWard / 100));
            if (element !== undefined) {
              creditAffixes(hero.member, 'warding', 'prevented', without(1 - affixTotal(hero.member, 'warding', { element }) / 100), { element });
              creditAffixes(hero.member, 'elementResistAll', 'prevented', without(1 - affixTotal(hero.member, 'elementResistAll') / 100));
            }
            if (beast && beastDamage > 1) tally.threat(penaltyThreat.enemyDamage, 'taken', taken * (1 - 1 / beastDamage));
            const elemental = elementalDamage;
            if (element !== undefined && element === elementThreat?.element && !hero.member.resists.includes(element) && elemental > 1) {
              tally.threat(penaltyThreat.elementalDamage, 'taken', taken * (1 - 1 / elemental));
            }
          }
          const landed = shielded(hero, taken);
          hurt(hero, landed, result);
          if (hooks.afterTaken.length > 0 && landed > 0) {
            const after = {
              ...family,
              hero,
              attacker: enemy,
              element,
              taken: landed,
              reflect: (amount: number) => hitEnemy(enemy, hero.member.heroId, amount, undefined, true, { indirect: true }),
            };
            runHooks('afterTaken', after);
          }
          // A Riposte answers the hit with a strike of its own.
          const counter = ctx.counters.get(hero.member.heroId);
          if (counter && !hero.out) {
            const back = normalHit(hero, enemy, { multiplier: counter.share });
            hitEnemy(enemy, hero.member.heroId, back.damage, back.shares, true, { indirect: true });
            if (--counter.hits <= 0) ctx.counters.delete(hero.member.heroId);
          }
        }
    };
    const enemiesAttack = (round: number) => {
      if (surprised && round === 1) {
        result.effects.push({ heroId: surprised.heroId, key: 'family', familyEffect: surprised.effect });
        tally?.credit('family', surprised.effect, null, 'turns', living().length);
        return;
      }
      for (const enemy of enemies.filter((e) => e.hp > 0)) enemyAttack(enemy, round);
      // The attack phase counts a taunt's, a distraction's and a Vanish's rounds down.
      if (ctx.taunt && --ctx.taunt.rounds <= 0) ctx.taunt = null;
      if (ctx.shield && --ctx.shield.rounds <= 0) ctx.shield = null;
      if (ctx.bulwark && --ctx.bulwark.rounds <= 0) ctx.bulwark = null;
      if (ctx.evasion && --ctx.evasion.rounds <= 0) ctx.evasion = null;
      if (ctx.lifesteal && --ctx.lifesteal.rounds <= 0) ctx.lifesteal = null;
      for (const [foe, hex] of ctx.hexes) {
        if (--hex.rounds <= 0 || foe.hp <= 0) ctx.hexes.delete(foe);
      }
      ctx.dodges = new Map([...ctx.dodges].filter(([, left]) => left.rounds > 1).map(([id, left]) => [id, { ...left, rounds: left.rounds - 1 }]));
    };

    const maxRounds = rules.maxRounds;
    /** The round now playing; the Opener's crit lift reads it. */
    let currentRound = 0;
    /** The tick now playing on the clock (clock mode). */
    let currentTick = 0;
    /**
     * Plays the hero's consumable now — their slot's, or the Alchemist's second
     * potion when the slot is empty; a revival draught needs a fallen ally, the
     * first one by default.
     */
    const playConsumable = (hero: HeroState, target?: TargetRef) => {
      // The consumable slot first; the Alchemist's potion slot when it's spent.
      const slot =
        hero.member.consumable && hero.consumableCharges > 0
          ? { item: hero.member.consumable, potionSlot: false }
          : hero.potionLeft && hero.member.potion
            ? { item: hero.member.potion, potionSlot: true }
            : null;
      if (!slot || hero.out) return;
      const item = slot.item;
      const id = hero.member.heroId;
      const elixir = item.elixir;
      if (item.heal !== undefined) {
        const healed = heal(hero, item.heal * potionFactor(hero), result);
        result.consumed.push(id);
        if (tally) creditPotion(hero, item.id, healed, result);
      } else if (elixir?.kind === 'firebomb') {
        const bomb: Share[] = [{ kind: 'consumable', id: item.id, heroId: id, frac: 1 }];
        for (const enemy of living()) {
          hitEnemy(enemy, id, Math.round(elixir.damage * TIER_SCALE[dungeon.tier - 1] * weaponMultiplier('fire', enemyElement(enemy.def))), bomb, true, { element: 'fire' });
        }
      } else if (elixir?.kind === 'consecrate') {
        // Holy water: consecrates the fight, scalds the undead and spirits, and finishes every waiting mound at once.
        consecrated = true;
        const water: Share[] = [{ kind: 'consumable', id: item.id, heroId: id, frac: 1 }];
        for (const enemy of living()) {
          const tags = enemyTags(enemy.def);
          if (!tags.includes('undead') && !tags.includes('spirit')) continue;
          hitEnemy(enemy, id, Math.round(elixir.damage * TIER_SCALE[dungeon.tier - 1] * weaponMultiplier('fire', enemyElement(enemy.def))), water, true, { element: 'fire' });
        }
        for (const enemy of enemies) {
          if (enemy.mound === null) continue;
          enemy.mound = null;
          downed.add(enemy);
          events.push({ kind: 'finished', enemy: enemies.indexOf(enemy), how: 'consecrated' });
        }
      } else if (elixir?.kind === 'smokeBomb') {
        // On the clock every enemy's gauge restarts from 0 (an Interrupt), cancelling any wind-up.
        for (const enemy of living()) {
          if (clockMode) {
            enemy.windUp = null;
            enemy.windUpName = null;
            restartGauge(enemy);
          } else enemy.staggered = true;
        }
      } else if (elixir?.kind === 'revive') {
        const chosen = target?.side === 'hero' ? heroes[target.index] : undefined;
        const victim = chosen?.out ? chosen : heroes.find((h) => h.out);
        if (!victim) return;
        victim.hp = Math.max(1, Math.round(elixir.hp * victim.member.maxHp));
        victim.out = false;
        events.push({ kind: 'revive', hero: heroIndex(victim) });
      } else if (elixir?.kind === 'stat') {
        hero.member = { ...hero.member, [elixir.stat]: Math.round(hero.member[elixir.stat] * elixir.multiplier) };
      } else if (elixir?.kind === 'speed') {
        // On the clock, Quicksilver is haste for the rest of the fight.
        if (clockMode) hero.fx = withHaste(hero.fx, fightRules.clock.quicksilverHaste, Number.MAX_SAFE_INTEGER);
        else hero.member = { ...hero.member, speed: hero.member.speed + elixir.add };
      } else if (elixir?.kind === 'crit') {
        hero.member = { ...hero.member, crit: hero.member.crit + elixir.add };
      } else if (elixir?.kind === 'oil') {
        hero.member = { ...hero.member, weaponElement: elixir.element };
      } else {
        return;
      }
      if (slot.potionSlot) {
        hero.potionLeft = false;
        potionsDrunk.push(id);
        result.effects.push({ heroId: id, key: 'secondPotion' });
      } else {
        hero.consumableCharges--;
      }
      result.effects.push({ heroId: id, key: 'consumable', itemId: item.id });
      events.push({ kind: 'consumable', hero: heroIndex(hero), itemId: item.id });
    };
    /** Whether the hero's special can be played now: conscious, with its use or cooldown up. */
    const playable = (hero: HeroState) => {
      const def = specialOf(hero);
      return !!def && !hero.out && hasUseLeft(hero, def);
    };
    const ACTION_ORDER: Record<PlayerAction['kind'], number> = { row: 0, focus: 1, consumable: 2, special: 3 };
    const heroOf = (action: PlayerAction) => ('heroId' in action ? heroes.findIndex((h) => h.member.heroId === action.heroId) : -1);
    /** The round's player actions, in a fixed order: rows, focus, consumables, specials; heroes in party order. */
    const applyActions = (actions: PlayerAction[]) => {
      const ordered = actions
        .map((action, i) => ({ action, i }))
        .sort((a, b) => ACTION_ORDER[a.action.kind] - ACTION_ORDER[b.action.kind] || heroOf(a.action) - heroOf(b.action) || a.i - b.i);
      for (const { action } of ordered) {
        if (action.kind === 'focus') {
          const enemy = action.enemy === null ? null : enemies[action.enemy];
          if (enemy === null || (enemy && enemy.hp > 0)) {
            focused = enemy;
            events.push({ kind: 'focus', enemy: action.enemy });
          }
          continue;
        }
        const hero = heroes.find((h) => h.member.heroId === action.heroId);
        if (!hero) continue;
        if (action.kind === 'row') {
          if (hero.row === action.row) continue;
          hero.row = action.row;
          // Clock mode: a row swap resets the mover's gauge; a downed hero moves free.
          if (clockMode) {
            if (!hero.out) hero.gauge = 0;
          } else {
            hero.skipNext = !hero.out;
          }
          events.push({ kind: 'row', hero: heroIndex(hero), row: action.row });
        } else {
          acting = true;
          try {
            if (action.kind === 'consumable') playConsumable(hero, action.target);
            else if (playable(hero)) {
              const target = action.target?.side === 'enemy' ? enemies[action.target.index] : undefined;
              const chosen = action.target?.side === 'hero' ? heroes[action.target.index] : undefined;
              fireSpecial(hero, specialOf(hero)!, {
                ...(target && target.hp > 0 ? { target } : {}),
                victim: chosen?.out ? chosen : heroes.find((h) => h.out),
              });
            }
          } finally {
            acting = false;
          }
        }
      }
    };
    /** Uses left: only a once-per-run special can run out; cooldown specials always show ready when they are. */
    const usesLeft = (hero: HeroState) => {
      const def = specialOf(hero);
      if (!def) return 0;
      if (def.uses === 'perExpedition') return specialRunSpent.has(hero.member.heroId) ? 0 : 1;
      return def.uses === 'afterFight' ? 0 : 1;
    };
    const cooldownLeft = (hero: HeroState) => {
      const def = specialOf(hero);
      if (!def || typeof def.uses !== 'object') return 0;
      return Math.max(0, (ctx.readyAt.get(hero.member.heroId) ?? 0) - timeNow());
    };
    const cooldownTotal = (hero: HeroState) => {
      const def = specialOf(hero);
      if (!def || typeof def.uses !== 'object') return 0;
      // Before a heal's first use the total shown is its ready wait; otherwise the full cooldown.
      return ctx.fired.has(hero.member.heroId) || !def.uses.ready ? cooldownSecondsOf(def, hero) : readySecondsOf(def);
    };
    /** The hero's timed special buffs standing now, with seconds left (round-counted effects run 4 s per round). */
    const statusOf = (hero: HeroState): { key: string; seconds: number }[] => {
      const id = hero.member.heroId;
      const out: { key: string; seconds: number }[] = [];
      if (ctx.taunt?.heroId === id) out.push({ key: 'taunt', seconds: ctx.taunt.rounds * 4 });
      const vanish = ctx.dodges.get(id);
      if (vanish) out.push({ key: 'vanish', seconds: vanish.rounds * 4 });
      if ((ctx.absorbs.get(id) ?? 0) > 0) out.push({ key: 'absorb', seconds: 0 });
      if (ctx.counters.has(id)) out.push({ key: 'riposte', seconds: 0 });
      if (ctx.lifesteal?.heroId === id) out.push({ key: 'lifesteal', seconds: ctx.lifesteal.rounds * 4 });
      if (ctx.bulwark) out.push({ key: 'bulwark', seconds: ctx.bulwark.rounds * 4 });
      if (ctx.evasion) out.push({ key: 'evasion', seconds: ctx.evasion.rounds * 4 });
      if (ctx.shield) out.push({ key: 'shield', seconds: ctx.shield.rounds * 4 });
      return out;
    };
    /** The enemy's timed special debuffs standing now: Hex's cut, and Cripple's slow on the clock. */
    const enemyStatusOf = (enemy: EnemyState): { key: string; seconds: number }[] => {
      const out: { key: string; seconds: number }[] = [];
      const hex = ctx.hexes.get(enemy);
      if (hex) out.push({ key: 'hex', seconds: hex.rounds * 4 });
      const slow = slowAt(enemy.fx, currentTick);
      if (slow !== null) out.push({ key: 'slow', seconds: Math.max(0, (enemy.fx.slow!.until - currentTick) * fightRules.tickMs) / 1000 });
      return out;
    };
    live = { enemies, isBoss, focused: () => focused, round: () => currentRound, playable, usesLeft, cooldownLeft, cooldownTotal, statusOf, enemyStatusOf, intentOf };
    // Raised enemies join with the family effects that scale summons; their damage multiplies their own.
    const raisedAllies = allies.map((ally) => {
      const hero = heroes.find((h) => h.member.heroId === ally.heroId)!;
      const joined = summoned(hero, ally.damage, null);
      return { ...ally, damage: joined.damage, shares: joined.shares };
    });
    if (hooks.fightReady.length > 0) {
      const ready = {
        ...family,
        enemies,
        isBoss,
        summon: (hero: HeroState, share: number, rounds: number) => {
          const foe = living()[0];
          if (!foe) return false;
          ctx.summons.push({ heroId: hero.member.heroId, ...summoned(hero, normalHit(hero, foe, { critChance: 0, multiplier: share }).damage, rounds), ...ownShare() });
          return true;
        },
        tame: (hero: HeroState, enemy: EnemyState) => {
          enemy.hp = 0;
          ctx.summons.push({ heroId: hero.member.heroId, ...summoned(hero, enemy.def.damage, null), ...ownShare() });
        },
      };
      /** A family's own summon fights wholly for it. */
      const ownShare = (): { shares?: Share[] } => (tally && hookOwner ? { shares: [{ kind: 'family', id: hookOwner, heroId: null, frac: 1 }] } : {});
      runHooks('fightReady', ready);
    }
    /**
     * Clock mode: the fight advances one tick at a time. Every standing actor
     * fills its own gauge by its Speed's action time and acts when full; the
     * overflow is kept and breaks ties (then heroes before enemies, then index).
     */
    let roared = false;
    const clockFight = function* (): FightRun {
      const tickMs = fightRules.tickMs;
      const maxTicks = (fightRules.maxSeconds * 1000) / tickMs;
      const roundTicks = Math.round(fightRules.roundMs / tickMs);
      try {
        for (let tick = 1; tick <= maxTicks; tick++) {
          announceDowns();
          applyActions(yield);
          result.rounds = Math.ceil((tick * tickMs) / fightRules.roundMs);
          currentRound = result.rounds;
          currentTick = tick;
          // Lasting effects land every round (4 s), as in round mode.
          if (tick % roundTicks === 0) {
            for (const dot of ctx.dots) {
              if (dot.enemy.hp <= 0) continue;
              hitEnemy(dot.enemy, dot.heroId, dot.damage, dot.shares, true, { indirect: true });
              dot.rounds--;
            }
            ctx.dots = ctx.dots.filter((dot) => dot.rounds > 0 && dot.enemy.hp > 0);
            if (ctx.hot) {
              alive().forEach((h) => {
                const healed = heal(h, ctx.hot!.pct, result);
                tally?.healBy(ctx.hot!.heroId, healed);
              });
              ctx.hot.rounds--;
              if (ctx.hot.rounds <= 0) ctx.hot = null;
            }
            if (ctx.party && --ctx.party.rounds < 0) ctx.party = null;
            // Taunt, distraction, Vanish, the new buffs and summons count down in seconds like the rest (1 round = 4 s).
            if (ctx.taunt && --ctx.taunt.rounds <= 0) ctx.taunt = null;
            if (ctx.shield && --ctx.shield.rounds <= 0) ctx.shield = null;
            if (ctx.bulwark && --ctx.bulwark.rounds <= 0) ctx.bulwark = null;
            if (ctx.evasion && --ctx.evasion.rounds <= 0) ctx.evasion = null;
            if (ctx.lifesteal && --ctx.lifesteal.rounds <= 0) ctx.lifesteal = null;
            for (const [foe, hex] of ctx.hexes) {
              if (--hex.rounds <= 0 || foe.hp <= 0) ctx.hexes.delete(foe);
            }
            ctx.dodges = new Map([...ctx.dodges].filter(([, left]) => left.rounds > 1).map(([id, left]) => [id, { ...left, rounds: left.rounds - 1 }]));
            ctx.summons = ctx.summons
              .map((summon) => (summon.rounds === null ? summon : { ...summon, rounds: summon.rounds - 1 }))
              .filter((summon) => summon.rounds === null || summon.rounds > 0);
          }
          // A winding-up enemy telegraphs instead of filling; the blow lands when the wind-up ends. Freeze holds it.
          for (const enemy of enemies) {
            if (enemy.hp <= 0 || enemy.windUp === null) continue;
            if (frozenAt(enemy.fx, tick)) continue;
            enemy.windUp -= tickMs / 1000;
            if (enemy.windUp > 1e-9) continue;
            enemy.windUp = null;
            // A boss-event wind-up (the Toll) lands as an event, not a blow.
            const toll = enemy.bossEvent === 'toll';
            enemy.bossEvent = null;
            if (toll) landToll(enemy);
            else enemyAttack(enemy, currentRound, resolveIntent(enemy));
            restartGauge(enemy);
            if (allGone()) {
              result.cleared = true;
              return;
            }
            if (!fightersAlive()) return;
          }
          // A waiting mound's timer runs on the clock; at 0 it rises.
          for (const enemy of enemies) {
            if (enemy.mound === null) continue;
            enemy.mound -= tickMs / 1000;
            if (enemy.mound > 1e-9) continue;
            rise(enemy);
          }
          // A roaring boss, the first time it drops below its threshold: every hero's gauge restarts.
          const roarer = bossOf();
          if (roarer && !roared && roarer.hp > 0 && bossClockRules.roar.bosses.includes(roarer.def.id) && roarer.hp < roarer.maxHp * bossClockRules.roar.atHpShare) {
            roared = true;
            for (const hero of alive()) hero.gauge = 0;
            events.push({ kind: 'roar', enemy: enemies.indexOf(roarer) });
          }
          // A boss event, the first time the boss crosses each of its HP shares.
          checkBossEvents(false);
          for (const hero of alive()) {
            // A story ally has no clock: his gauge never fills.
            if (hero.member.ally) {
              hero.gauge = 0;
              continue;
            }
            // Fleet-footed: haste while in the back row.
            const rowHaste = hero.member.abilities.find((a) => a.kind === 'backRowHaste');
            const extra = rowHaste && hero.row === 'back' ? rowHaste.multiplier : 1;
            hero.gauge = Math.min(2, hero.gauge + clockFillPerTick(hero.member.speed, 'hero', hero.fx, tick, extra));
          }
          for (const enemy of enemies) {
            if (enemy.hp <= 0 || enemy.windUp !== null) continue;
            // An enraged boss (below half HP) hastes.
            const bossDef = isBoss || 'effect' in enemy.def ? (enemy.def as BossDef) : null;
            if (bossDef?.effect === 'enrage' && enemy.hp < enemy.maxHp / 2 && !enemy.fx.haste)
              enemy.fx = withHaste(enemy.fx, bossClockRules.enrageHaste, Number.MAX_SAFE_INTEGER);
            enemy.gauge = Math.min(2, enemy.gauge + clockFillPerTick(clockSpeedOf(enemy.def, dungeon.tier, isBoss), 'enemy', enemy.fx, tick));
          }
          const full = [
            ...alive().map((h) => ({ side: 'hero' as const, actor: h as HeroState | EnemyState, i: heroes.indexOf(h), over: h.gauge - 1 })),
            ...enemies.filter((e) => e.hp > 0).map((e) => ({ side: 'enemy' as const, actor: e as HeroState | EnemyState, i: enemies.indexOf(e), over: e.gauge - 1 })),
          ]
            .filter((a) => a.over >= 0)
            .sort((a, b) => b.over - a.over || (a.side === b.side ? a.i - b.i : a.side === 'hero' ? -1 : 1));
          for (const actor of full) {
            if (actor.side === 'hero') {
              const hero = actor.actor as HeroState;
              // A story ally has no clock: his gauge never fills past acting.
              if (hero.member.ally) {
                hero.gauge = 0;
                continue;
              }
              if (hero.out || hero.gauge < 1) continue;
              // Nothing to hit while only mounds wait: the hero holds their gauge full and doesn't waste the action.
              if (living().length > 0) {
                hero.gauge -= 1;
                heroesAttack([hero]);
                // Summons and raised allies strike on their owner's action.
                for (const ally of [...raisedAllies, ...ctx.summons]) {
                  if (ally.heroId !== hero.member.heroId) continue;
                  const target = enemies.find((e) => e.hp > 0);
                  if (!target) break;
                  if ('tag' in ally) hitEnemy(target, ally.heroId, ally.def.damage * ally.damage, ally.shares, false);
                  else hitEnemy(target, ally.heroId, ally.damage, ally.shares, false);
                }
              }
            } else {
              const enemy = actor.actor as EnemyState;
              if (enemy.hp <= 0 || enemy.gauge < 1 || enemy.windUp !== null) continue;
              if (isBigHit(enemy.def, isBoss)) {
                // A big hit telegraphs: the gauge empties and the blow lands on the committed target after the wind-up.
                enemy.windUp = fightRules.clock.windUpSeconds;
                enemy.windUpName = windUpNameOf(enemy.def, isBoss);
                events.push({ kind: 'windUp', enemy: enemies.indexOf(enemy), name: enemy.windUpName });
                enemy.gauge = 0;
              } else {
                enemyAttack(enemy, currentRound, resolveIntent(enemy));
                restartGauge(enemy);
              }
            }
            if (allGone()) {
              result.cleared = true;
              return;
            }
            if (!fightersAlive()) return;
          }
        }
      } finally {
        announceDowns();
        fightShields = null;
      }
    };

    // On the clock the fight opens on the gauges: everyone at 0, then the
    // first-strike effects fill theirs. An ambush fills the enemies' (Darkness
    // missed); a turned ambush (Watch 2) fills the party's halfway instead.
    if (clockMode) {
      const start = fightRules.clock.headStart;
      const firstStruck = new Set(alive().filter((h) => has(h, 'reach', anyTags)));
      for (const hero of alive()) {
        let gauge = 0;
        if (firstStruck.has(hero)) gauge = isStrong(hero, 'reach', anyTags) ? start.strongReach : start.firstStrike;
        // Volley 1 lets the first ranged hero loose first; Watch 3 the first hero left.
        if (gauge < 1 && (families.volley ?? 0) >= 1 && hero.member.ranged) gauge = start.firstStrike;
        else if (gauge < 1 && (families.watch ?? 0) >= 3) gauge = start.firstStrike;
        // Watch 1 and Far sight are partial head starts.
        if ((families.watch ?? 0) >= 1) gauge = Math.max(gauge, start.watch);
        if (affixTotal(hero.member, 'firstRoundSpeed') > 0) gauge = Math.max(gauge, start.farSight);
        hero.gauge = ambush ? 0 : surprised ? start.turnedAmbush : gauge;
        // Patient: the first hit of the fight is stronger.
        const patient = hero.member.abilities.find((a) => a.kind === 'patient');
        if (patient) nextAttackMultiplier.set(hero.member.heroId, patient.damageMultiplier);
      }
      for (const enemy of enemies) if (enemy.hp > 0) enemy.gauge = ambush ? start.ambush : 0;
      // Timed gauge effects start fresh each fight; underwater slows the party all fight long.
      for (const hero of alive()) {
        hero.fx = emptyFx();
        if (underwater) hero.fx = withSlow(hero.fx, fightRules.clock.underwaterSlow, Number.MAX_SAFE_INTEGER);
      }
      // A boss's allies catch its speed aura all fight.
      if (isBoss) for (const enemy of enemies) if (enemy.hp > 0 && enemy !== bossOf()) enemy.fx = withHaste(enemy.fx, bossClockRules.auraHaste, Number.MAX_SAFE_INTEGER);
      // On the clock every enemy commits its intent as its gauge starts.
      for (const enemy of enemies) if (enemy.hp > 0) enemy.intent = rollIntent(enemy);
      // A turned ambush: the enemies start at 0, and the effect is logged as in round mode.
      if (surprised) {
        result.effects.push({ heroId: surprised.heroId, key: 'family', familyEffect: surprised.effect });
        tally?.credit('family', surprised.effect, null, 'turns', alive().length);
      }
      yield* clockFight();
      return;
    }
    try {
      for (let round = 1; round <= maxRounds; round++) {
        announceDowns();
        applyActions(yield);
        result.rounds = round;
        currentRound = round;
        // A waiting mound rises at the start of the next round; a boss event lands here too.
        for (const enemy of enemies) {
          if (enemy.mound === null) continue;
          if (--enemy.mound <= 0) rise(enemy);
        }
        checkBossEvents(true);
        // A special's lasting effects: poison wears, regrowth heals, rally's rounds count down.
        for (const dot of ctx.dots) {
          if (dot.enemy.hp <= 0) continue;
          hitEnemy(dot.enemy, dot.heroId, dot.damage, dot.shares, true, { indirect: true });
          dot.rounds--;
        }
        ctx.dots = ctx.dots.filter((dot) => dot.rounds > 0 && dot.enemy.hp > 0);
        if (ctx.hot) {
          alive().forEach((h) => {
            const healed = heal(h, ctx.hot!.pct, result);
            tally?.healBy(ctx.hot!.heroId, healed);
          });
          ctx.hot.rounds--;
          if (ctx.hot.rounds <= 0) ctx.hot = null;
        }
        // The round it fires in is past, so the multiplier counts down from the next round.
        if (ctx.party && --ctx.party.rounds < 0) ctx.party = null;
        // An exposed fight gives the enemies the first strike; after that it plays like any fight.
        const ambushed = ambush && round === 1;
        // Reach acts before the enemies in round 1 of every fight (rounds 1-2 when strong); family effects may add others.
        const firstSet = new Set(
          alive().filter((h) => has(h, 'reach', anyTags) && round <= (isStrong(h, 'reach', anyTags) ? gearKeywordRules.strong.reach.rounds : 1)),
        );
        // A Far sight quickens its wearer in each fight's first round.
        const speedNow = (h: HeroState) => h.member.speed + (round === 1 ? affixTotal(h.member, 'firstRoundSpeed') : 0);
        roundSpeed = new Map(alive().map((h) => [h, speedNow(h)]));
        if (hooks.turnOrder.length > 0) {
          const fastestNow = Math.max(...enemies.filter((e) => e.hp > 0).map((e) => e.def.speed));
          for (const hero of alive()) {
            const order = { ...family, round, hero, speed: speedNow(hero), first: firstSet.has(hero), fastest: fastestNow, ambushed };
            for (const hook of hooks.turnOrder) hook(order);
            roundSpeed.set(hero, order.speed);
            if (order.first) firstSet.add(hero);
          }
        }
        const first = alive().filter((h) => firstSet.has(h));
        if (first.length > 0) {
          heroesAttack(first);
          if (allGone()) {
            result.cleared = true;
            return;
          }
        }
        // Heroes at least as fast as the fastest living enemy strike first; the rest strike after them.
        const rest = alive().filter((h) => !firstSet.has(h));
        const fastest = Math.max(...enemies.filter((e) => e.hp > 0).map((e) => e.def.speed));
        const speedOf = (h: HeroState) => roundSpeed.get(h) ?? h.member.speed;
        const quick = ambushed ? rest : rest.filter((h) => speedOf(h) >= fastest);
        const slow = ambushed ? [] : rest.filter((h) => speedOf(h) < fastest);
        if (ambushed) {
          // What the enemies' first strike cost, for the missed threat that exposed the party.
          const takenBefore = tally ? Object.values(result.taken).reduce((sum, n) => sum + n, 0) : 0;
          enemiesAttack(round);
          if (tally) tally.threat(penaltyThreat.exposed, 'taken', Object.values(result.taken).reduce((sum, n) => sum + n, 0) - takenBefore);
        }
        if (!fightersAlive()) return;
        // Raised enemies strike every round and are never targeted; a special's summons fight beside them.
        for (const ally of [...raisedAllies, ...ctx.summons]) {
          const target = enemies.find((e) => e.hp > 0);
          if (!target) break;
          if ('tag' in ally) {
            hitEnemy(target, ally.heroId, ally.def.damage * ally.damage, ally.shares, false);
            note(ally.heroId, 'allies', { tag: ally.tag });
          } else {
            hitEnemy(target, ally.heroId, ally.damage, ally.shares, false);
          }
        }
        ctx.summons = ctx.summons
          .map((summon) => (summon.rounds === null ? summon : { ...summon, rounds: summon.rounds - 1 }))
          .filter((summon) => summon.rounds === null || summon.rounds > 0);
        heroesAttack(quick);
        if (allGone()) {
          result.cleared = true;
          return;
        }
        if (!ambushed) enemiesAttack(round);
        if (!fightersAlive()) return;
        heroesAttack(slow);
        if (allGone()) {
          result.cleared = true;
          return;
        }
      }
    } finally {
      announceDowns();
      fightShields = null;
    }
  };

  /** A fight with the wounds the briefing's missed threats inflict around it. */
  const runFight = function* (
    enemyDefs: (MobDef | BossDef)[],
    result: EncounterResult,
    enemiesFirst: boolean,
    isBoss = false,
  ): FightRun {
    const allies = raised;
    raised = [];
    yield* fight(enemyDefs, result, enemiesFirst, isBoss, allies);
    if (result.cleared && hooks.afterFight.length > 0 && alive().length > 0) {
      const after = {
        ...familyBase(result),
        heroes: alive(),
        tags: [...new Set(enemyDefs.flatMap(enemyTags))],
        foes: enemyDefs.map(enemyTags),
        isBoss,
        addMaterial: (materialId: string, amount: number) => {
          const held = familyMaterials.find((stack) => stack.materialId === materialId);
          if (held) held.amount += amount;
          else familyMaterials.push({ materialId, amount });
        },
      };
      runHooks('afterFight', after);
    }
    // The first fight with the tag, under the signature's threat: its fallen fight for the party next.
    for (const hero of heroes) {
      for (const ability of hero.member.abilities) {
        if (ability.kind !== 'raiseAllies' || raisedFor.has(ability.threat)) continue;
        if (!activeBriefing.threats.some((t) => t.id === ability.threat)) continue;
        const fallen = enemyDefs.filter((def) => enemyTags(def).includes(ability.tag));
        if (fallen.length === 0) continue;
        raisedFor.add(ability.threat);
        if (!result.cleared || hero.out) continue;
        raised = fallen.slice(0, ability.max).map((def) => ({ def, damage: ability.damage, heroId: hero.member.heroId, tag: ability.tag }));
        result.effects.push({ heroId: hero.member.heroId, key: 'raise', tag: ability.tag });
      }
    }
    // Poison wears at everyone after every fight.
    for (const penalty of poisonWounds) {
      for (const hero of alive()) {
        // An Antivenom or Purifying affix makes the poison wear off faster on its wearer: a smaller share.
        const antivenom = Math.max(0, 1 - affixTotal(hero.member, 'dotDuration') / 100);
        const wound = penalty.pct * hero.member.maxHp;
        hurt(hero, wound * antivenom, result);
        if (tally) {
          tally.threat(penalty.threatId, 'taken', wound * antivenom);
          creditAffixes(hero.member, 'dotDuration', 'prevented', wound - wound * antivenom);
        }
      }
      result.effects.push({ heroId: null, key: 'poison' });
    }
    // A conscious Cook feeds everyone a bite after every fight.
    const cook = withAbility('fightHeal');
    if (cook && alive().some((h) => h.hp < h.member.maxHp)) {
      alive().forEach((hero) => {
        const healed = heal(hero, cook.ability.pct, result);
        tally?.healBy(cook.hero.member.heroId, healed);
      });
      result.effects.push({ heroId: cook.hero.member.heroId, key: 'fightHeal' });
    }
    // A conscious Mender patches up the most wounded hero after every fight.
    if (alive().some((h) => h.keywords.has('mend'))) {
      const wounded = alive().filter((h) => h.hp < h.member.maxHp);
      if (wounded.length > 0) {
        const lowest = wounded.reduce((low, h) => (h.hp / h.member.maxHp < low.hp / low.member.maxHp ? h : low));
        const healed = heal(
          lowest,
          alive().some((h) => h.strong.has('mend')) ? gearKeywordRules.strong.mend.pct : gearKeywordRules.mend.pct,
          result,
        );
        tally?.healBy(alive().find((h) => h.keywords.has('mend'))!.member.heroId, healed);
      }
    }
  };

  /** Whether the fight at `index` (bosses included) is exposed by a missed threat. */
  let fightsSeen = carry?.fightsSeen ?? 0;
  const exposedAt = (index: number) =>
    exposedPenalties.some((penalty) => {
      if (penalty.fights === 'all') return penalty.everyOther ? index % 2 === 0 : true;
      const whole = Math.floor(penalty.fights);
      return index < whole || (penalty.fights > whole && index === whole && rng.chance(penalty.fights - whole));
    });

  const expand = (groups: MobGroup[]) => groups.flatMap(({ mobId, count }) => Array(count).fill(mobById[mobId]));

  /** Whether the encounter came to blows: a fight or the boss. */
  const fought = (result: EncounterResult) => result.kind === 'fight' || result.kind === 'boss';

  /** A quiet step: cleared, nothing happens, no log line. */
  const quietResult = (name: string): EncounterResult => {
    const result = emptyResult('quiet', name);
    result.cleared = true;
    return result;
  };

  /** A Diplomat talks the run's first band out of fighting: a quiet step, or null. */
  const parley = (): EncounterResult | null => {
    const diplomat = !parleyed ? withAbility('parley') : null;
    if (!diplomat) return null;
    parleyed = true;
    const result = quietResult('');
    result.effects.push({ heroId: diplomat.hero.member.heroId, key: 'parley' });
    return result;
  };
  /** A Druid calms one beast of the run's first beast fight: it walks away. */
  const calm = (enemies: (MobDef | BossDef)[], result: EncounterResult) => {
    const druid = !calmed && enemies.some((def) => enemyTags(def).includes('beast')) ? withAbility('calmBeast') : null;
    if (!druid) return enemies;
    calmed = true;
    result.effects.push({ heroId: druid.hero.member.heroId, key: 'calmBeast' });
    const index = enemies.map((def) => enemyTags(def).includes('beast')).lastIndexOf(true);
    return enemies.filter((_, i) => i !== index);
  };

  const runEncounter = (encounter: EncounterDef): EncounterResult => {
    if (encounter.type === 'fight') {
      const result = emptyResult('fight', '', encounter.mobs);
      drain(startRoom(expand(encounter.mobs), false, result));
      return result;
    }
    if (encounter.type === 'trap') {
      // A trap is live only when the briefing has the traps threat; otherwise it is a quiet step.
      if (!activeBriefing.threats.some((t) => t.id === 'traps')) return quietResult(encounter.name);
      const result = emptyResult('trap', encounter.name);
      result.cleared = true;
      // A met threat's trap never catches anyone; the worse it was missed, the harder it bites.
      result.trapTriggered = trapWounds > 0;
      if (trapWounds > 0) {
        const reducer = withAbility('trapReduce');
        if (reducer) result.effects.push({ heroId: reducer.hero.member.heroId, key: 'trapReduce' });
        const reduce = reducer?.ability.multiplier ?? 1;
        for (const hero of alive()) {
          const wound = trapWounds * hero.member.maxHp * reduce * elementFactor(hero, encounter.element);
          hurt(hero, wound, result);
          tally?.threat(penaltyThreat.trapWounds, 'taken', wound);
        }
      }
      result.cleared = alive().length > 0;
      return result;
    }
    // A hidden cache is a quiet step unless a family effect opens it.
    const event = encounter.type === 'event' ? eventById[encounter.eventId] : undefined;
    // A Thief opens every hidden cache, whatever the party's Cunning.
    const opener = event?.kind === 'cache' ? withAbility('cacheOpener') : null;
    if (event?.kind === 'cache' && (hooks.cache.length > 0 || opener)) {
      const result = quietResult(event.name);
      const finder = withAbility('cacheBonus');
      const cache = { ...familyBase(result), step: true, worth: event.goldShare * dungeon.gold[1] * (finder?.ability.multiplier ?? 1), gold: 0, rolls: 0 };
      if (opener) {
        cache.gold = cache.worth;
        result.effects.push({ heroId: opener.hero.member.heroId, key: 'cacheOpen' });
      }
      for (const hook of hooks.cache) hook(cache);
      result.gold = Math.round(cache.gold);
      extraLootRolls += cache.rolls;
      return result;
    }
    // Every other non-fight encounter is a quiet step.
    return quietResult(encounter.type === 'obstacle' ? encounter.name : eventById[encounter.eventId].name);
  };

  /** Between encounters: the family effects after a fight, then the healer. */
  const afterEncounter = (result: EncounterResult) => {
    if (fought(result)) {
      // An after-fight special (Patch up) fires once for each conscious holder, before the family effects.
      for (const hero of alive()) {
        const def = specialOf(hero);
        if (def?.uses !== 'afterFight') continue;
        const effect = def.effect;
        if (effect.kind === 'heal') alive().forEach((h) => heal(h, effect.pct, result));
        result.effects.push({ heroId: hero.member.heroId, key: 'special', specialId: def.id });
        events.push({ kind: 'special', hero: heroIndex(hero), specialId: def.id });
      }
      // The family effects between fights, before the healer.
      if (hooks.betweenFights.length > 0 && alive().length > 0) {
        const between = { ...familyBase(result), heroes: alive() };
        runHooks('betweenFights', between);
      }
    }
    // A healer tends the party between encounters.
    const healer = withAbility('partyHeal');
    if (healer && alive().some((h) => h.hp < h.member.maxHp)) {
      alive().forEach((hero) => {
        const healed = heal(hero, healer.ability.pct * partyHealFactor, result);
        tally?.healBy(healer.hero.member.heroId, healed);
      });
      result.effects.push({ heroId: healer.hero.member.heroId, key: 'partyHeal' });
    }
  };
  /** One room's fight: its band (or its boss), then what follows a won fight. Fills `result`. `roomOpts.restless` carries the room's restless rules (the PQ path passes none). */
  const startRoom = function* (enemyDefs: (MobDef | BossDef)[], isBoss: boolean, result: EncounterResult, roomOpts?: { restless?: RestlessRules }): FightRun {
    roomRestless = roomOpts?.restless;
    let enemies = enemyDefs;
    if (!isBoss) {
      const quiet = parley();
      if (quiet) {
        Object.assign(result, quiet);
        afterEncounter(result);
        return;
      }
      enemies = calm(enemies, result);
    }
    yield* runFight(enemies, result, exposedAt(fightsSeen), isBoss);
    fightsSeen++;
    if (!result.cleared) return;
    afterEncounter(result);
  };

  const carried = (): RunCarry => ({
    specialsSpent: [...specialRunSpent],
    lastStands: [...lastStands],
    runOnce: [...runOnce],
    raised,
    raisedFor: [...raisedFor],
    parleyed,
    calmed,
    fightsSeen,
  });

  const playRun = (): RunResult => {
    const encounterCount = rng.int(dungeon.encounterCount[0], dungeon.encounterCount[1]);
    // A small chance of bad luck no stats can prevent, so no run is ever certain.
    const mishapAt = rng.chance(rules.mishapChance) ? rng.int(0, encounterCount - 1) : -1;
    // The steps before the boss, drawn up front so a drawn threat can be guaranteed its encounter.
    const steps: EncounterDef[] = Array.from({ length: encounterCount - 1 }, () => rng.weighted(dungeon.encounters, (e) => e.weight));
    const drawn = (type: EncounterDef['type']) => steps.some((e) => e.type === type);
    // A drawn threat that never came up takes the last free step before the boss.
    let lastFree = steps.length - 1;
    const guarantee = (threatId: 'traps', type: 'trap') => {
      if (!activeBriefing.threats.some((t) => t.id === threatId) || drawn(type)) return;
      const entry = dungeon.encounters.find((e) => e.type === type);
      if (entry && lastFree >= 0) steps[lastFree--] = entry;
    };
    guarantee('traps', 'trap');
    /** Steps a family effect skips (Watch 2), with the effect to log on each. */
    const skipped = new Map<number, { effect: FamilyEffectId; heroId: string | null }>();
    const ambushes = new Map<number, { effect: FamilyEffectId; heroId: string | null }>();
    if (hooks.runPlan.length > 0) {
      // A fight's strength: its enemies' HP times their damage, summed.
      const fights = steps.flatMap((step, index) =>
        step.type === 'fight' ? [{ index, strength: expand(step.mobs).reduce((sum: number, mob: MobDef) => sum + mob.hp * mob.damage, 0) }] : [],
      );
      const plan = {
        fights,
        heroOf: (family: FamilyId) => heroes.find((h) => h.member.familyTags.some((t) => t.family === family)) ?? heroes[0],
        skip: (index: number, effect: FamilyEffectId, heroId: string | null) => skipped.set(index, { effect, heroId }),
        ambush: (index: number, effect: FamilyEffectId, heroId: string | null) => ambushes.set(index, { effect, heroId }),
      };
      for (const hook of hooks.runPlan) hook(plan);
    }

    const encounters: EncounterResult[] = [];
    for (let i = 0; i < encounterCount && alive().length > 0; i++) {
      if (i === mishapAt) {
        encounters.push(emptyResult('mishap', rules.mishaps[rng.int(0, rules.mishaps.length - 1)]));
        break;
      }
      if (i < encounterCount - 1) {
        const skip = skipped.get(i);
        if (skip) {
          const result = quietResult('');
          result.effects.push({ heroId: skip.heroId, key: 'family', familyEffect: skip.effect });
          tally?.credit('family', skip.effect, null, 'fights', 1);
          encounters.push(result);
          continue;
        }
        surprised = ambushes.get(i) ?? null;
        const result = runEncounter(steps[i]);
        surprised = null;
        encounters.push(result);
        if (!result.cleared) break;
        // A fight step already had what follows it.
        if (steps[i].type !== 'fight') afterEncounter(result);
        continue;
      }
      const result = emptyResult('boss', dungeon.boss.name);
      drain(startRoom([dungeon.boss], true, result));
      encounters.push(result);
    }

    const encountersCleared = encounters.filter((e) => e.cleared).length;
    const bossDefeated = encounters.some((e) => e.kind === 'boss' && e.cleared);
    const anyKnockedOut = encounters.some((e) => e.knockedOut.length > 0);
    // The run's last encounter carries the notes of the family effects paid once the run is over.
    if (hooks.runEnd.length > 0 && encounters.length > 0) {
      const end = { ...familyBase(encounters[encounters.length - 1]), won: bossDefeated, cleared: encountersCleared };
      for (const hook of hooks.runEnd) hook(end);
    }
    const outcome: ExpeditionOutcome = bossDefeated
      ? anyKnockedOut
        ? 'success'
        : 'flawless'
      : encountersCleared > 0
        ? 'retreat'
        : 'defeat';

    return {
      encounters,
      encounterCount,
      encountersCleared,
      bossDefeated,
      outcome,
      bonusGold: encounters.reduce((sum, e) => sum + e.gold, 0),
      hp: heroes.map((h) => ({ heroId: h.member.heroId, hp: Math.round(h.hp), maxHp: h.member.maxHp })),
      consumed: encounters.flatMap((e) => e.consumed),
      attacked: [...attacked],
      threats: scores.threats,
      signed,
      extraLootRolls,
      familyMaterials,
      potionsDrunk,
      families,
      ...(tally ? { tally: tally.finish(encounters) } : {}),
    };
  };

  return { playRun, startRoom, heroes, events, live: () => live, carried, extraLootRolls: () => extraLootRolls, stolenLoot: () => ({ gold: stolen.gold, consumables: [...stolen.consumables] }), familyMaterials, tally: () => tally };
}

export type World = ReturnType<typeof createWorld>;

/** Plays one prepared run, as PQ does: its encounters, then its boss. */
export function runPrepared(prepared: PreparedSimulation, seed: string): RunResult {
  return createWorld(prepared, seed).playRun();
}

/**
 * Runs a party through a dungeon: encounters drawn from the seed, fought round
 * by round, ending at the boss or when every hero is knocked out. The briefing
 * is scored against the party first: what it missed shapes the run.
 */
export function simulateRun(party: PartyMember[], dungeon: DungeonDef, seed: string, options: RunOptions = {}): RunResult {
  return runPrepared(prepareSimulation(party, dungeon, options), seed);
}
