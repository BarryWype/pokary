import type { ImageSourcePropType } from 'react-native';

import type { Rarity } from '@/content/gear';
import type { FamilyId } from '@/content/families';

import type { Element } from './elements';
export type { Rarity };

export type MaterialStack = {
  materialId: string;
  amount: number;
};

/** The eight combat stats; evasion and crit are % points. */
export type StatKey = 'hp' | 'power' | 'magic' | 'armour' | 'resistance' | 'evasion' | 'speed' | 'crit';
export type Stats = Record<StatKey, number> & { luck: number };
/** The stat a hero's hits roll with: Power for weapons, Magic for wands, staves and lutes. */
export type DamageStat = 'power' | 'magic';
/** An enemy's pace, turned into a Speed by its tier (see enemySpeedRules). */
export type SpeedClass = 'slow' | 'normal' | 'fast';

/** The guild inn's look on the village frieze: 0 run down, 1 patched, 2 restored (see content/village.ts). */
export type InnTier = 0 | 1 | 2;

/**
 * A recruit's 3d6 roll (sums 3–18; a missing roll means 10.5 everywhere, the
 * average): each sum pulls the stat's base value and growth up or down (see
 * team/stats.ts).
 */
export type HeroRoll = {
  base: Record<StatKey, number>;
  growth: Record<StatKey, number>;
  /** The Gambler's third primary stat, rolled at recruitment. */
  primary?: StatKey;
};

export type WeaponType =
  | 'sword'
  | 'axe'
  | 'mace'
  | 'dagger'
  | 'bow'
  | 'spear'
  | 'warhammer'
  | 'wand'
  | 'staff'
  | 'lute'
  | 'censer'
  | 'knuckles'
  | 'crossbow'
  | 'throwing'
  | 'totem'
  | 'runestone'
  | 'flasks';
export type ArmourType = 'plate' | 'mail' | 'leather' | 'robes';
export type OffhandType = 'shield' | 'buckler' | 'offhandBlade' | 'quiver' | 'tome' | 'focus';
export type HelmetType = 'greatHelm' | 'sallet' | 'hood' | 'plagueMask' | 'runeCirclet';

/** Every gear type. */
export type GearType = WeaponType | ArmourType | OffhandType | HelmetType;

/** `potion` is the Alchemist's second slot, for healing consumables only. */
export type EquipmentSlot = 'helmet' | 'weapon' | 'armor' | 'offhand' | 'trinket' | 'consumable' | 'potion';

type ItemBase = {
  id: string;
  name: string;
  emoji: string;
  description?: string;
  icon?: ImageSourcePropType;
  /** An order headline reward: no recipe, shop, market or loot table offers it. */
  orderOnly?: boolean;
};

export type GearDef = ItemBase & {
  slot: 'weapon' | 'armor' | 'helmet' | 'offhand' | 'trinket';
  /** The gear type; trinkets have none. */
  gearType?: GearType;
  stats: Partial<Stats>;
  /** Material tier: wood 1 … steel 5. */
  tier: number;
  /** A weapon that takes the off-hand slot: warhammer, staff. */
  twoHanded?: boolean;
  /** Combat keywords the piece carries (see gear-keywords.csv). */
  keywords: Keyword[];
  /** The Speed malus is in the profile; threat penalties count double. */
  heavy?: boolean;
  /** Counts as concealed on Sacred ground. */
  concealed?: boolean;
  /** The stat the piece's damage rolls with, for weapons and damage off-hands; 'wielder' means the wielder's class damage stat. */
  damageStat?: DamageStat | 'wielder';
  /** An amulet's Resistance against one element (Normal-quality value, unrounded). */
  elementResist?: { element: Element; amount: number };
};

