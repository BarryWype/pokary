/** Washing up at the inn: a free heal for injured heroes, paid in scrubbing. */

export const dishesRules = {
  /** Plates to wash before the innkeeper patches the squad up. */
  plates: 5,
  /** A plate is done at this share of grime removed. */
  cleanTarget: 0.95,
  /** The plate's grime grid, cells per side (the plate is the inscribed circle). */
  grid: 20,
  /** Brush radius, in cells. */
  brush: 1.6,
  /** Dirt removed per cell of finger travel under the brush (dirt runs 0..1). */
  wipePerCell: 0.35,
  /** Grime blobs per plate, min..max. */
  blobs: [3, 6] as [number, number],
};

export type PlateKind = 'trencher' | 'pewter' | 'clay';

/** A plate's pixel colours: rim ring, inner ring, the well, and the bevel's lit and shaded edges. */
export const plateKinds: Record<PlateKind, { name: string; rim: string; ring: string; well: string; light: string; dark: string }> = {
  trencher: { name: 'Wooden trencher', rim: '#8A6A3F', ring: '#6B4E2A', well: '#54391F', light: '#B58F5A', dark: '#33240F' },
  pewter: { name: 'Pewter plate', rim: '#9AA3AD', ring: '#6E7680', well: '#4E555E', light: '#C9D2DA', dark: '#33383E' },
  clay: { name: 'Clay bowl', rim: '#B0714A', ring: '#8A5533', well: '#66391F', light: '#D89A6B', dark: '#452712' },
};

/** Grime colours, by blob: sauce smears, grease rings, crumbs. */
export const grimeColors = { sauce: '#4E1A16', grease: '#8A6A2F', crumb: '#2B1D12' } as const;

export type GrimeKind = keyof typeof grimeColors;

/** All the kitchen's words. */
export const dishesText = {
  title: 'The kitchen',
  flavour: 'Scrub these and I’ll see to your lot. Clean, mind — I can tell.',
  washOfferTitle: 'Help in the kitchen',
  washOfferLine: 'Wash the dishes and the innkeeper will patch up your injured heroes.',
  washButton: 'Wash up',
  plateOf: (done: number, total: number) => `Plate ${done} / ${total}`,
  resultTitle: 'The innkeeper patches up your heroes',
  resultBack: 'Back to the hall',
  summaryHint: 'Or help in the kitchen at the inn to heal them now.',
  overviewHint: 'Everyone’s hurt. The innkeeper at the inn might help.',
  plateLabel: (done: number, total: number, pct: number) => `Plate ${done} of ${total}, ${pct}% clean`,
  scrubAction: 'Scrub',
};
