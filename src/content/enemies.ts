import type { Element } from '@/game/elements';
import type { BossDef, DamageStat, MobDef, SpeedClass, Tag } from '@/game/types';

import { dungeonFactors } from './difficultyFactors';

/** An enemy's Speed from its class and tier: the class base, plus one per tier above the first. */
export const enemySpeedRules: Record<SpeedClass, number> & { speedPerTier: number } = {
  slow: 3,
  normal: 5,
  fast: 7,
  speedPerTier: 1,
};

// Enemies are written at tier 1 strength, then scaled by their tier and by how
// tough their dungeon should be within it. Per-source factors
// (content/difficultyFactors.ts) are fitted by `npm run sim:fit` to the party
// the bot would send from a reference roster like the regular player's
// (src/game/sim/reference.ts rosterSave), against each difficulty's targets at
// the tier's start and end (difficultyRules.oddsTargets) and the boss's.
export const TIER_SCALE = [1, 1.9, 3, 4.2, 5.6];

/**
 * Elemental foes of these tiers (not bosses) trade damage for HP, so their
 * fights last about four rounds instead of being decided in two (the
 * strength fit then keeps the odds on target).
 */
export const elementalTrade: Partial<Record<number, { hp: number; damage: number }>> = {
  3: { hp: 2.2, damage: 0.5 },
  5: { hp: 2, damage: 0.55 },
};

/** A dungeon's scaling, with its tier for enemy Speed. */
type Strength = { tier: number; scale: number };

const strength = (tier: number, dungeonFactor: number): Strength => ({ tier, scale: TIER_SCALE[tier - 1] * dungeonFactor });

/** A chain dungeon's fitted factor (see content/difficultyFactors.ts), or its hand-tuned one. */
const D = (id: string, fallback: number) => dungeonFactors[id] ?? fallback;

/**
 * Natural armour of the armoured kinds (constructs and golems, shelled beasts,
 * armoured knights and soldiers, the scaled elder dragon): the share of a Power hit it blocks, by tier;
 * Magic hits meet part of it (expeditionRules.magicArmourShare), Pierce none.
 * Rough numbers: enemy strength is refitted around them.
 */
export const enemyArmourRules = {
  byTier: [0.15, 0.18, 0.21, 0.24, 0.27],
  tags: ['construct', 'carapace'] as Tag[],
  /** Armoured by name wherever they appear: dungeons, patrols, places. */
  names: [
    'mould knight',
    'bone knight',
    'death knight',
    'ash knight',
    'turncoat knight',
    'barnacled knight',
    'fallen legionary',
    'death captain',
    'bone general',
    'tower sergeant',
    'crypt guard',
    'chapel warden',
    'bandit captain',
    'orc warlord',
    'elder dragon',
  ],
};

const enemyArmour = (name: string, tags: Tag[], tier: number) =>
  tags.some((tag) => enemyArmourRules.tags.includes(tag)) || enemyArmourRules.names.includes(name) ? enemyArmourRules.byTier[tier - 1] : undefined;

const enemySpeed = (tier: number, speedClass: SpeedClass) =>
  enemySpeedRules[speedClass] + enemySpeedRules.speedPerTier * (tier - 1);

function mob(
  id: string,
  name: string,
  s: Strength,
  hp: number,
  damage: number,
  tags: Tag[] = [],
  element?: Element,
  speedClass: SpeedClass = 'normal',
  damageType?: DamageStat,
  traded = true,
): MobDef {
  const trade = element && traded ? elementalTrade[s.tier] : undefined;
  return {
    id,
    name,
    hp: Math.round(hp * s.scale * (trade?.hp ?? 1)),
    damage: Math.round(damage * s.scale * (trade?.damage ?? 1)),
    // Elemental enemies and casters hit with Magic, everyone else with Power.
    damageType: damageType ?? (element ? 'magic' : 'power'),
    speed: enemySpeed(s.tier, speedClass),
    element,
    tags,
    ...(enemyArmour(name, tags, s.tier) !== undefined ? { armour: enemyArmour(name, tags, s.tier) } : {}),
  };
}

function boss(
  id: string,
  name: string,
  s: Strength,
  hp: number,
  damage: number,
  tags: Tag[] = [],
  effect?: BossDef['effect'],
  element?: Element,
  speedClass: SpeedClass = 'normal',
  damageType?: DamageStat,
): BossDef {
  // Bosses keep their stats: a chain boss's HP stays below its tier boss's.
  return { ...mob(id, name, s, hp, damage, tags, element, speedClass, damageType, false), effect };
}

