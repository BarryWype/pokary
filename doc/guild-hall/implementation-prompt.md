# Guild hall as a village: implementation prompt

You are implementing a rework of the landing "Guild Hall" screen of **Pocket Mercenaries** (Expo ~58, React Native, TypeScript, Zustand, Reanimated 4, Jest). The top of the screen becomes a **village frieze**: a long pixel-art strip that the player pans freely left and right. The lower half shows the **hero roster**. Tapping the **inn**, the **shop** or an **empty rubble site** in the frieze swaps the lower half for that building's panel.

Everything visual is already designed and exported. Your job is to build it faithfully, keep all current hall behaviour working, and keep the tests green.

## 0. Before you start

- Work on a new branch from `main`: `guild-village`. Don't merge it. Ask before anything destructive in git.
- Don't start long-running processes. Don't hand-edit lockfiles. Never touch `../pocket-quartermaster`.
- **No new dependencies are needed.** `react-native-svg` and `expo-image` are not installed, so don't use them. `react-native-gesture-handler` is only a transitive dependency, so don't import it either. A horizontal `ScrollView` with `Image` layers and Reanimated is enough.
- Open the interactive mockup and play with it: drag the frieze, tap the inn, the shop and the rubble, and renovate the inn. It is the reference for every visual decision: `mockup.html` (in this folder), also published as the "Guild hall mockups" artifact.
- Screenshots of the target are in `screenshots/`:
  - `01-landing.png`: landing, inn centred, the shop peeking at the right edge, roster below.
  - `02-tavern.png`: tavern panel, with renovation at the top and the free recruit below it.
  - `03-shop.png`: shop panel, frieze glided to centre the shop.
  - `04-site.png`: panned to the west rubble site, with the locked build panel.
  - `05-landing-day.png`: the day palette.
  - `06-inn-stages.png`: the three inn stages.
