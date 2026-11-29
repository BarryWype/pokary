import type { ImageSourcePropType } from 'react-native';

import type { RoomType } from '@/game/dungeon/types';
import type { Tag } from '@/game/types';

/** The map's room icons and names (a room shows its look only once visited). */
export const roomLooks: Record<RoomType, { emoji: string; name: string }> = {
  start: { emoji: '🏁', name: 'Way in' },
  fight: { emoji: '⚔️', name: 'Fight' },
  loot: { emoji: '💰', name: 'Loot' },
  trap: { emoji: '🪤', name: 'Trap' },
  nothing: { emoji: '🕸️', name: 'Nothing here' },
  boss: { emoji: '👑', name: 'Boss' },
};

/** The map's mark for a lit room you have walked through; an unexplored room shows a plain question mark. */
export const exploredRoomIcon = require('../../assets/icons/relics/candle-holder.png');

/** Fight screen speeds. */
export const fightSpeeds = [1, 2] as const;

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