/** What a hero consumable does for the run (see expeditions/simulate.ts). */
export type Elixir =
  | { kind: 'stat'; stat: 'power' | 'magic' | 'armour' | 'resistance'; multiplier: number }
  | { kind: 'speed'; add: number }
  /** Before the run's first fight, fire damage to every enemy (tier-1 strength, scaled like enemies). */
  | { kind: 'firebomb'; damage: number }
  /** Infuses the hero's weapon for the run, replacing a permanent infusion. */
  | { kind: 'oil'; element: Element }
  /** Instead of a knock-out, the party escapes: the run ends as a retreat with this loot bonus. */
  | { kind: 'smokeBomb'; retreatBonus: number }
  /** Consecrates the fight: the fallen stay down, and undead and spirits are scalded (tier-1 strength, like a Firebomb). */
  | { kind: 'consecrate'; damage: number }
  /** Once per run, a knocked-out carrier gets back up with this share of max HP. */
  | { kind: 'revive'; hp: number }
  /** % points of crit chance for the run. */
  | { kind: 'crit'; add: number };

export type ConsumableDef = ItemBase & {
  slot: 'consumable';
  /** Share of max HP restored when used. */
  heal?: number;
  /** Healing consumables are drunk below the HP threshold. */
  when?: 'lowHp';
  /** Element this consumable protects its hero against for the whole run. */
  protectsAgainst?: Element;
  elixir?: Elixir;
  /** The boss id this weakness item weakens when its carrier meets that boss. */
  weakness?: string;
};

/** Combat keywords: what a piece of gear does in a fight on its own. */
export type Keyword =
  | 'pierce'
  | 'cleave'
  | 'guard'
  | 'parry'
  | 'reach'
  | 'stagger'
  | 'brace'
  | 'channel'
  | 'inspire'
  | 'mend';

export type ThreatId = 'holy' | 'beasts' | 'darkness' | 'traps' | 'poison' | 'element' | 'armoured';

/** Light, strong or extreme: higher levels need better answers and bite harder when missed. */
export type ThreatLevel = 1 | 2 | 3;

export type RestrictionId =
  | 'antiMagic'
  | 'sacredGround'
  | 'noHealing'
  | 'cursedLuck'
  | 'barren'
  | 'narrowPassages'
  | 'spoiledStores';

export type OpportunityId =
  | 'healingSpring'
  | 'hiddenCache'
  | 'richVein'
  | 'bounty'
  | 'prisoners'
  | 'refugees'
  | 'forgottenShrine'
  | 'oldInscriptions'
  | 'trophyBeast'
  | 'sealedVault';

/** One effect of a missed threat. A half penalty halves every number (see "Half penalties"). */
export type ThreatPenalty =
  /** Enemies strike first in the first `fights` fights, or in all of them. */
  | { kind: 'exposed'; fights: number | 'all' }
  /** Party damage × (1 − pct). */
  | { kind: 'weakened'; pct: number }
  /** Share of max HP lost by each hero a trap catches. */
  | { kind: 'trapWounds'; pct: number }
  /** After each fight, % of max HP, ignores armour. */
  | { kind: 'fightWounds'; pct: number }
  /** Damage of the threat's element taken by heroes without Resist. */
  | { kind: 'elementalDamage'; multiplier: number }
  | { kind: 'enemyDamage'; tag: 'beast'; pct: number }
  | { kind: 'enemyHp'; tag: 'undead'; pct: number }
  /** Armoured: party damage against every enemy × (1 − pct). */
  | { kind: 'weakenedAgainst'; pct: number };

export type ThreatDef = {
  id: ThreatId;
  name: string;
  emoji: string;
  icon: ImageSourcePropType;
  /** The first tier the threat appears in, at level 1. */
  firstTier: number;
  /** Penalties at levels 1, 2 and 3. */
  penalties: [ThreatPenalty[], ThreatPenalty[], ThreatPenalty[]];
  /** One short line: what it is and what happens if missed. */
  description: string;
};

/** A threat as it stands in one dungeon today. */
export type ActiveThreat = {
  id: ThreatId;
  level: ThreatLevel;
  /** The Element threat's element, from the dungeon. */
  element?: Element;
  /** The daily surge name, when it raised the level. */
  surge?: 'restlessDead' | 'boobyTrapped' | 'packHunt';
};