- Art and data are in `assets/village/` (PNG at 1x/@2x/@3x plus `manifest.json`). The source that generated it is `source/art.js` (it is the reference for exact coordinates, but don't port the SVG code: use the PNGs).

### What exists today (checked on `main` at 841fe3c, 514 tests)

- `src/app/index.tsx` is route `/` ("The Guild Hall"). It contains `NewGame` (pick 3 of 6 heroes) and `Hall`: gold and run count, buttons **Set out** (`/location`), **Store** (`/shop`), **Inventory** (`/inventory`), the tavern free-recruit panel, and the roster as `HeroCard`s (tap goes to `/hero?id=…`) with a **Squad** button (`/squad`). A run in progress redirects to `/run/map`.
- Free recruit: `src/game/profile.ts`, `freeRecruit: { offer, claimed } | null`, `freeRecruitOffer(profile, squad)`, `claimRecruit(profile, index)`. Hiring costs no gold. **Keep it that way**: the tavern shows no prices on recruits.
- Store: `src/app/shop.tsx`, prices in `src/content/shop.ts` (`shopPrices`), `buyItem(profile, itemId)` in `src/game/profile.ts`.
- Saves: Zustand persist in `src/store/gameStore.ts`; `SAVE_VERSION = 3` and migration steps in `src/game/migrations.ts`.
- UI: `src/components/BronzeFrame.tsx` (size `'large' | 'small'`, `frameKey`, optional `edges`), `Button`, `Panel`, `HeroCard`, `HpBar`, `GameIcon`; palette and fonts in `src/theme.ts` (`ui`, `bronze`); art in `assets/images/…`, referenced from `src/content/ui.ts`.
- Branches `main-menu` (settings cog, `/menu`) and `map-pan` are not merged yet. If `main-menu` is merged before you start, put its `SettingsButton` in the hall's top bar as the mockup shows. If not, leave the top bar's right side as today and don't pull that branch in.

## 1. The look, in one paragraph

Dark, worn, dilapidated, lit by a few warm lamps. Pixel art at an exact **2 points per art pixel**, never smoothed, never scaled by a non-integer. Worn bronze frames (the existing `BronzeFrame`) on the panels and buttons, the same palette as the rest of the game (`ui` and `bronze` in `src/theme.ts`). The frieze has a bronze bar along its top and bottom edge, like the mockup. Nothing in this screen is new chrome: if you need a button, panel or card, reuse what the equipment, fight and map screens use.

## 2. Units and the art

All frieze art is in **world units (wu)**. **1 wu = 2 pt.** The frieze is **107 wu tall = 214 pt**, and the ground line is at **y = 80 wu**.

PNG scales are already baked: `name.png` is 2 px per wu, `@2x` 4 px per wu, `@3x` 6 px per wu. So **render every sprite at exactly `boxWu.w × 2` by `boxWu.h × 2` points** and React Native will pick the matching density file with no resampling. That is how the art stays crisp on Android and iOS. Use `resizeMode="stretch"` and never let flexbox resize these images.

Copy `assets/village/*` into `assets/images/village/` and reference everything from a new `src/content/village.ts` (static `require`s, the same way `mapArt` works in `src/content/ui.ts`).

| Asset | Files | Notes |
|---|---|---|
| Backdrop tiles | `backdrop_{night,day}_{0..3}` | 240 × 107 wu each, laid side by side from x = 0. Sky, stars or haze, two hill layers, ground and the path. Draw only as many tiles as the layout width needs (`ceil(width / 240)`), and clip the last one. |
| Inn | `inn_{0,1,2}` + `inn_{0,1,2}_lights` | Box `x −48, y 22, w 96, h 60` around the inn's centre, the same for all three stages, so a stage swap never shifts anything. |
| Shop | `shop_0` + `shop_0_lights` | Box `x −34, y 28, w 68, h 54`. Its drawn art spans x −33 to +24. |
| Street lamp | `lamp` + `lamp_lights` | Box `x −3, y 50, w 10, h 32`. |
| Rubble | `rubble_west`, `rubble_east` | Box `x −28, y 54, w 52, h 28`. Two different piles. |
| Fog | `fog_{left,right}_{night,day}` | 42 × 107 wu gradients, placed at the two ends of the world. |
| Glow | `glow` | Soft radial gradient, 64 × 64 wu. Stretch it to each building's `glowWu` ellipse box (`2rx × 2ry`, centred on `x, y`). It's the only image allowed to scale. |
| Smoke | `smoke` | One 6 × 6 wu puff. |

`_lights` sprites contain only the lit window and lantern pixels, at the same box as their building. Draw them in a layer above the buildings so the flicker can animate them on their own.

`manifest.json` has every box, the glow ellipses, the smoke emitters (in wu, relative to the building centre), the hotspot rectangles and three worked layout examples. Put these numbers in `src/content/village.ts` as typed constants and don't read the JSON at runtime.

## 3. Layout: computed from the screen width

The key rule from the design: **with the inn centred, the left 15% of the shop is visible at the right edge** (the hint that the strip pans), and **the west rubble site sits just out of view on the left** (you only find it by panning). Both must hold on every phone width, so the layout is computed from the frieze's visible width, not hard-coded.

Create `src/game/village/layout.ts`, a pure function with the same maths as `layoutFor` in `source/art.js`:

```ts
export type VillageLayout = {
  width: number;            // world width in wu
  viewWu: number;           // visible width in wu (frieze width in pt / 2)
  inn: { cx: number; tier: InnTier };
  shop: { cx: number };
  lamp: { cx: number };
  sites: { id: 'west' | 'east'; cx: number }[];
  fog: { left: [number, number]; right: [number, number] };
};

export function villageLayout(viewWu: number, tier: InnTier): VillageLayout {
  const MARGIN = 56, SITE_HALF = 26;
  const SHOP_LEFT = -33, SHOP_RIGHT = 24, shopW = SHOP_RIGHT - SHOP_LEFT;
  const westCx = MARGIN;
  const innCx = westCx + SITE_HALF + Math.max(viewWu / 2, 60) + 4;
  let shopLeft = innCx + viewWu / 2 - 0.15 * shopW;   // 15% of the shop in view
  shopLeft = Math.max(shopLeft, innCx + 52);          // room for the fully grown inn
  shopLeft = Math.min(shopLeft, innCx + 120);         // tablets: don't drift away
  const shopCx = Math.round(shopLeft - SHOP_LEFT);
  const eastCx = shopCx + SHOP_RIGHT + 48;
  const width = Math.round(eastCx + SITE_HALF + MARGIN - 20);
  return {
    width, viewWu,
    inn: { cx: Math.round(innCx), tier }, shop: { cx: shopCx },
    lamp: { cx: Math.round((innCx + 30 + shopLeft) / 2) },
    sites: [{ id: 'west', cx: westCx }, { id: 'east', cx: eastCx }],
    fog: { left: [0, 42], right: [width - 42, width] },
  };
}
```

Worked values: 328 pt wide gives `viewWu 164` → width 408, inn 168, shop 274, lamp 220, sites 56 and 346. At 390 pt (`viewWu 195`): width 439, inn 184, shop 305. Keep the numbers in `src/content/village.ts` (the margins, the 0.15, the clamps), not inline, so they are tunable.

Write it so adding a building later is data, not code: the sites are a list, and the fog sits past the outermost thing in the list. When a site is built on later, the next ring of rubble and the fog move outward (not part of this task, but don't paint yourself into a corner).

**Tests** (`src/game/village/layout.test.ts`): for `viewWu` 150, 164, 195, 215 and 400:
- with the inn centred, the visible share of the shop's art (−33…+24) is 15% (±0.5%) for phones, and the clamps hold for 150 and 400;
- with the inn centred, no part of the west rubble box is in view;
- the world is wider than the view, the shop never overlaps the stage 2 inn box, and both sites are inside the world;
- the layout doesn't depend on the tier, so the inn growing never moves the shop.

## 4. The frieze component

`src/components/village/VillageFrieze.tsx`, height 214 pt, full screen width.

- **Free panning.** A horizontal `ScrollView`: `showsHorizontalScrollIndicator={false}`, default `decelerationRate` (momentum, no paging), `bounces` on (it settles against the fog), **no** `pagingEnabled`, `snapToInterval` or `snapToOffsets`. Content width = `layout.width * 2`.
- **Starting position.** On first layout, measure the width (`onLayout`), build the layout, and set the offset so the inn is centred: `x = inn.cx * 2 − frameWidth / 2`. Set it without animation and without a visible jump: render the content with `opacity 0` until the offset is applied, or use `contentOffset` on iOS plus a `scrollTo` on Android. Keep the player's scroll position when they leave the screen and come back during the same session (a ref in the store or module scope is fine; don't persist it).
- **Layers inside the scroll content, back to front:**
  1. backdrop tiles (night or day);
  2. glows (inn, shop, lamp), at opacity 1 at night and 0.35 by day;
  3. rubble (west, east), lamp, shop, inn, each an absolutely positioned `Image` at `left = (cx + box.x) * 2`, `top = box.y * 2`;
  4. the lights layer (inn, shop, lamp `_lights`), at opacity 1 at night and 0.45 by day, flickering;
  5. smoke puffs from the inn's emitters;
  6. fog left and right, at the two ends of the world (inside the content, so they scroll with it);
  7. the hotspots and name tags.
- **Hotspots.** A `Pressable` per building, from `manifest.hotspotsWu` (relative to the centre): inn stages 0–1 `x −30, y 34, w 60, h 46`; inn stage 2 `x −38, y 24, w 76, h 56`; shop `x −33, y 30, w 57, h 50`; each site `x −26, y 54, w 52, h 27`. Add `hitSlop` 6. Give each an `accessibilityLabel` ("The Sleeping Boar, tavern", "Marrow's Goods, shop", "Empty site") and `accessibilityRole="button"`.
- **A tap must not fire after a drag.** ScrollView already cancels the press when the content moves. Check it on a device anyway.
- **Name tags.** A small bronze-bordered label (deep background, bronze border, bronze-light text, 11.5 pt) centred 4 pt above the hotspot. The inn's tag ("The Sleeping Boar") is always shown. The tag of the building whose panel is open is shown highlighted (gold text #FFD27A, background #2A1F12). Other tags are hidden.
- **Tapping a building** glides the frieze to centre it (`scrollTo({ x, animated: true })`, clamped to the content) and tells the parent which panel to open. Tapping the building whose panel is already open closes it (back to the roster).
- **Bronze edges.** A bronze bar along the top and bottom edge of the frieze, outside the scroll view so it doesn't move (reuse `BronzeFrame` with top and bottom `edges`, or the same bar art).

### Atmosphere (Reanimated)

- **Flicker**: the lights layer and the glows step between opacity 1 and 0.75 (times the day factor) in 3 steps over 2.6 s, looping (like CSS `steps(3)`). Use one shared value for everything. It should look like candlelight, not a strobe.
- **Smoke**: 3 puffs per emitter, a 4 s loop each, started 1.3 s apart. Each puff moves from the emitter by (+6 wu, −26 wu), that is (+12 pt, −52 pt), with opacity 0 → 0.5 (at 20%) → 0. Smoke shows on the inn only, and the restored inn has two chimneys.
- **Reduced motion** (`useReducedMotion` from Reanimated): no flicker (lights at full), one still smoke puff per chimney at opacity 0.3, and `scrollTo` without animation.
- **Day and night**: day when the device's local hour is 7:00–18:59, night otherwise, checked when the screen gains focus. Day swaps the backdrop and fog sprites and uses the day factors above. Put the hour bounds in `src/content/village.ts`.
- **Performance**: about 20 `Image`s and a few animated views. Animate opacity and transforms only. Keep the static layers in one memoised subtree so a flicker frame doesn't re-render React.

## 5. The hall screen

Rework `Hall` in `src/app/index.tsx` (leave `NewGame` and the run redirect as they are). From top to bottom:

1. **Top bar**: village name in the title font (placeholder "Hollowmere"), the guild line below it, the gold chip on the right, and the settings cog if `main-menu` is merged. If the hall shows anything else at the top today, such as the run count, keep it in the guild line ("Guild of the Ashen Lamp · 2 runs" in the mockup).
2. **The frieze** (section 4).
3. **Action rail**: two bronze buttons on one row, **Set out** (primary, about 1.6 of the width, same as today, to `/location`) and **Inventory** (`/inventory`). **The Store button goes**: the shop building replaces it.
4. **The lower panel**: a large `BronzeFrame` panel filling the remaining height, with its own scroll. It shows exactly one of:

| Panel | Opened by | Content |
|---|---|---|
| `roster` (default) | landing, ✕, tapping the open building again, Android back | Header "Roster", count "n / max", **Squad** button (`/squad`). The current `HeroCard` list, tapping opens `/hero?id=…`. Squad mark and injured state as today. |
| `tavern` | tapping the inn | Header "The Sleeping Boar" and ✕. Then the **renovation row** (section 6). Then a small "Recruits" heading and the **existing free-recruit flow** moved here unchanged: when `freeRecruitOffer` has an offer, show the gold chip "One free recruit after your last run: pick one" and the recruits, each with their traits and a **Hire / Free** button calling `claimRecruit`; after a claim, the others show "Moved on" and are dimmed. With no offer, show one line: "No one's looking for work. New faces after your next run." Footer: "Roster n / max" and "New faces after your next run". |
| `shop` | tapping the shop | Header "Marrow's Goods" (placeholder) and ✕. **The body of today's `/shop` screen**, moved into a `ShopPanel` component (`src/components/village/ShopPanel.tsx`) and used both here and by the `/shop` route, which stays as a thin wrapper so nothing that links to it breaks. Keep its logic (`buyItem`, `shopPrices`) as it is. Items as rows: icon, name, short description, a gold price button. Footer: "New stock after each run" only if that's true today; otherwise leave the footer out. |
| `site` | tapping a rubble site | Header "An empty site" and ✕. Text: "Rubble from the old village. Clear it, and something new can rise here." A dimmed row "Clear the rubble · Unlocks with a later guild rank" with a disabled "Locked" button. A heading "Could become" and three dashed, greyed rows: Forge, Chapel, Training yard, each marked "Later". Footer: "Each new building pushes the fog back." All static, from `src/content/village.ts`. |

- Keep the panel state in the hall (`useState<'roster' | 'tavern' | 'shop' | 'site'>`) and pass the open building to the frieze for the highlighted tag. Reset to `roster` when the screen is re-entered from another route.
- Swap panels with a short cross-fade (150 ms, none under reduced motion). The panel's height never changes, only its content.
- Android back: when a panel other than `roster` is open, back returns to the roster instead of leaving the screen (`BackHandler` with `useFocusEffect`).

## 6. Inn renovation (new, small)

The inn has three stages: **0 run down** (hole in the roof, boarded window, broken fence), **1 patched** (roof patched, both windows lit, fence mended, flower box), **2 restored** (upper floor, wing, dormer, two chimneys, banner). See `06-inn-stages.png`.

- Add `innTier: 0 | 1 | 2` to the profile. **Bump `SAVE_VERSION` to 4** with `migrateV3toV4` setting `innTier: 0` on existing saves. Add a migration test.
- Content in `src/content/village.ts`:
  ```ts
  export const innRenovations = [
    { toTier: 1, title: 'Patch the roof', description: 'Fixes the roof, the boarded window and the fence.', cost: 80 },
    { toTier: 2, title: 'Raise an upper floor', description: 'A second storey, a wing and more rooms.', cost: 250 },
  ] as const; // PLACEHOLDER costs, tune with the designer
  ```
- `renovateInn(profile): Profile` in `src/game/village/renovate.ts`: pure. It refuses (returns the profile unchanged, or throws, matching how `buyItem` handles it) when the inn is already at stage 2 or gold is short, and otherwise deducts gold and bumps the stage. Tests: success, not enough gold, already restored, gold never negative.
- Store action `renovateInn()` in `src/store/gameStore.ts`, the same shape as the buy action.
- **Renovation row** at the top of the tavern panel: hammer icon in a slot, title and description, and a gold price button. If gold is short, the button is dimmed and pressing it shows the same "not enough gold" feedback the shop uses. At stage 2: "The inn is restored · Nothing left to repair, for now." with no button.
- On success: the inn sprite swaps to the next stage in place (the box is identical, so nothing jumps), with a quick 200 ms cross-fade between the two sprites, and a light haptic (`expo-haptics`, as elsewhere). The stage changes nothing else in the game for now: no stats, no recruit bonuses.

## 7. Don'ts

- Don't add snapping or paging to the frieze, and don't add arrows or edge vignettes. The shop peeking in is the only hint.
- Don't scale pixel art by non-integer factors or smooth it. Don't redraw or recolour the PNGs. If something looks wrong, say so in your report instead.
- Don't change hiring rules or prices, the shop's logic, the inventory or the squad screen. They move or keep working; they don't change.
- Don't put real names in place of the placeholders ("Hollowmere", "Guild of the Ashen Lamp", "Marrow's Goods"). Keep them in `src/content/village.ts` so they're easy to change.

## 8. Done means

Run the full Jest suite (514 tests on `main` today, plus yours), `tsc --noEmit` and the linter. Then check this on a device or simulator and list anything you couldn't check:

1. On a 390 pt-wide phone: the landing shows the inn centred, the shop's sign, crates and awning edge peeking in at the right edge (about 15% of the shop), and no rubble on the left. Compare it with `01-landing.png`.
2. The same on the narrowest and widest devices you have.
3. Dragging pans smoothly with momentum and settles against the fog at both ends. No snapping. Releasing a drag over a building doesn't open it.
4. The inn opens the tavern panel and glides to centre. The shop opens the shop and glides there. Each site opens the site panel. ✕, tapping the same building again and Android back all return to the roster.
5. The free recruit can still be claimed exactly as before. The shop still sells exactly as before, and `/shop` still works on its own.
6. Renovating with enough gold goes to stage 1, then stage 2, saves, and survives an app restart. Without enough gold, nothing changes. An old save loads with the run-down inn.
7. Night and day both look like the mockup (`05-landing-day.png` for day). The flicker is gentle and the smoke rises. With reduced motion on, nothing moves.
8. Art is crisp at 2x and 3x. Zoom into a screenshot and check for no blur and no half-pixel seams between backdrop tiles.

Report back with: what you built, the files touched, the test count, screenshots of the landing, the tavern, the shop and a site panel, and anything you changed from this prompt and why.
