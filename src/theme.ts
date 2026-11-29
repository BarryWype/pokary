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
  fill: 'radial-gradient(ellipse farthest-corner at 50% 40%, #241C1C 0%, #120B0B 55%, #060101 100%)',
  rimTop: '#5E5050',
  rimLeft: '#433838',
  rimRight: '#2B2221',
  rimBottom: '#110D0D',
  innerLine: '#1C1413',
};
