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