/** What a dungeon shows today, kept by an expedition for its whole run. */
export type Briefing = {
  threats: ActiveThreat[];
  restriction: RestrictionId | null;
  opportunity: OpportunityId | null;
};

/** A rule the whole briefing plays under, that cuts some answers short. */
export type RestrictionDef = {
  id: RestrictionId;
  name: string;
  emoji: string;
  description: string;
};

export type ItemDef = GearDef | ConsumableDef;

export type HeroClassId =
  | 'warrior'
  | 'ranger'
  | 'fireMage'
  | 'frostMage'
  | 'thief'
  | 'barbarian'
  | 'cleric'
  | 'paladin'
  | 'druid'
  | 'troubadour'
  | 'sorcerer'
  | 'scholar'
  | 'exorcist'
  | 'duelist'
  | 'smuggler'
  | 'diplomat'
  | 'necromancer'
  | 'beastmaster'
  | 'engineer'
  | 'alchemist'
  | 'porter'
  | 'scout'
  | 'curseBreaker'
  | 'cook'
  | 'monk'
  | 'gambler';

export type ClassRarity = 'common' | 'uncommon' | 'rare';

/** How a class plays its role against threats (see doc/design/threats/classes.csv). */
export type ClassFamily = 'answerer' | 'fighter' | 'converter' | 'ruleBender';

/** The enemy families a mob can belong to; the first of its tags is the main one. */
export type FamilyTag =
  | 'bird'
  | 'vermin'
  | 'carapace'
  | 'spirit'
  | 'goblinoid'
  | 'humanoid'
  | 'brute'
  | 'construct'
  | 'dragon'
  | 'caster'
  | 'elemental';

/** The tags encounters and mobs carry; threats and abilities play on them. */
export type Tag = 'undead' | 'beast' | 'trap' | 'obstacle' | 'locals' | Element | FamilyTag;

export type ObstacleKind = 'rubble' | 'locked' | 'barricade';

/**
 * A class ability: one of a few effects the simulation knows. Party-wide ones
 * (beast damage, traps) work if any conscious hero has them.
 */
