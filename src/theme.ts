// Shared UI colours: see `ui` below.

/** Border widths of the pixel-art frames: a dark outline, then a bevel inside it. */
export const pixel = { outline: 3, bevel: 3 };

export const fonts = {
  /** Loaded in `app/_layout.tsx` from `assets/fonts/FantaisieArtistique.ttf`. */
  body: 'FantaisieArtistique',
  /** Body text and numbers, loaded from `@expo-google-fonts/alegreya`. */
  serif: 'Alegreya_500Medium',
  serifBold: 'Alegreya_700Bold',
};

/**
 * The worn palette: a fallen world of ruins, old blood and smoke. Nothing
 * shines; every colour is faded, soot-dark and a little rusted. Every screen
 * sits on the same soot brown as the inventory and the character sheet.
 */
export const ui = {
  /** Every screen's background. */
  background: '#161010',
  /** Panels, cards, rooms. */
  surface: '#1E1918',
  /** Buttons, figures: a step out of the dark. */
  surfaceRaised: '#29221F',
  /** A chosen card or room: an old bloodstain. */
  surfaceSelected: '#31211D',
  /** The near-black outline around frames. */
  outline: '#070505',
  /** Frame and socket edges: ash. */
  rim: '#3F3633',
  /** Bevel edges drawn over any fill colour, for the frames: barely there, nothing polished. */
  bevelLight: 'rgba(255,240,225,0.06)',
  bevelDark: 'rgba(0,0,0,0.5)',
  /** Old bone text, and its fainter kin. */
  text: '#BDB2A5',
  textMuted: '#7A6F67',
  /** Dried blood, gone brown: the accent of danger, the way out, the focus. */
  blood: '#4E1A16',
  bloodLight: '#6E2A22',
  /** Tarnished brass: what's ready, what's worth a look. */
  gild: '#8C7D62',
  /** Faded rust-red, for text that warns. */
  danger: '#9C4A3C',
  goodText: '#7D8A66',
  keyword: '#848C99',
  hp: '#5E211C',
  hpLow: '#8F5A2E',
};

/**
 * The inventory's slot grid, sampled from its reference mock-up: near-black
 * cells lit softly from just above the centre, with a bevelled rim (light
 * top-left, dark bottom-right) and a faint inner line. The rest of the game
 * takes its charcoal from here.
 */
export const slotGrid = {
  fill: 'radial-gradient(ellipse farthest-corner at 50% 45%, #241C1C 0%, #140D0D 60%, #0C0707 100%)',
  rimTop: '#5E5050',
  rimLeft: '#433838',
  rimRight: '#2B2221',
  /** Darker than the sides but still lighter than the background, so the socket's bottom edge reads instead of fading out. */
  rimBottom: '#2A2120',
  innerLine: '#1C1413',
};

/** Worn bronze, for the frames of the hero sheet (assets/images/bronze). */
export const bronze = {
  body: '#8A6A3F',
  highlight: '#B58F5A',
  shadow: '#4A3520',
  patina: '#4F7D68',
};

/** The hall's worn bronze nav bar: ink on the metal, its lit entry, the gold tick over it. */
export const nav = {
  /** Labels stamped into the metal: dark ink with a faint light edge under it. */
  ink: '#24170C',
  inkOn: '#0E0905',
  inkShadow: 'rgba(255,235,200,0.35)',
  /** The selected slot is rubbed bright: a warm highlight, a lit top line and a dark bottom line. */
  polish: 'rgba(255,214,140,0.22)',
  polishTop: '#D6AE72',
  polishBottom: '#4A3520',
  /** The gold bar along the selected slot's top edge, and the shadow under it. */
  tick: '#FFD27A',
  tickShadow: '#7A5A20',
  /** The safe-area strip under the bar. */
  under: '#4A3520',
};

/** The hero sheet's equipment card and its drawer. */
export const sheet = {
  divider: '#544B47',
  xpFill: '#84755C',
  emptyDash: '#3A3230',
  portraitGlow: 'radial-gradient(circle closest-side, #2A201D 0%, rgba(42,32,29,0) 100%)',
  drawerFill: 'linear-gradient(180deg, #211B1A 0%, #1A1514 100%)',
  better: '#8FBF6A',
  worse: '#C8604C',
  /** Item names, by rarity. */
  rarityText: { common: '#BDB2A5', uncommon: '#7FB35A', rare: '#6C9AD0', legendary: '#C9A24A' },
};