/**
 * A blast mob's thrown charge (a kobold sapper's Lit charge): the share of its
 * damage every standing hero takes when the charge lands, and the share every
 * other enemy takes when the sapper is downed mid-fuse. PLACEHOLDER, tune.
 */
export const blastRules = { sapper: { share: 0.6, ownShare: 1 } } as const;

/** Attaches a blast charge to a mob. */
const withBlast = (m: MobDef, blast: NonNullable<MobDef['blast']>): MobDef => ({ ...m, blast });

const S = {
  // Tier 1
  ratCellar: strength(1, D('ratCellar', 2.50)),
  spiderBurrow: strength(1, D('spiderBurrow', 2.70)),
  oldGraveyard: strength(1, D('oldGraveyard', 2.15)),
  // Tuned with scripts/pace (doc/design/new-dungeons-prompt.md §8): the cemetery's prepared fights run like the caves'.
  chapelCrypt: strength(1, D('chapelCrypt', 2.7)),
  goblinWarren: strength(1, D('goblinWarren', 4.22)),
  millRuins: strength(1, D('millRuins', 4.37)),
  smugglersCove: strength(1, D('smugglersCove', 4.29)),
  banditStockade: strength(1, 3.95),
  // The bandit captain alone.
  banditStockadeBoss: strength(1, D('banditStockadeBoss', 3.77)),
  // The Hunting Woods' own tier 1 pool (act-one-part-2 §2): tier 1 copies of the wolf den's, the boar thicket's and the rat cellar's mobs. Tuned with scripts/pace so a level 1 squad clears a full map with a little damage.
  forestEdge: strength(1, D('forestEdge', 4.5)),
  // The Ravine's own tier 1 pool (act-one-part-3 §3): tier 1 copies of the spider burrow's and the smugglers' cove's mobs, one rung above the woods.
  // 5.0 → 7.5 after the cooldowns (difficulty pass, scripts/pace/act-one.ts, level 2): rooms win about 96% and cost about a sixth of the squad's HP.
  ravineDepths: strength(1, D('ravineDepths', 7.5)),
  // Tier 2
  wolfDen: strength(2, D('wolfDen', 4.14)),
  barrowMounds: strength(2, D('barrowMounds', 3.32)),
  boarThicket: strength(2, D('boarThicket', 3.97)),
  trollBridge: strength(2, D('trollBridge', 3.61)),
  sunkenFord: strength(2, D('sunkenFord', 2.67)),
  watchtower: strength(2, D('watchtower', 3.72)),
  ogreQuarry: strength(2, D('ogreQuarry', 3.36)),
  // Tuned with scripts/pace (§8): the mine's rooms run ~20% longer than the caves' with tier 2 gear.
  koboldDiggings: strength(2, D('koboldDiggings', 3.5)),
  deepWorkings: strength(2, D('deepWorkings', 4.3)),
  // The Old Engine alone, like banditStockadeBoss: the pool's rooms keep their pacing, the boss is the wall.
  deepWorkingsBoss: strength(2, 7.0),
  // Tier 3
  hauntedMine: strength(3, D('hauntedMine', 3.49)),
  fungalGrotto: strength(3, D('fungalGrotto', 3.04)),
  stormRidge: strength(3, D('stormRidge', 2.68)),
  cinderHollow: strength(3, D('cinderHollow', 2.60)),
  dwarfhold: strength(3, D('dwarfhold', 2.63)),
  witchMarsh: strength(3, D('witchMarsh', 2.65)),
  drownedCrypt: strength(3, D('drownedCrypt', 3.11)),
  // Tier 4
  harpyCliffs: strength(4, D('harpyCliffs', 3.42)),
  thunderPlateau: strength(4, D('thunderPlateau', 2.28)),
  boneField: strength(4, D('boneField', 3.39)),
  orcWarcamp: strength(4, D('orcWarcamp', 2.81)),
  clockworkVault: strength(4, D('clockworkVault', 2.79)),
  frozenLake: strength(4, D('frozenLake', 2.27)),
  giantsHall: strength(4, D('giantsHall', 2.81)),
  // Tier 5
  wyvernPeaks: strength(5, D('wyvernPeaks', 3.10)),
  ossuary: strength(5, D('ossuary', 3.11)),
  stormIsle: strength(5, D('stormIsle', 2.05)),
  ashenCitadel: strength(5, D('ashenCitadel', 2.07)),
  abyssalDepths: strength(5, D('abyssalDepths', 1.74)),
  titanRuins: strength(5, D('titanRuins', 2.13)),
  dragonLair: strength(5, 1.94),
  // The elder dragon alone: eased so the reference team beats it about 55% of the time.
  dragonLairBoss: strength(5, D('dragonLairBoss', 1.16)),
};

