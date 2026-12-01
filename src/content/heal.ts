/** Healing at the inn (doc/design/act-one-part-1-prompt.md §5). All prices are placeholders to tune. */
export const healRules = {
  /** Full price per HP missing. PLACEHOLDER, tune. */
  goldPerHp: 0.3,
  /** A scratch still costs a coin. PLACEHOLDER, tune. */
  minPerHero: 1,
  /** Odda's lifelong discount: half price, never free. PLACEHOLDER, tune. */
  oddaDiscount: 0.5,
} as const;
