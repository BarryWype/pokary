/** What an event choice does to the run. */
export type EventEffect =
  | { kind: 'hurt'; pct: number }
  | { kind: 'heal'; pct: number }
  | { kind: 'gold'; amount: number }
  | { kind: 'torches'; amount: number }
  | { kind: 'charges'; amount: number }
  | { kind: 'boon' };

export type RoomEvent = {
  id: string;
  name: string;
  emoji: string;
  text: string;
  choices: { label: string; effects: EventEffect[]; needsGold?: number }[];
};

export const roomEvents: RoomEvent[] = [
  {
    id: 'collapsedTunnel',
    name: 'Collapsed tunnel',
    emoji: '🪨',
    text: 'Rubble blocks a side passage. Something glints behind it.',
    choices: [
      { label: 'Dig through (everyone loses 10% HP, +20 gold)', effects: [{ kind: 'hurt', pct: 0.1 }, { kind: 'gold', amount: 20 }] },
      { label: 'Leave it', effects: [] },
    ],
  },
  {
    id: 'glowingMushrooms',
    name: 'Glowing mushrooms',
    emoji: '🍄',
    text: 'A grove of pale mushrooms lights the cave wall.',
    choices: [
      { label: 'Eat them (everyone heals 25%)', effects: [{ kind: 'heal', pct: 0.25 }] },
      { label: 'Pack them (+1 consumable charge each)', effects: [{ kind: 'charges', amount: 1 }] },
    ],
  },
  {
    id: 'lostLantern',
    name: 'Lost lantern',
    emoji: '🏮',
    text: 'A miner’s lantern lies by an old offering bowl.',
    choices: [
      { label: 'Take the oil (+2 torches)', effects: [{ kind: 'torches', amount: 2 }] },
      { label: 'Leave 10 gold in the bowl (a boon)', effects: [{ kind: 'gold', amount: -10 }, { kind: 'boon' }], needsGold: 10 },
    ],
  },
];

export const roomEventById: Record<string, RoomEvent> = Object.fromEntries(roomEvents.map((e) => [e.id, e]));