export const mobs: MobDef[] = [
  // Tier 1
  mob('giantRat', 'giant rat', S.ratCellar, 8, 3, ['beast'], undefined, 'fast'),
  mob('cellarSpider', 'cellar spider', S.ratCellar, 12, 4, ['vermin', 'beast']),
  mob('ratSwarm', 'rat swarm', S.ratCellar, 18, 5, ['vermin', 'beast'], undefined, 'slow'),
  mob('webling', 'webling', S.spiderBurrow, 8, 3, ['vermin', 'beast'], undefined, 'fast'),
  mob('burrowSpider', 'burrow spider', S.spiderBurrow, 12, 4, ['vermin', 'beast']),
  mob('broodGuard', 'brood guard', S.spiderBurrow, 18, 5, ['vermin', 'beast']),
  mob('restlessBones', 'restless bones', S.oldGraveyard, 8, 3, ['undead']),
  mob('graveRobber', 'grave robber', S.oldGraveyard, 12, 4, ['humanoid']),
  mob('ghoul', 'ghoul', S.oldGraveyard, 18, 5, ['undead']),
  // Tier 1: the chapel crypt
  mob('corpseCrow', 'corpse crow', S.chapelCrypt, 8, 3, ['bird', 'beast'], undefined, 'fast'),
  mob('mourningWisp', 'mourning wisp', S.chapelCrypt, 12, 4, ['spirit', 'undead'], undefined, 'normal', 'magic'),
  mob('chapelWarden', 'chapel warden', S.chapelCrypt, 18, 5, ['undead'], undefined, 'slow'),
  mob('goblinRunt', 'goblin runt', S.goblinWarren, 8, 3, ['goblinoid'], undefined, 'fast'),
  mob('goblin', 'goblin', S.goblinWarren, 14, 4, ['goblinoid']),
  mob('goblinSlinger', 'goblin slinger', S.goblinWarren, 14, 5, ['goblinoid']),
  // The raid leader of the Goblin Trail's camp (act-one-part-1 §3.3): a mini-boss mob, the camp's hardest hitter. PLACEHOLDER, tune.
  mob('goblinRaidLeader', 'goblin raid leader', S.goblinWarren, 30, 5, ['goblinoid']),
  mob('millRat', 'mill rat', S.millRuins, 8, 3, ['beast'], undefined, 'fast'),
  mob('squatter', 'squatter', S.millRuins, 14, 4, ['humanoid']),
  mob('millBrute', 'mill brute', S.millRuins, 16, 5, ['humanoid'], undefined, 'slow'),
  mob('cutpurse', 'cutpurse', S.smugglersCove, 8, 3, ['humanoid'], undefined, 'fast'),
  mob('smuggler', 'smuggler', S.smugglersCove, 14, 4, ['humanoid']),
  mob('coveEnforcer', 'cove enforcer', S.smugglersCove, 16, 5, ['humanoid']),
  mob('guardDog', 'guard dog', S.banditStockade, 10, 4, ['beast'], undefined, 'fast'),
  mob('bandit', 'bandit', S.banditStockade, 16, 5, ['humanoid']),
  mob('banditArcher', 'bandit archer', S.banditStockade, 16, 6, ['humanoid']),
  // Tier 2
  mob('wolfPup', 'wolf pup', S.wolfDen, 8, 3, ['beast'], undefined, 'fast'),
  mob('greyWolf', 'grey wolf', S.wolfDen, 14, 4, ['beast'], undefined, 'fast'),
  mob('direWolf', 'dire wolf', S.wolfDen, 20, 5, ['beast'], undefined, 'fast'),
  // The Hunting Woods' tier 1 copies (act-one-part-2 §2): same names and art, a pool id of their own, at forestEdge's strength.
  mob('forestWolfPup', 'wolf pup', S.forestEdge, 8, 3, ['beast'], undefined, 'fast'),
  mob('forestGreyWolf', 'grey wolf', S.forestEdge, 14, 4, ['beast'], undefined, 'fast'),
  mob('forestThornPiglet', 'thorn piglet', S.forestEdge, 8, 3, ['beast'], 'grass'),
  mob('forestWildBoar', 'wild boar', S.forestEdge, 14, 4, ['beast'], 'grass', 'slow'),
  mob('forestGiantRat', 'giant rat', S.forestEdge, 8, 3, ['beast'], undefined, 'fast'),
  // The deep woods' own (endless woods): a boar that doesn't stop.
  mob('forestBerserkBoar', 'berserk boar', S.forestEdge, 20, 6, ['beast'], 'grass'),
  // Old one-eye, the deep woods' roaming elite (endless woods): about 40 HP and 6 damage. PLACEHOLDER, tune.
  mob('oldOneEye', 'old one-eye', S.forestEdge, 40, 6, ['beast'], undefined, 'fast'),
  // The Ravine's tier 1 copies (act-one-part-3 §3): the spider burrow's and the smugglers' cove's mobs, same names and art, a pool id of their own, at the ravine's strength. PLACEHOLDER, re-tune after cooldowns.
  mob('ravineWebling', 'webling', S.ravineDepths, 8, 3, ['vermin', 'beast'], undefined, 'fast'),
  mob('ravineBurrowSpider', 'burrow spider', S.ravineDepths, 12, 4, ['vermin', 'beast']),
  mob('ravineBroodGuard', 'brood guard', S.ravineDepths, 18, 5, ['vermin', 'beast']),
  mob('ravineCutpurse', 'cutpurse', S.ravineDepths, 8, 3, ['humanoid'], undefined, 'fast'),
  mob('ravineSmuggler', 'smuggler', S.ravineDepths, 14, 4, ['humanoid']),
  // The brood mother, the ravine's X room: about 45 HP and 6 damage before the room's scale — base × ravineDepths × endRoom.scale, nothing else.
  mob('ravineBroodMother', 'brood mother', S.ravineDepths, 45, 6, ['beast', 'vermin']),
  mob('barrowRat', 'barrow rat', S.barrowMounds, 8, 3, ['beast'], undefined, 'fast'),
  mob('barrowWight', 'barrow wight', S.barrowMounds, 14, 4, ['spirit', 'undead'], undefined, 'normal', 'magic'),
  mob('mouldKnight', 'mould knight', S.barrowMounds, 20, 5, ['undead'], undefined, 'slow'),
  mob('thornPiglet', 'thorn piglet', S.boarThicket, 8, 3, ['beast'], 'grass'),
  mob('wildBoar', 'wild boar', S.boarThicket, 14, 4, ['beast'], 'grass', 'slow'),
  mob('briarTusker', 'briar tusker', S.boarThicket, 20, 5, ['beast'], 'grass', 'slow'),
  mob('bogHound', 'bog hound', S.trollBridge, 10, 4, ['beast'], undefined, 'fast'),
  mob('highwayBandit', 'bandit', S.trollBridge, 16, 5, ['humanoid']),
  mob('riverTroll', 'river troll', S.trollBridge, 24, 6, ['brute'], undefined, 'slow'),
  mob('fordLeech', 'ford leech', S.sunkenFord, 8, 3, ['vermin', 'beast'], 'water', 'slow'),
  mob('riverSprite', 'river sprite', S.sunkenFord, 14, 4, ['elemental'], 'water'),
  mob('drownedSoldier', 'drowned soldier', S.sunkenFord, 20, 5, ['undead'], 'water'),
  mob('towerCrow', 'tower crow', S.watchtower, 8, 3, ['bird', 'beast'], undefined, 'fast'),
  mob('deserter', 'deserter', S.watchtower, 16, 5, ['humanoid']),
  mob('towerSergeant', 'tower sergeant', S.watchtower, 22, 6, ['humanoid']),
  mob('ogreBrute', 'ogre brute', S.ogreQuarry, 12, 4, ['brute']),
  mob('rockGolem', 'rock golem', S.ogreQuarry, 20, 5, ['construct']),
  mob('quarryOgre', 'quarry ogre', S.ogreQuarry, 24, 6, ['brute']),
  // Tier 2: the kobold diggings
  mob('koboldDigger', 'kobold digger', S.koboldDiggings, 8, 3, ['goblinoid'], undefined, 'fast'),
  withBlast(mob('koboldSapper', 'kobold sapper', S.koboldDiggings, 12, 4, ['goblinoid']), blastRules.sapper),
  mob('oreBeetle', 'ore beetle', S.koboldDiggings, 16, 4, ['carapace', 'beast'], undefined, 'slow'),
  // Tier 2: the deep workings
  mob('shaftCrawler', 'shaft crawler', S.deepWorkings, 8, 3, ['vermin', 'beast'], undefined, 'fast'),
  mob('oreGolem', 'ore golem', S.deepWorkings, 16, 5, ['construct'], undefined, 'slow'),
  // Tier 3
  mob('ghostBat', 'ghost bat', S.hauntedMine, 8, 3, ['spirit', 'bird', 'beast', 'undead'], undefined, 'fast'),
  mob('skeletonMiner', 'skeleton miner', S.hauntedMine, 14, 4, ['undead']),
  mob('mineGhost', 'mine ghost', S.hauntedMine, 20, 5, ['spirit', 'undead'], undefined, 'normal', 'magic'),
  mob('sporeling', 'sporeling', S.fungalGrotto, 8, 3, ['vermin', 'beast'], 'grass', 'fast'),
  mob('capCrawler', 'cap crawler', S.fungalGrotto, 14, 4, ['carapace', 'beast'], 'grass'),
  mob('mycelTroll', 'mycel troll', S.fungalGrotto, 22, 5, ['brute'], 'grass', 'slow'),
  mob('sparkMoth', 'spark moth', S.stormRidge, 8, 3, ['vermin', 'beast'], 'electric', 'fast'),
  mob('stormHawk', 'storm hawk', S.stormRidge, 14, 4, ['bird', 'beast'], 'electric', 'fast'),
  mob('boltElemental', 'bolt elemental', S.stormRidge, 20, 5, ['elemental'], 'electric'),
  mob('fireImp', 'fire imp', S.cinderHollow, 8, 3, ['elemental'], 'fire', 'fast'),
  mob('magmaSlug', 'magma slug', S.cinderHollow, 16, 4, ['vermin', 'beast'], 'fire', 'slow'),
  mob('emberHound', 'ember hound', S.cinderHollow, 18, 5, ['beast'], 'fire', 'fast'),
  mob('tunnelBeetle', 'tunnel beetle', S.dwarfhold, 10, 3, ['carapace', 'beast']),
  mob('stoneWarden', 'stone warden', S.dwarfhold, 16, 4, ['construct'], undefined, 'slow'),
  mob('runeGolem', 'rune golem', S.dwarfhold, 24, 5, ['construct'], undefined, 'slow'),
  mob('marshToad', 'marsh toad', S.witchMarsh, 8, 3, ['vermin', 'beast'], 'grass'),
  mob('bogling', 'bogling', S.witchMarsh, 14, 4, ['goblinoid'], 'grass'),
  mob('hexedHunter', 'hexed hunter', S.witchMarsh, 18, 5, ['humanoid']),
  mob('cryptEel', 'crypt eel', S.drownedCrypt, 10, 4, ['beast']),
  mob('drownedDead', 'drowned dead', S.drownedCrypt, 16, 5, ['undead']),
  mob('boneKnight', 'bone knight', S.drownedCrypt, 22, 6, ['undead']),
  // Tier 4
  mob('rockLizard', 'rock lizard', S.harpyCliffs, 8, 3, ['dragon', 'beast'], undefined, 'fast'),
  mob('cliffEagle', 'cliff eagle', S.harpyCliffs, 12, 4, ['bird', 'beast'], undefined, 'fast'),
  mob('harpy', 'harpy', S.harpyCliffs, 18, 5, ['bird', 'beast'], undefined, 'fast'),
  mob('stormRam', 'storm ram', S.thunderPlateau, 10, 3, ['beast'], 'electric'),
  mob('thunderbird', 'thunderbird', S.thunderPlateau, 14, 4, ['bird', 'beast'], 'electric', 'fast'),
  mob('skyfallGolem', 'skyfall golem', S.thunderPlateau, 22, 5, ['construct'], 'electric', 'slow'),
  mob('boneCrawler', 'bone crawler', S.boneField, 8, 3, ['undead', 'carapace']),
  mob('fallenLegionary', 'fallen legionary', S.boneField, 16, 5, ['undead']),
  mob('deathCaptain', 'death captain', S.boneField, 22, 6, ['undead']),
  mob('orcGrunt', 'orc grunt', S.orcWarcamp, 12, 4, ['goblinoid']),
  mob('orcRaider', 'orc raider', S.orcWarcamp, 16, 5, ['goblinoid']),
  mob('orcShaman', 'orc shaman', S.orcWarcamp, 16, 6, ['goblinoid', 'caster'], undefined, 'normal', 'magic'),
  mob('brassBeetle', 'brass beetle', S.clockworkVault, 10, 3, ['construct', 'carapace']),
  mob('clockworkGuard', 'clockwork guard', S.clockworkVault, 16, 5, ['construct']),
  mob('vaultAutomaton', 'vault automaton', S.clockworkVault, 24, 6, ['construct'], undefined, 'slow'),
  mob('iceSeal', 'ice seal', S.frozenLake, 10, 3, ['beast'], 'water', 'slow'),
  mob('frostNymph', 'frost nymph', S.frozenLake, 14, 4, ['elemental'], 'water'),
  mob('lakeSerpent', 'lake serpent', S.frozenLake, 22, 6, ['dragon', 'beast'], 'water'),
  mob('giantHound', 'giant hound', S.giantsHall, 12, 4, ['beast'], undefined, 'fast'),
  mob('stoneSentinel', 'stone sentinel', S.giantsHall, 20, 5, ['construct'], undefined, 'slow'),
  mob('hillGiant', 'hill giant', S.giantsHall, 26, 7, ['brute'], undefined, 'slow'),
  // Tier 5
  mob('frostWolf', 'frost wolf', S.wyvernPeaks, 10, 4, ['beast'], undefined, 'fast'),
  mob('mountainTroll', 'mountain troll', S.wyvernPeaks, 20, 5, ['brute'], undefined, 'slow'),
  mob('wyvern', 'wyvern', S.wyvernPeaks, 22, 6, ['dragon', 'beast'], undefined, 'fast'),
  mob('cryptGuard', 'crypt guard', S.ossuary, 10, 4, ['undead']),
  mob('boneLord', 'bone lord', S.ossuary, 18, 5, ['undead']),
  mob('deathKnight', 'death knight', S.ossuary, 24, 6, ['undead'], undefined, 'slow'),
  mob('stormEel', 'storm eel', S.stormIsle, 10, 4, ['beast'], 'electric', 'fast'),
  mob('tempestCaller', 'tempest caller', S.stormIsle, 18, 5, ['caster'], 'electric'),
  mob('thunderDrake', 'thunder drake', S.stormIsle, 22, 6, ['dragon', 'beast'], 'electric', 'fast'),
  mob('flameCultist', 'flame cultist', S.ashenCitadel, 10, 4, ['caster', 'humanoid'], 'fire'),
  mob('cinderGolem', 'cinder golem', S.ashenCitadel, 20, 5, ['construct'], 'fire', 'slow'),
  mob('ashKnight', 'ash knight', S.ashenCitadel, 22, 6, ['undead'], 'fire'),
  mob('deepAngler', 'deep angler', S.abyssalDepths, 10, 4, ['beast'], 'water'),
  mob('abyssalPriest', 'abyssal priest', S.abyssalDepths, 18, 5, ['caster'], 'water'),
  mob('krakenSpawn', 'kraken spawn', S.abyssalDepths, 24, 6, ['beast'], 'water', 'slow'),
  mob('ruinCrawler', 'ruin crawler', S.titanRuins, 10, 4, ['carapace', 'beast']),
  mob('titanShard', 'titan shard', S.titanRuins, 18, 5, ['construct'], 'stone', 'slow'),
  mob('colossusArm', 'colossus arm', S.titanRuins, 24, 6, ['construct'], 'stone', 'slow'),
  mob('dragonCultist', 'dragon cultist', S.dragonLair, 12, 4, ['caster', 'humanoid'], 'fire'),
  mob('drake', 'drake', S.dragonLair, 20, 6, ['dragon', 'beast'], 'fire', 'fast'),
  mob('fireElemental', 'fire elemental', S.dragonLair, 22, 6, ['elemental'], 'fire'),
];