export type Ability =
  | { kind: 'damageVsTag'; tag: Tag; multiplier: number }
  /** Trap damage to the party is multiplied by this. */
  | { kind: 'trapReduce'; multiplier: number }
  /** After each encounter, conscious heroes regain this share of max HP. */
  | { kind: 'partyHeal'; pct: number }
  /** This share of the damage aimed at the most hurt ally is taken by this hero instead. */
  | { kind: 'protect'; share: number }
  /** Damage multiplier while this hero is below the HP share. */
  | { kind: 'rage'; belowPct: number; multiplier: number }
  /** Damage multiplier for the whole party while this hero is conscious; the best one applies. */
  | { kind: 'partyDamageBuff'; multiplier: number }
  | { kind: 'critBonus'; chance: number }
  /** Gold from cache events and the hidden cache opportunity is multiplied by this. */
  | { kind: 'cacheBonus'; multiplier: number }
  /** Replaces the elemental advantage multiplier for this hero's attacks. */
  | { kind: 'elementalAdvantage'; multiplier: number }
  // Personal traits. Party-wide ones count once per trait, however many heroes have it.
  | { kind: 'statMultiplier'; stat: keyof Stats; multiplier: number }
  | { kind: 'goldMultiplier'; multiplier: number }
  | { kind: 'xpMultiplier'; multiplier: number }
  /** Hunter's stew heals this hero this much more. */
  | { kind: 'stewBoost'; multiplier: number }
  /** Damage this hero takes is multiplied by this. */
  | { kind: 'damageTaken'; multiplier: number }
  /** Healing at home is multiplied by `multiplier`; exhaustion lasts `exhaustion` times as long. */
  | { kind: 'healRate'; multiplier: number; exhaustion: number }
  /** Added to the supply points this hero needs (never below 0). */
  | { kind: 'supplyNeed'; add: number }
  /** Underfed and Starving penalties are multiplied by this for this hero. */
  | { kind: 'hungerResist'; multiplier: number }
  /** This hero counts as having the keyword (traits). */
  | { kind: 'keyword'; keyword: Keyword }
  /** Flat stat add (traits): Swift's +Speed, Patient's −Speed. */
  | { kind: 'statAdd'; stat: keyof Stats; add: number }
  /** Fill multiplier while in the back row (clock mode; Fleet-footed). */
  | { kind: 'backRowHaste'; multiplier: number }
  /** −Speed, and the first hit of each fight deals ×`damageMultiplier` (clock mode; Patient). */
  | { kind: 'patient'; speedAdd: number; damageMultiplier: number }
  // Class signatures (see threats/signatures.ts and expeditions/simulate.ts).
  /** The party's penalties from this threat are multiplied by this. */
  | { kind: 'penaltyReduce'; threat: ThreatId; multiplier: number }
  /** Adds `add` tags of `family` when scoring the threat that family answers (only at these threat levels if given). */
  | { kind: 'familyVsThreat'; family: FamilyId; add: number; levels?: ThreatLevel[] }
  /** Unarmed or with knuckles, this hero has Pierce. */
  | { kind: 'fistsPierce' }
  /** A second consumable slot for healing consumables (HeroState.equipment.potion). */
  | { kind: 'potionSlot' }
  /** Lowers the party's worst Extreme threat to Strong. */
  | { kind: 'lowerThreat' }
  /** Cancels the briefing's restriction: this one only, or any. */
  | { kind: 'cancelRestriction'; restriction?: RestrictionId }
  /** The opportunity's reward bonus (above 1, or its chances) is multiplied by this. */
  | { kind: 'opportunityBoost'; opportunity: OpportunityId; multiplier: number }
  /** At this threat level, the enemies with the tag of the first fight that has any fight for the party in the next fight. */
  | { kind: 'raiseAllies'; threat: ThreatId; tag: Tag; max: number; damage: number }
  /** This hero's crits deal this multiplier instead in fights that start against a single enemy. */
  | { kind: 'singleEnemyCrit'; multiplier: number }
  /** The meal's bonus (above 1, or its amount) is multiplied by this. */
  | { kind: 'mealBoost'; multiplier: number }
  /** After every fight, conscious heroes heal this share of max HP. */
  | { kind: 'fightHeal'; pct: number }
  /** This hero's own damage ignores these restrictions. */
  | { kind: 'ignoresRestrictions'; restrictions: RestrictionId[] }
  /** This hero's crits deal this multiplier while concealed. */
  | { kind: 'concealedCrit'; multiplier: number }
  /** Every hidden cache opens for the party, paying its worth. */
  | { kind: 'cacheOpener' }
  /** The party takes these opportunities even with no answer for them. */
  | { kind: 'answersOpportunity'; opportunities: OpportunityId[] }
  /** This hero's attack element becomes the one that beats the dungeon's. */
  | { kind: 'attunement' }
  /** One beast-tagged enemy of the run's first beast fight walks away before it. */
  | { kind: 'calmBeast' }
  /** The run's first fight is talked out: a quiet step, cleared. */
  | { kind: 'parley' };

/** A hero's special: one active ability, rolled from its class's pool at recruitment (see content/specials.ts). */
export type SpecialId =
  | 'cleave'
  | 'aimedStrike'
  | 'flurry'
  | 'poison'
  | 'elementalBlast'
  | 'smite'
  | 'execute'
  | 'focus'
  | 'stagger'
  | 'entangle'
  | 'taunt'
  | 'dirtyTrick'
  | 'distraction'
  | 'secondWind'
  | 'manaShield'
  | 'ward'
  | 'vanish'
  | 'riposte'
  | 'mend'
  | 'regrowth'
  | 'rally'
  | 'patchUp'
  | 'steal'
  | 'doubleOrNothing'
  | 'meteor'
  | 'deepFreeze'
  | 'onslaught'
  | 'blessedStrikes'
  | 'bulwark'
  | 'evasion'
  | 'hex'
  | 'cripple'
  | 'sanctuary'
  | 'banish'
  | 'summon'
  | 'parley'
  | 'feast'
  | 'turret'
  | 'adrenaline'
  | 'tremor';

