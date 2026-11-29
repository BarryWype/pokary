import type { RoomType } from '@/game/dungeon/types';
import type { Danger } from '@/game/dungeon/run';

/** The map's room icons and names. */
export const roomLooks: Record<RoomType, { emoji: string; name: string }> = {
  start: { emoji: '🏁', name: 'Way in' },
  fight: { emoji: '⚔️', name: 'Fight' },
  elite: { emoji: '💀', name: 'Elite' },
  miniBoss: { emoji: '👹', name: 'Mini-boss' },
  gatekeeper: { emoji: '🛡️', name: 'Gatekeeper' },
  trap: { emoji: '🪤', name: 'Trap' },
  event: { emoji: '❓', name: 'Event' },
  camp: { emoji: '🔥', name: 'Camp' },
  shrine: { emoji: '⛩️', name: 'Shrine' },
  cache: { emoji: '💰', name: 'Cache' },
  pedlar: { emoji: '🛒', name: 'Pedlar' },
  boss: { emoji: '👑', name: 'Boss' },
};

export const dangerLooks: Record<Danger, { color: string; name: string }> = {
  safe: { color: '#4E9A3E', name: 'Safe' },
  risky: { color: '#D98A2E', name: 'Risky' },
  deadly: { color: '#C9473A', name: 'Deadly' },
};

/** Fight screen speeds. */
export const fightSpeeds = [1, 2] as const;