export const bosses: BossDef[] = [
  boss('ratKing', 'rat king', S.ratCellar, 45, 6, ['vermin', 'beast']),
  boss('broodMother', 'brood mother', S.spiderBurrow, 45, 6, ['vermin', 'beast'], undefined, undefined, 'slow'),
  boss('graveLord', 'grave lord', S.oldGraveyard, 45, 6, ['undead', 'caster'], undefined, undefined, 'normal', 'magic'),
  boss('hollowSexton', 'hollow sexton', S.chapelCrypt, 50, 6, ['undead', 'caster'], undefined, undefined, 'normal', 'magic'),
  boss('goblinChief', 'goblin chief', S.goblinWarren, 60, 7, ['goblinoid']),
  boss('millOgre', 'mill ogre', S.millRuins, 60, 7, ['brute'], undefined, undefined, 'slow'),
  boss('smugglerQueen', 'smuggler queen', S.smugglersCove, 60, 7, ['humanoid']),
  boss('banditCaptain', 'bandit captain', S.banditStockadeBoss, 110, 9, ['humanoid'], 'enrage'),
  boss('alphaWolf', 'alpha wolf', S.wolfDen, 55, 7, ['beast'], undefined, undefined, 'fast'),
  boss('barrowKing', 'barrow king', S.barrowMounds, 55, 7, ['spirit', 'undead']),
  boss('thicketBoar', 'great thicket boar', S.boarThicket, 55, 7, ['beast'], undefined, 'grass', 'slow'),
  boss('bridgeTroll', 'bridge troll', S.trollBridge, 70, 8, ['brute'], undefined, undefined, 'slow'),
  boss('fordHag', 'ford hag', S.sunkenFord, 70, 8, ['caster'], undefined, 'water'),
  boss('turncoatKnight', 'turncoat knight', S.watchtower, 70, 8, ['humanoid']),
  boss('ogreChieftain', 'ogre chieftain', S.ogreQuarry, 120, 10, ['brute'], 'sweep', undefined, 'slow'),
  boss('koboldBlastmaster', 'kobold blastmaster', S.koboldDiggings, 55, 7, ['goblinoid'], 'sweep'),
  boss('oldEngine', 'the old engine', S.deepWorkingsBoss, 75, 8, ['construct'], 'enrage', undefined, 'slow'),
  boss('mineWraith', 'mine wraith', S.hauntedMine, 55, 7, ['spirit', 'undead'], undefined, undefined, 'normal', 'magic'),
  boss('sporeQueen', 'spore queen', S.fungalGrotto, 55, 7, ['vermin'], undefined, 'grass'),
  boss('stormRoc', 'storm roc', S.stormRidge, 55, 7, ['bird', 'beast'], undefined, 'electric', 'fast'),
  boss('ashWyrm', 'ash wyrm', S.cinderHollow, 70, 8, ['dragon', 'beast'], undefined, 'fire'),
  boss('forgeGuardian', 'forge guardian', S.dwarfhold, 70, 8, ['construct'], undefined, undefined, 'slow'),
  boss('marshWitch', 'marsh witch', S.witchMarsh, 70, 8, ['caster'], 'enrage', 'grass'),
  boss('lichOfTheDeep', 'lich of the deep', S.drownedCrypt, 125, 10, ['undead', 'caster'], 'enrage', undefined, 'normal', 'magic'),
  boss('harpyMatriarch', 'harpy matriarch', S.harpyCliffs, 55, 7, ['bird', 'beast'], 'sweep', undefined, 'fast'),
  boss('thunderTitan', 'thunder titan', S.thunderPlateau, 55, 7, ['brute'], 'sweep', 'electric', 'slow'),
  boss('boneGeneral', 'bone general', S.boneField, 55, 7, ['undead'], 'enrage'),
  boss('orcWarlord', 'orc warlord', S.orcWarcamp, 75, 8, ['goblinoid'], 'enrage'),
  boss('clockworkWarden', 'clockwork warden', S.clockworkVault, 75, 8, ['construct'], 'sweep', undefined, 'slow'),
  boss('iceWyrm', 'ice wyrm', S.frozenLake, 75, 8, ['dragon', 'beast'], undefined, 'water'),
  boss('giantKing', 'giant king', S.giantsHall, 130, 11, ['brute'], 'sweep', undefined, 'slow'),
  boss('wyvernQueen', 'wyvern queen', S.wyvernPeaks, 60, 8, ['dragon', 'beast'], 'sweep', undefined, 'fast'),
  boss('ossuaryKing', 'ossuary king', S.ossuary, 60, 8, ['undead'], 'enrage'),
  boss('stormcaller', 'stormcaller', S.stormIsle, 60, 8, ['caster'], 'sweep', 'electric'),
  boss('ashLord', 'ash lord', S.ashenCitadel, 80, 9, ['caster'], 'enrage', 'fire'),
  boss('abyssalHorror', 'abyssal horror', S.abyssalDepths, 80, 9, ['beast'], 'sweep', 'water', 'slow'),
  boss('titanHeart', 'titan heart', S.titanRuins, 80, 9, ['construct'], 'enrage', 'stone', 'slow'),
  boss('elderDragon', 'elder dragon', S.dragonLairBoss, 140, 12, ['dragon', 'beast'], 'sweep', 'fire'),
];