/** What a special does when it fires; every number lives in the data, none in engine code. */
export type SpecialEffect =
  /** Hits every enemy for `share` of a normal hit, elemental when the hero's element applies. */
  | { kind: 'allEnemies'; share: number; elemental: boolean }
  /** The hero's next hit is a sure crit. */
  | { kind: 'sureCrit' }
  /** `hits` quick hits at `share` each. */
  | { kind: 'multiHit'; hits: number; share: number }
  /** Up to `hits` hits at `share` each on one enemy; the first miss ends it, each with `chance` to land. */
  | { kind: 'chainHits'; hits: number; share: number; chance: number }
  /** The target takes `share` of a hit per round for `rounds` rounds. */
  | { kind: 'damageOverTime'; share: number; rounds: number }
  /** One empowered hit: ×`multiplier`, at `target`, with a `missChance` miss chance. */
  | {
      kind: 'strike';
      multiplier: number;
      target: 'any' | 'boss' | 'tags' | 'belowHp';
      tags?: Tag[];
      belowPct?: number;
      missChance?: number;
    }
  /** The hero's next attack deals ×`multiplier`. */
  | { kind: 'nextAttack'; multiplier: number }
  /** `target` loses its next turn. */
  | { kind: 'skipTurn'; target: 'strongest' | 'one' | 'all' | 'boss'; chance: number }
  /** Every enemy targets this hero for `rounds` rounds. */
  | { kind: 'taunt'; rounds: number; damageTaken: number }
  /** The weakest ally isn't targeted for `rounds` rounds. */
  | { kind: 'shieldWeakest'; rounds: number }
  /** Absorbs the next `hits` hits on `target`. */
  | { kind: 'absorb'; target: 'self' | 'ally'; hits: number }
  /** Dodges `share` of attacks (from `damageType` enemies when `physicalOnly`) for `rounds` rounds. */
  | { kind: 'dodge'; rounds: number; share: number; physicalOnly?: boolean }
  /** Counters the next `hits` hits taken for `share` of a hit each. */
  | { kind: 'counter'; hits: number; share: number }
  /** Heals `target` this share of max HP (1 = back to full). */
  | { kind: 'heal'; target: 'self' | 'weakest' | 'party'; pct: number }
  /** The target heals this share of max HP per round, for `rounds` rounds. */
  | { kind: 'healOverTime'; pct: number; rounds: number }
  /** For `rounds` rounds, `share` of the hero's direct hits heals the weakest conscious ally. */
  | { kind: 'lifesteal'; share: number; rounds: number }
  /** For `rounds` rounds, the party takes `amount` less damage from every source. */
  | { kind: 'partyDamageTaken'; amount: number; rounds: number }
  /** For `rounds` rounds, every party member dodges `chance` of incoming attacks. */
  | { kind: 'partyDodge'; chance: number; rounds: number }
  /** One enemy deals `amount` less damage for `rounds` rounds. */
  | { kind: 'weaken'; amount: number; rounds: number }
  /** One enemy's gauge fills `amount` slower for `rounds` rounds (clock mode only). */
  | { kind: 'slow'; amount: number; rounds: number }
  /** A hit at `share` of a hit on one enemy, then a robbery roll (gold, consumable, or nothing; once per enemy). */
  | { kind: 'steal'; share: number }
  /** Party damage ×`multiplier` for `rounds` rounds. */
  | { kind: 'partyDamage'; multiplier: number; rounds: number }
  /** One enemy leaves the fight: defeated when `loot`, gone when not. */
  | { kind: 'removeEnemy'; tags?: Tag[]; loot: boolean; chance: number }
  /** A temporary ally dealing `share` of the hero's hit each round, for `rounds` (null: the whole fight). */
  | { kind: 'ally'; share: number; rounds: number | null }
  /** The hero's gauge fills at once (clock mode: act now), once per fight. */
  | { kind: 'actNow' }
  /** The hero's fill is multiplied by `mult` for `seconds` (clock mode: haste). */
  | { kind: 'haste'; mult: number; seconds: number }
  /** Every ally's gauge gains `pct` at once (clock mode: rouse). */
  | { kind: 'rouse'; pct: number }
  /** `target` loses `pct` of its gauge at once (clock mode: knockback), with a `chance` to land. */
  | { kind: 'knockback'; target: 'strongest' | 'one' | 'all' | 'boss'; pct: number; chance: number }
  /** `target`'s gauge pauses for `seconds` (clock mode: freeze), with a `chance` to land. */
  | { kind: 'freeze'; target: 'strongest' | 'one' | 'all' | 'boss'; seconds: number; chance: number };

