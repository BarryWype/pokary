import type { ImageSourcePropType } from 'react-native';

import type { RoomMark } from '@/game/dungeon/marks';
import type { RoomType } from '@/game/dungeon/types';

/** The map's room icons and names (a room shows its look only once visited). */
export const roomLooks: Record<RoomType, { emoji: string; name: string }> = {
  start: { emoji: '🏁', name: 'Way in' },
  fight: { emoji: '⚔️', name: 'Fight' },
  loot: { emoji: '💰', name: 'Loot' },
  trap: { emoji: '🪤', name: 'Trap' },
  nothing: { emoji: '🕸️', name: 'Nothing here' },
  boss: { emoji: '👑', name: 'Boss' },
};

/** The map's icon for a cleared room, by its mark (game/dungeon/marks.ts); an unexplored room shows a question mark. */
export const roomMarks: Record<RoomMark, { icon: ImageSourcePropType; name: string }> = {
  start: { icon: require('../../assets/icons/abilities-scaled/war-banner.png'), name: 'Way in' },
  fight: { icon: require('../../assets/icons/abilities-scaled/sword-clash.png'), name: 'Fight' },
  loot: { icon: require('../../assets/icons/abilities-scaled/gold-pile.png'), name: 'Loot' },
  trap: { icon: require('../../assets/icons/abilities-scaled/rope-snare.png'), name: 'Trap' },
  nothing: { icon: require('../../assets/icons/abilities-scaled/dust-cloud.png'), name: 'Nothing here' },
  boss: { icon: require('../../assets/icons/relics/banner-black-crown.png'), name: 'Boss' },
  gate: { icon: require('../../assets/icons/abilities-scaled/stone-tower.png'), name: 'The gatekeeper' },
  keyRoom: { icon: require('../../assets/images/map/key.png'), name: 'A key holder' },
};

/** The map's other pixel art. */
export const mapArt = {
  stone: require('../../assets/images/map/stone.png'),
  key: require('../../assets/images/map/key.png'),
  padlock: require('../../assets/images/map/padlock.png'),
  torch: require('../../assets/icons/relics/candle-holder.png'),
  gold: require('../../assets/icons/abilities-scaled/gold-pile.png'),
  lockpicks: require('../../assets/icons/relics/lockpicks.png'),
};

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