export const mobById: Record<string, MobDef> = Object.fromEntries(mobs.map((m) => [m.id, m]));
export const bossById: Record<string, BossDef> = Object.fromEntries(bosses.map((b) => [b.id, b]));

// The clock's archetypes (doc/design/per-character-clocks.md, section 5): each
// main tag paces on the shared Speed curve, so its action time lands in the
// design's band — swarm 2.5–3.0 s, soldier 3.5–4.5 s, brute 5.0–6.5 s,
// caster 4.0–5.0 s, boss 3.0–5.0 s. Round mode keeps the `speed` field above.

/** The archetype an enemy's main tag puts it in. */
export type Archetype = 'swarm' | 'soldier' | 'brute' | 'caster';

const archetypeTags: Record<Archetype, Tag[]> = {
  swarm: ['vermin', 'bird', 'goblinoid', 'beast'],
  soldier: ['humanoid', 'undead'],
  brute: ['brute', 'construct', 'carapace'],
  caster: ['caster', 'elemental', 'spirit', 'dragon'],
};

export const archetypeOf = (def: MobDef | BossDef): Archetype => {
  const main = def.tags[0];
  for (const [archetype, tags] of Object.entries(archetypeTags) as [Archetype, Tag[]][]) if (tags.includes(main)) return archetype;
  return 'soldier';
};