/**
 * When a special fires on its own. Nothing in an effect may depend on the
 * trigger: playing a special by hand only replaces the trigger.
 */
export type SpecialTrigger =
  /** At the fight's first round; `minEnemies` (3+) or `boss` restricts it. */
  | { kind: 'fightStart'; minEnemies?: number; boss?: boolean }
  /** A `chance` chance on the hero's turn. */
  | { kind: 'heroTurn'; chance: number }
  /** The hero's first turn against an enemy with one of these `tags`. */
  | { kind: 'heroTurnVsTags'; tags: Tag[] }
  /** An enemy (the boss with `boss`) below `pct` of its HP. */
  | { kind: 'enemyBelow'; pct: number; boss?: boolean }
  | { kind: 'bossFirstTurn' }
  /** `who` (any conscious party member, the hero included) below `pct` of max HP. */
  | { kind: 'hpBelow'; pct: number; who: 'self' | 'ally' }
  /** The party's average HP share below `pct`. */
  | { kind: 'partyBelow'; pct: number }
  | { kind: 'firstHit' }
  | { kind: 'betweenFights' }
  | { kind: 'allyKnockedOut' }
  | { kind: 'bossWon' };

export type SpecialUses =
  /** Comes back `cooldown` seconds after it fires; first usable `ready` seconds into each fight (default 0). */
  | { cooldown: number; ready?: number }
  | 'perExpedition'
  /** Fires on its own after each won fight; never played in a fight. */
  | 'afterFight';

export type SpecialDef = {
  id: SpecialId;
  /** English; shown in French through frNames (see content/fr/names.ts). */
  name: string;
  icon: ImageSourcePropType;
  /** One short line: the effect, then the trigger. */
  description: string;
  kind: 'shared' | 'unique';
  effect: SpecialEffect;
  trigger: SpecialTrigger;
  uses: SpecialUses;
};

export type TraitDef = {
  id: string;
  name: string;
  description: string;
  /** Positive traits make a recruit dearer, negative ones cheaper. */
  positive: boolean;
  effects: Ability[];
};

export type HeroClassDef = {
  name: string;
  emoji: string;
  icon: ImageSourcePropType;
  rarity: ClassRarity;
  /** How the class plays its role against threats. */
  family: ClassFamily;
  /** The team tag the class contributes to the party's families (see content/families.ts). */
  familyTag: FamilyId;
  /** Highest unlocked tier from which taverns offer the class; null = never (rare classes). */
  poolTier: number | null;
  /** Its attacks use this element unless its weapon is infused. */
  element?: Element;
  /** The stats the class starts with at level 1 (Luck is not class-based). */
  baseStats: Omit<Stats, 'luck'>;
  /** The stats that grow every level; the others only at milestones. */
  primary: StatKey[];
  /** A stat that grows at half a primary step per level. */
  halfRate?: StatKey;
  /** The stat its unarmed attacks roll with; weapons decide their own. */
  damageStat: DamageStat;
  keywords: Keyword[];
  /** Elements this class takes no extra damage from. */
  resists?: Element[];
  /** Relative chance of being the one enemies attack; tanks have more. */
  threat: number;
  abilities: Ability[];
  /** What the class does on its own, in plain words, shown on the hero card. */
  passive: string;
};

