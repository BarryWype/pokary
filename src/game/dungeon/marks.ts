import type { Room, RoomType } from './types';

/** What a cleared room shows on the map: its type, or the gatekeeper's and the wing ends' own marks. */
export type RoomMark = RoomType | 'gate' | 'keyRoom';

export function roomMark(room: Pick<Room, 'type' | 'zone' | 'keyFor'>): RoomMark {
  if (room.keyFor) return 'keyRoom';
  if (room.zone === 'gate' && room.type === 'fight') return 'gate';
  return room.type;
}