/** Base Speed on the clock's curve per archetype, adjusted by the enemy's speed class. */
const archetypeClockSpeed: Record<Archetype, Record<SpeedClass, number>> = {
  swarm: { slow: 14, normal: 16, fast: 21 },
  soldier: { slow: 4, normal: 6, fast: 8 },
  brute: { slow: -1, normal: 1, fast: 3 },
  caster: { slow: 2, normal: 4, fast: 6 },
};

const bossClockSpeed: Record<SpeedClass, number> = { slow: 5, normal: 8, fast: 11 };

/** The speed class a def was written with, recovered from its `speed` and tier. */
const speedClassOf = (def: MobDef | BossDef, tier: number): SpeedClass => {
  const perTier = enemySpeedRules.speedPerTier * (tier - 1);
  if (def.speed === enemySpeedRules.fast + perTier) return 'fast';
  if (def.speed === enemySpeedRules.slow + perTier) return 'slow';
  return 'normal';
};

/** An enemy's Speed on the clock's curve (clock mode): archetype base by its speed class, one per tier above the first. */
export const clockSpeedOf = (def: MobDef | BossDef, tier: number, isBoss = false): number => {
  const speedClass = speedClassOf(def, tier);
  const base = isBoss || 'effect' in def ? bossClockSpeed[speedClass] : archetypeClockSpeed[archetypeOf(def)][speedClass];
  return base + enemySpeedRules.speedPerTier * (tier - 1);
};