export type HeroState = {
  id: string;
  name: string;
  classId: HeroClassId;
  /** Personal trait id (see content/traits.ts). */
  trait: string;
  /** The hero's special, rolled from its class's pool at recruitment (see game/team/specials.ts). */
  special: SpecialId;
  level: number;
  /** XP towards the next level. */
  xp: number;
  equipment: {
    weapon: string | null;
    armor: string | null;
    helmet: string | null;
    offhand: string | null;
    /** Consumable item id (potion or elixir). */
    consumable: string | null;
    /** The Alchemist's second slot: a healing consumable. */
    potion?: string | null;
  };
  /** The recruit's 3d6 roll; missing means the average (10.5) everywhere. */
  roll?: HeroRoll;
};

/** A piece of gear: forged, looted or restored. */
/** The heroes and gear the player owns. */
export type Roster = { heroes: HeroState[]; gear: GearInstance[] };

export type GearInstance = {
  uid: string;
  itemId: string;
  /** How many affixes the piece carries (see gearRules.affixCount). */
  rarity: Rarity;
  /** Stat dice total (gearRules.dice, 3..18), before the rarity shift. */
  roll: number;
  affixes: { id: string; value: number }[];
};

export type MobDef = {
  id: string;
  name: string;
  hp: number;
  /** Damage per round before the target's defence. */
  damage: number;
  /** The stat this enemy's hits roll against: Armour for Power, Resistance for Magic. */
  damageType: DamageStat;
  /** Turn order and extra attacks, from its speed class and tier. */
  speed: number;
  element?: Element;
  /** The tags in order: the first is the enemy's main family. The element is a tag too, added by `mobTags`. */
  tags: Tag[];
  /** Natural armour of the armoured kinds: the share of a Power hit it blocks (see enemyArmourRules). */
  armour?: number;
  /**
   * Whether it can strike the back row: melee enemies can't — while anyone
   * stands in front, they only reach the front row. Archers and mages will
   * set this. Sweeps and taunts ignore the formation either way.
   */
  reachesBack?: boolean;
  /**
   * A thrown charge (a kobold sapper's Lit charge): the mob's hit is a telegraphed
   * wind-up that lands on every standing hero for `share` of its damage; downed
   * mid-fuse, it blows up its own side for `ownShare` instead (see blastRules).
   */
  blast?: { share: number; ownShare: number };
};

export type BossDef = MobDef & {
  /** `enrage`: hits harder below half HP. `sweep`: hits every hero each round, a bit softer. */
  effect?: 'enrage' | 'sweep';
};

export type MobGroup = { mobId: string; count: number };

export type EncounterDef = { weight: number } & (
  | { type: 'fight'; mobs: MobGroup[] }
  | {
      /** Live only when the briefing has the traps threat missed; it wounds the whole party. */
      type: 'trap';
      name: string;
      element?: Element;
    }
  | { type: 'event'; eventId: string }
  | { type: 'obstacle'; name: string; kind: ObstacleKind }
);

export type EventDef = { id: string; name: string } & (
  | { kind: 'spring'; healPct: number }
  /** Bonus gold: this share of the dungeon's top gold reward. */
  | { kind: 'cache'; goldShare: number }
  /** One of the dungeon's fights, with the enemies striking first. */
  | { kind: 'ambush' }
);

export type ExpeditionOutcome = 'flawless' | 'success' | 'retreat' | 'defeat';

export type DungeonDef = {
  id: string;
  name: string;
  emoji: string;
  tier: number;
  /** Number of encounters, boss included. */
  encounterCount: [min: number, max: number];
  /** Weighted pool the encounters before the boss are drawn from. */
  encounters: EncounterDef[];
  boss: BossDef;
  /** Full reward for beating the boss. */
  gold: [min: number, max: number];
  /** XP per hero for beating the boss. */
  xp: number;
};
