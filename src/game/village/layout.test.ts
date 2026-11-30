import { shopArtExtent, villageBoxes, villageLayoutRules as R } from '@/content/village';

import { villageLayout } from './layout';

const SHOP_W = shopArtExtent.right - shopArtExtent.left;
const INN_BOX_HALF = 48; // the inn's box is x −48 … +48 at every stage
const WS_BOX_RIGHT = villageBoxes.workshop.x + villageBoxes.workshop.w; // the workshop's right edge, in wu from the site's centre

/** With the inn centred, how much of the shop's art (−33…+24) is in view. */
const shopShareInView = (viewWu: number) => {
  const l = villageLayout(viewWu, 0);
  const viewLeft = l.inn.cx - viewWu / 2;
  const viewRight = viewLeft + viewWu;
  const artLeft = l.shop.cx + shopArtExtent.left;
  const artRight = l.shop.cx + shopArtExtent.right;
  return Math.max(0, Math.min(viewRight, artRight) - Math.max(viewLeft, artLeft)) / SHOP_W;
};

describe('the village layout', () => {
  it.each([150, 164, 195, 215, 400])('lays out a %i wu view: shop peek, hidden west site, sane world', (viewWu) => {
    const l = villageLayout(viewWu, 0);
    // The world is wider than the view, and both sites sit inside it.
    expect(l.width).toBeGreaterThan(viewWu);
    for (const site of l.sites) expect(site.cx).toBeGreaterThanOrEqual(0);
    expect(l.sites[1].cx + R.siteHalf).toBeLessThanOrEqual(l.width);
    // The fog spans sit at the two ends of the world.
    expect(l.fog.left).toEqual([0, 42]);
    expect(l.fog.right[1]).toBe(l.width);
    // With the inn centred, no part of the west rubble box (−28…+24) is in view.
    const viewLeft = l.inn.cx - viewWu / 2;
    const west = l.sites[0];
    expect(west.cx + 24).toBeLessThanOrEqual(viewLeft);
    // …nor of the workshop's box (−30…+26), which shares the site's footprint.
    expect(west.cx + WS_BOX_RIGHT).toBeLessThanOrEqual(viewLeft);
    // The shop never overlaps the inn's box (even the stage 2 one: same box, wider hotspot only).
    expect(l.shop.cx + shopArtExtent.left).toBeGreaterThan(l.inn.cx + INN_BOX_HALF);
    // The shop's left edge respects the clamps around the inn.
    const shopLeft = l.shop.cx + shopArtExtent.left;
    expect(shopLeft).toBeGreaterThanOrEqual(l.inn.cx + R.minShopGap - 0.5); // wu rounding
    expect(shopLeft).toBeLessThanOrEqual(l.inn.cx + R.maxShopGap + 0.5);
  });

  it.each([164, 195, 215])('shows about 15%% of the shop’s art at the right edge when the inn is centred (%i wu view)', (viewWu) => {
    // Positions round to whole wu (art stays crisp at 2 pt/wu); both the inn and the shop round, so the share lands within one wu of 15%.
    expect(shopShareInView(viewWu)).toBeGreaterThanOrEqual(R.shopPeek - 1 / SHOP_W);
    expect(shopShareInView(viewWu)).toBeLessThanOrEqual(R.shopPeek + 1 / SHOP_W);
  });

  it('matches the manifest’s worked examples', () => {
    expect(villageLayout(164, 0)).toMatchObject({ width: 408, inn: { cx: 168 }, shop: { cx: 274 }, lamp: { cx: 220 } });
    expect(villageLayout(164, 0).sites).toEqual([
      { id: 'west', cx: 56 },
      { id: 'east', cx: 346 },
    ]);
    expect(villageLayout(195, 0)).toMatchObject({ width: 439, inn: { cx: 184 }, shop: { cx: 305 }, lamp: { cx: 243 } });
  });

  it('does not depend on the inn’s tier, so the inn growing never moves the shop', () => {
    for (const viewWu of [150, 164, 195, 215, 400]) {
      const a = villageLayout(viewWu, 0);
      const b = villageLayout(viewWu, 2);
      expect({ ...a, inn: { ...a.inn, tier: 0 } }).toEqual({ ...b, inn: { ...b.inn, tier: 0 } });
    }
  });
});
