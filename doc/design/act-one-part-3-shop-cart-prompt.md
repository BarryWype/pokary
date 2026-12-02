# Act I, part 3 add-on: the empty shop spot and Marrow's cart — implementation prompt

A small add-on to **Act I part 3** (`doc/design/act-one-part-3-prompt.md`), on the same branch (`act-one-3`). It **replaces the frieze bullets of part 3 §5** ("the frieze's shop site reads as today's closed state" and "the frieze's shop sprite is Marrow's cart… then today's shop art"). Everything else in part 3 stands. If part 3 already drew its own cart, drop it for the sprites below.

The idea: before Marrow, there is **no shop** in the village, not even a shuttered one. The spot right of the inn is an **empty patch by the road**: a small crooked tree, a short run of fence, some grass. Saving Marrow puts **his cart** there, with a **lantern swinging from a pole**. That cart is the shop's first, humble stage. The shop building only appears when the shop is upgraded.

## 0. Before you start

- Read `src/components/village/VillageFrieze.tsx`, `src/content/village.ts` (`villageArt`, `villageBoxes`, `villageGlows`, `villageHotspots`, `villageLabels`, `shopArtExtent`) and the workshop's stage swap (the closest pattern: two sprites sharing one box, cross-faded with dust and a burst).
- Same rules as part 3: numbers in `src/content/`, commented `PLACEHOLDER, tune`; no new dependencies; never modify `../pocket-quartermaster`; ask before anything destructive in git; don't merge.
- No save change: the stage is derived from `story.flags.marrowRescued` and the shop's tier.

## 1. The sprites (already drawn, don't redraw)

Drawn in the village style from `doc/act-one/source/shop-cart-art.js` (same palette and conventions as `doc/guild-hall/source/art.js`) and exported by `node doc/act-one/source/export-shop-cart.mjs` into `doc/act-one/assets/images/village/`, at 2, 4 and 6 px per wu (`.png`, `@2x`, `@3x`), nearest-neighbour. Copy them into `assets/images/village/` untouched. A preview beside the inn, at the frieze's scale, is in `doc/act-one/shop-cart-preview.png`.

| File | What | Box (wu, around the shop's centre, ground at y 80) |
|---|---|---|
| `shop_plot` | The empty patch: a tree, a fence, grass, a stone. No lights. | `{ x: -30, y: 40, w: 60, h: 42 }` |
| `cart_0` | Marrow's cart, without its lantern: a two-wheeled handcart, a pitched striped canopy in the shop's red-and-buff cloth, goods, a basket on the ground, and a tall pole on its left end with an arm and a bronze hook. No lights of its own. | the same box (so the swap never shifts) |
| `cart_lantern`, `cart_lantern_lights` | The lantern alone, base and lit glass. | `{ x: -24, y: 49, w: 7, h: 11 }` |

**The lantern's pivot is the top centre of its box**, `(-20.5, 49)` in the shop's local wu: the hook. Placed in the cart's box it sits at **(6, 9) wu** from the box's top-left. Scale: the cart is drawn a little larger than life but stays well under the inn's eaves (its canopy peak is at y 44, the inn's eaves at 55 and its roof peak about 41), so it reads as a stall, not a building.

## 2. The shop spot's three stages

| When | Sprite | Tap | Tag |
|---|---|---|---|
| Before `marrowRescued` | `shop_plot` | none (no hotspot, no panel) | none |
| Marrow rescued, shop tier 0 | `cart_0` + the swinging lantern | opens the shop panel | "Marrow's cart" |
| Shop tier 1 and up | today's `shop_0` building | as today | as today ("Marrow's Goods") |

