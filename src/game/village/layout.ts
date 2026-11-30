import { shopArtExtent, villageFrieze, villageLayoutRules as R } from '@/content/village';

import type { InnTier } from '../types';

// The village frieze's layout, computed from the visible width so the key
// rule holds on every phone: with the inn centred, the left 15% of the shop's
// art is visible at the right edge (the hint that the strip pans), and the
// west rubble site sits just out of view on the left. The same maths as
// `layoutFor` in doc/guild-hall/source/art.js; the tuning numbers live in
// content/village.ts. Adding a building later is data: the sites are a list,
// and the fog sits past the outermost thing in it.

export type VillageSite = { id: 'west' | 'east'; cx: number };

export type VillageLayout = {
  /** The world's width in wu. */
  width: number;
  /** The visible width in wu (the frieze's width in pt / 2). */
  viewWu: number;
  inn: { cx: number; tier: InnTier };
  shop: { cx: number };
  lamp: { cx: number };
  sites: VillageSite[];
  /** The fog spans, in wu, at the two ends of the world. */
  fog: { left: [number, number]; right: [number, number] };
};

/** The layout for a frieze `viewWu` wide, at the inn's `tier` (the tier never moves anything). */
export function villageLayout(viewWu: number, tier: InnTier): VillageLayout {
  const SHOP_LEFT = shopArtExtent.left;
  const SHOP_RIGHT = shopArtExtent.right;
  const shopW = SHOP_RIGHT - SHOP_LEFT;
  const westCx = R.margin;
  const innCx = westCx + R.siteHalf + Math.max(viewWu / 2, R.minInnView) + R.innGap;
  let shopLeft = innCx + viewWu / 2 - R.shopPeek * shopW; // 15% of the shop in view
  shopLeft = Math.max(shopLeft, innCx + R.minShopGap); // room for the fully grown inn
  shopLeft = Math.min(shopLeft, innCx + R.maxShopGap); // tablets: don't drift away
  const shopCx = Math.round(shopLeft - SHOP_LEFT);
  const eastCx = shopCx + SHOP_RIGHT + R.eastGap;
  const width = Math.round(eastCx + R.siteHalf + R.margin - R.widthTrim);
  return {
    width,
    viewWu,
    inn: { cx: Math.round(innCx), tier },
    shop: { cx: shopCx },
    lamp: { cx: Math.round((innCx + R.lampInnGap + shopLeft) / 2) },
    sites: [
      { id: 'west', cx: westCx },
      { id: 'east', cx: eastCx },
    ],
    fog: { left: [0, villageFrieze.fogWu], right: [width - villageFrieze.fogWu, width] },
  };
}
