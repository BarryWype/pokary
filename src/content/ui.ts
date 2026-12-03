import type { ImageSourcePropType } from 'react-native';

import type { RoomMark } from '@/game/dungeon/marks';
import type { RoomType } from '@/game/dungeon/types';
import type { StatKey, Tag } from '@/game/types';

/** The map's room icons and names (a room shows its look only once visited). */
export const roomLooks: Record<RoomType, { emoji: string; name: string }> = {
  start: { emoji: '🏁', name: 'Way in' },
  fight: { emoji: '⚔️', name: 'Fight' },
  loot: { emoji: '💰', name: 'Loot' },
  trap: { emoji: '🪤', name: 'Trap' },
  nothing: { emoji: '🕸️', name: 'Nothing here' },
  boss: { emoji: '👑', name: 'Boss' },
  felledTree: { emoji: '🪓', name: 'A felled tree' },
  rockfall: { emoji: '🪨', name: 'A rockfall' },
  deeper: { emoji: '🌲', name: 'Deeper in' },
};

/** The map's icon for a cleared room, by its mark (game/dungeon/marks.ts); an unexplored room shows a question mark. */
export const roomMarks: Record<RoomMark, { icon: ImageSourcePropType; name: string }> = {
  start: { icon: require('../../assets/icons/abilities-scaled/war-banner.png'), name: 'Way in' },
  fight: { icon: require('../../assets/icons/abilities-scaled/sword-clash.png'), name: 'Fight' },
  loot: { icon: require('../../assets/icons/abilities-scaled/gold-pile.png'), name: 'Loot' },
  trap: { icon: require('../../assets/icons/abilities-scaled/rope-snare.png'), name: 'Trap' },
  nothing: { icon: require('../../assets/icons/abilities-scaled/dust-cloud.png'), name: 'Nothing here' },
  boss: { icon: require('../../assets/icons/relics/banner-black-crown.png'), name: 'Boss' },
  felledTree: { icon: require('../../assets/images/map/felled_tree.png'), name: 'A felled tree' },
  rockfall: { icon: require('../../assets/images/map/rockfall.png'), name: 'A rockfall' },
  deeper: { icon: require('../../assets/icons/abilities-scaled/green-vines.png'), name: 'Deeper in' },
  gate: { icon: require('../../assets/icons/abilities-scaled/stone-tower.png'), name: 'The gatekeeper' },
  keyRoom: { icon: require('../../assets/images/map/key.png'), name: 'A key holder' },
};

/** What each cleared-room mark means, for the map's legend (content strings). */
export const roomMarkHints: Record<RoomMark, string> = {
  start: 'The way in: where the run begins, and where a wipe sends you back.',
  fight: 'A fight room. Cleared rooms can be walked back through freely.',
  loot: 'A loot room: what you found is banked when the run ends.',
  trap: 'A trap room: answer the Traps threat, or take the hit.',
  nothing: 'An empty room.',
  boss: 'The boss room: its door needs every key.',
  felledTree: 'A felled tree: its timber is banked when the run ends.',
  rockfall: 'A rockfall: loose ledges — answer the Traps threat or take the hit, and its stone is banked when the run ends.',
  deeper: 'The way deeper: light a campfire with your meat, then go on to the next stretch, where the packs are bigger.',
  gate: 'The gatekeeper: a fight guarding a wing of the dungeon.',
  keyRoom: 'A key holder guards a key; the boss door needs them all.',
};

/** The map's other pixel art. */
export const mapArt = {
  stone: require('../../assets/images/map/stone.png'),
  graveSoil: require('../../assets/images/map/grave_soil.png'),
  mineRock: require('../../assets/images/map/mine_rock.png'),
  key: require('../../assets/images/map/key.png'),
  padlock: require('../../assets/images/map/padlock.png'),
  /** A rubble-blocked door, where a padlock would be. */
  rubble: require('../../assets/images/map/rubble.png'),
  torch: require('../../assets/icons/relics/candle-holder.png'),
  gold: require('../../assets/icons/abilities-scaled/gold-pile.png'),
  lockpicks: require('../../assets/icons/relics/lockpicks.png'),
  /** The cries' exit marker on a woods run (act-one-part-3 §2): a rope, with its arrow. */
  criesRope: require('../../assets/icons/abilities-scaled/rope-snare.png'),
};