- Add the three sprites to `villageArt` (`shop: { plot, cart: { base, lantern, lanternLights }, building }` or similar; say what you chose), their boxes to `villageBoxes`, a hotspot for the cart (about the cart's drawn extent, `{ x: -27, y: 44, w: 51, h: 36 }`) to `villageHotspots`, and the tag to `villageLabels`.
- **Remove the shuttered shop**: the `shopOpen` / `shuttered` path in `VillageFrieze.tsx` goes. The frieze takes the shop's stage (`'plot' | 'cart' | 'building'`) instead of `shopOpen`.
- **Layout:** keep `shopArtExtent` and the 15% peek as they are. The cart's pole and lantern sit on its left end, so the peek at the right edge of the frame shows the lantern swinging: a good hint that the strip pans.
- **Glow:** the plot has none. The cart's glow is a small warm pool centred on the lantern (`{ x: -20, y: 55, rx: 14, ry: 11 }`, `PLACEHOLDER, tune`), drawn inside the lantern's swinging view so it moves with it. The building keeps today's glow.
- **Stage swaps:** plot → cart on the rescue, cart → building on the shop's tier 1 upgrade. Use the workshop's cross-fade, with its dust at the foot (`villageFx.renovate.dust`) and, for the upgrade, today's `shopFx.upgradeBurst`. Then part 3's one-off `nav-glint` over the cart.

## 3. The swinging lantern

- Render `cart_lantern` and `cart_lantern_lights` in one `Animated.View`, positioned at the lantern's box, rotated around its **top centre** (`transformOrigin: 'top center'`, or translate–rotate–translate if that's unreliable on a platform; say which).
- **Swing:** a slow pendulum, **±6°**, one full swing every **3.2 s**, eased with a sine (`withRepeat(withTiming(…, { easing: Easing.inOut(Easing.sin) }), -1, true)` on the UI thread). Every 15 to 40 s, one stronger swing to **±10°** for a cycle (a gust), then back. All in `villageAtmosphere` or a `cartLantern` block in `src/content/village.ts`, `PLACEHOLDER, tune`.
- Paused when the hall isn't focused or the frieze is scrolled so the cart is off screen, like the other frieze loops.
- The lights layer follows the frieze's rules: full at night, at the day opacity by day, flickering with the other lanterns' flicker.
- **Reduced motion:** no swing, no gust: the lantern hangs straight.

## 4. The flame (pixelfx)

- Bake a small flame for the lantern's glass: a new entry in `fxEffects` (`src/content/fx.ts`), e.g. `{ name: 'cart-flame', id: 'fire/candle', palette: 'flame', seed: 21, ptPerPx: 1, crop: [the flame only], downsample: 2 }`, modelled on the existing `fuse` entry, with the effect's **light** kept on so it glows over the dark frieze. Size it to sit inside the 3×5 wu glass (about 6×10 pt). Run `npm run fx:bake`.
- Play it as a **loop** (`<PixelFx mode="loop">`) **inside the lantern's swinging view**, over the glass, so it swings with the lantern. Add it to a `villageFx.cartLantern` entry.
- Under reduced motion `PixelFx` shows its still frame, as it already does.
- Keep it to this one lantern for now. The inn's and lamp post's flames (the pixelfx assessment's frieze idea) can follow the same pattern later.

## 5. Tests

- The frieze shows `shop_plot` before the rescue (and no shop hotspot or tag), the cart with its lantern after it, and the building at tier 1.
- The cart's tap opens the shop panel; the plot has nothing to tap.
- The lantern's `PixelFx` plays the `cart-flame` loop at the cart stage only (extend `VillageFrieze.test.tsx`'s `playing` check).
- `fx.test.ts` still passes with the new bake.

## 6. Done means

Run the affected tests (`VillageFrieze`, `fx`, and any screen test touching the shop), `npm run typecheck` and `npx expo lint`. Then check on a device or simulator: the empty patch before Marrow (day and night), the cart appearing after his rescue with the dust and glint, the lantern swinging and its flame and glow moving with it, a gust now and then, the peek at the frame's edge, reduced motion (still lantern), and the switch to the shop building on the tier 1 upgrade. Report the files touched, the flame's crop and size, and screenshots of the three stages at night and by day.