/** Whether an enemy's hit is a big one that telegraphs with a wind-up: a blast charge, brute and caster hits, and a boss's specials. */
export const isBigHit = (def: MobDef | BossDef, isBoss = false): boolean =>
  isBoss || 'effect' in def ? (def as BossDef).effect === 'sweep' : !!def.blast || archetypeOf(def) === 'brute' || archetypeOf(def) === 'caster';

/**
 * The kind of move an enemy's intent shows (the badge frame's colour): a plain hit, a heavy or area blow
 * (a wind-up, a sweep, a thrown charge), a debuff on a hero, or a move that helps its own side (the Toll).
 * No enemy move only debuffs yet: a water hit's chill rides on a plain hit.
 */
export type EnemyMove = 'hit' | 'heavy' | 'area' | 'debuff' | 'support';

/** The move an enemy's next attack makes: a boss's sweep and a thrown charge reach everyone, the other big hits land heavy. */
export const moveOf = (def: MobDef | BossDef, isBoss = false): EnemyMove =>
  def.blast || ((isBoss || 'effect' in def) && (def as BossDef).effect === 'sweep') ? 'area' : isBigHit(def, isBoss) ? 'heavy' : 'hit';

/** The name the fight ticker shows while an enemy winds up. */
export const windUpNameOf = (def: MobDef | BossDef, isBoss = false): string => {
  if (isBoss || 'effect' in def) return (def as BossDef).effect === 'sweep' ? 'Sweep' : 'Heavy blow';
  if (def.blast) return 'Lit charge';
  const archetype = archetypeOf(def);
  return archetype === 'brute' ? 'Crushing blow' : archetype === 'caster' ? 'Hex' : 'Heavy blow';
};

/** Boss levers on the clock (doc section 5): enrage adds haste below half HP; the boss's allies catch its speed aura. */
export const bossClockRules = {
  enrageHaste: 1.25,
  auraHaste: 1.15,
  /** Bosses that roar once when they first drop below `atHpShare` of their HP: every hero's gauge restarts from 0. */
  roar: { bosses: ['ratKing', 'goblinChief'] as string[], atHpShare: 0.5 },
};

/**
 * Boss events on the clock, the first time the boss crosses each HP share
 * (src/game/expeditions/simulate.ts): `toll` winds up a named blow that deals no
 * damage but raises every waiting mound and may summon; `lightFuses` starts
 * every standing blast mob's wind-up at once and may summon one.
 */
export const bossEventRules = {
  hollowSexton: { kind: 'toll', atHpShares: [0.66, 0.33], name: 'Toll', summon: 'restlessBones', summonBelowAllies: 2, maxSummons: 2 },
  koboldBlastmaster: { kind: 'lightFuses', atHpShares: [0.5], summon: 'koboldSapper', maxSummons: 1 },
} as const;

export type BossEventRule = (typeof bossEventRules)[keyof typeof bossEventRules];