/** The fight screen's own pixel art. */
export const fightArt = {
  /** A downed restless enemy waiting to rise: a mound with a tilted marker, where its token was. */
  mound: require('../../assets/images/fight/grave_mound.png'),
};

/**
 * The enemy intent badge's colours, in the worn palette but lit enough to read at a glance: the frame by
 * the move (heavy and area blows share the warning orange), the number and the dotted target line by the
 * damage type (Power meets Armour, Magic meets Resistance), and the number in red when the hit would knock
 * its hero out.
 */
export const intentLooks = {
  move: { hit: '#6E6259', heavy: '#C4702F', area: '#C4702F', debuff: '#7E9A45', support: '#4F8C88' },
  damage: { power: '#D2C7B8', magic: '#A08BE0' },
  lethal: '#E2483A',
} as const;

/** Fight screen speeds. */
export const fightSpeeds = [1, 2] as const;

/** A stat's pixel icon (PQ's system symbols): shown beside the stat's value on hero cards. */
export const statIcons: Record<StatKey, ImageSourcePropType> = {
  hp: require('../../assets/icons/rpg/amulet-ruby-heart.png'),
  power: require('../../assets/icons/rpg/dual-steel-swords.png'),
  magic: require('../../assets/icons/rpg/gem-purple.png'),
  armour: require('../../assets/icons/rpg/shield-iron-heater.png'),
  resistance: require('../../assets/icons/magic/charm-shield.png'),
  evasion: require('../../assets/icons/magic/part-blue-feather.png'),
  speed: require('../../assets/icons/rpg/boots-leather.png'),
  crit: require('../../assets/icons/rpg/dagger-stiletto.png'),
};

/** A stat's name, beside its icon where there is room for words (the fight's hero panel). */
export const statNames: Record<StatKey, string> = {
  hp: 'HP',
  power: 'Power',
  magic: 'Magic',
  armour: 'Armour',
  resistance: 'Resistance',
  evasion: 'Evasion',
  speed: 'Speed',
  crit: 'Crit',
};

/** The hero sheet's slot names. */
export const slotNames = {
  weapon: 'Weapon',
  armor: 'Armour',
  helmet: 'Helmet',
  offhand: 'Off-hand',
  consumable: 'Consumable',
  potion: 'Second potion',
  trinket: 'Trinket',
} as const;

/** The fight screen's enemy tokens, by the enemy's main tag (its first); anything else gets `default`. */
type EnemyLook = { emoji: string; icon?: ImageSourcePropType };
export const enemyLooks: Partial<Record<Tag, EnemyLook>> & { default: EnemyLook } = {
  undead: { emoji: '💀', icon: require('../../assets/icons/abilities-scaled/skull.png') },
  beast: { emoji: '🐺', icon: require('../../assets/icons/abilities-scaled/claw-marks.png') },
  bird: { emoji: '🦅' },
  vermin: { emoji: '🐀' },
  carapace: { emoji: '🦂' },
  spirit: { emoji: '👻', icon: require('../../assets/icons/abilities-scaled/bat-moon.png') },
  goblinoid: { emoji: '👺' },
  humanoid: { emoji: '🗡️', icon: require('../../assets/icons/abilities-scaled/crossed-daggers.png') },
  brute: { emoji: '👹' },
  construct: { emoji: '🗿', icon: require('../../assets/icons/abilities-scaled/stone-tower.png') },
  dragon: { emoji: '🐉' },
  caster: { emoji: '🧙', icon: require('../../assets/icons/abilities-scaled/fire-vortex.png') },
  elemental: { emoji: '🌪️', icon: require('../../assets/icons/abilities-scaled/water-vortex.png') },
  default: { emoji: '👹' },
};
