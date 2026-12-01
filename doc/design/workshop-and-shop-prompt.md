# The workshop and the shop rework: implementation prompt

You are implementing two linked changes in **Pocket Mercenaries** (Expo ~58, React Native, TypeScript, Zustand, Reanimated 4, Jest):

1. **The workshop**, the guild's first building, raised on the **west rubble site** (left of the tavern). The player pays gold, then the builders need time, counted in **dungeon rooms explored**. A short tutorial walks the player through it the first time they can afford it. The workshop is the key to the rest of the village: until it stands, the **inn renovations are locked** and the **shop can't be upgraded**.
2. **The shop rework.** Today the shop sells the whole consumable catalogue, without limit. It becomes a small, limited stock (healing potions, one lockpick and one random common piece of gear) that **restocks every 15 explored rooms**, and that grows through **shop upgrades** once the workshop is built.

Keep all the hall behaviour that isn't named here working, and keep the tests green.

## 0. Before you start

- Work on a new branch from `main`: `workshop-shop`. Don't merge it. Ask before anything destructive in git.
- Don't start long-running processes. Don't hand-edit lockfiles. Never touch `../pocket-quartermaster`.
- No new dependencies are needed.
- **Saves:** we are before the first public build, so (per `AGENTS.md`) bump `SAVE_VERSION` from 5 to **6** and **reset** older saves instead of migrating them: the v5 → v6 step returns a fresh save (`{ offer: null, profile: null, run: null }`, which lands on the new-game screen). Test that step. Don't write field-by-field migrations for this change.
- Every number below is a **placeholder to tune**. Put each one in `src/content/` (see §1), never inline.

### What exists today (checked on `main` at 1b0db4a)

- **Hall:** `src/app/index.tsx`, with the village frieze (`src/components/village/VillageFrieze.tsx`) and a lower panel showing one of `'overview' | 'roster' | 'tavern' | 'shop' | 'site' | 'inventory' | 'setOut'`. Frieze buildings are `VillageBuilding = 'inn' | 'shop' | 'west' | 'east'` (`src/content/village.ts`); `panelOfBuilding` sends both sites to `SitePanel`.
- **Site panel:** `src/components/village/SitePanel.tsx`, static, from `sitePanel` in `src/content/village.ts` ("Clear the rubble · Unlocks with a later guild rank", a disabled Locked button, "Could become: Forge, Chapel, Training yard").
- **Tavern panel:** `src/components/village/TavernPanel.tsx`. The renovation row reads `innRenovations` (80 and 250 gold) and calls the store's `renovateInn()` (`src/game/village/renovate.ts`). The inn tier also sets the roster cap (`rosterCapByInnTier`, 6/8/10).
- **Shop:** `src/components/village/ShopPanel.tsx` (also used by the `/shop` route) shows every `slot: 'consumable'` item plus the lockpick as an `InventoryGrid`, with a tip card and a Buy button. Prices are in `src/content/shop.ts` (`shopPrices`). `buyItem(profile, itemId)` in `src/game/profile.ts` has no stock limit.
- **Runs:** `bankRun(profile, run)` in `src/game/profile.ts` banks a finished run. `run.visited` starts with the start room (`run.visited = [map.start]` in `startRun`).
- **Gear:** `makeGearPiece(uid, itemId, rarity)` in `src/game/gear/make.ts`; `gearPiece()` in `src/game/dungeon/loot.ts` shows how loot picks a tier's piece from `items`.
- **Tutorials:** the first-fight tutorial uses `profile.seenTutorial` (`src/app/run/fight.tsx`), and the menu can reset it (`src/app/menu.tsx`).
- **Art:** there is **no workshop sprite yet**: you draw it (§4). The village art's source is `doc/guild-hall/source/art.js` (palette `C`, helpers `R`, `roof`, `windowLit`, `windowLight`, boxes `INN_BOX`, `SHOP_BOX`, `RUBBLE_BOX`), its PNGs are in `assets/images/village/` and its numbers in `doc/guild-hall/assets/village/manifest.json`.
- **Pixel effects:** the `pixelfx` library (`node_modules/pixelfx`, catalogue in `node_modules/pixelfx/docs/CATALOG.md`) is baked into sprite sheets by `npm run fx:bake` from the list in `src/content/fx.ts` (`fxEffects`), and played with `PixelFx` and `useFxQueue` (`src/components/fx/`). The village already uses it (`villageFx`, `guildFx`).

## 1. Content and tuning (`src/content/`)

Add these to `src/content/village.ts` (buildings) and `src/content/shop.ts` (shop), typed and commented, each marked `PLACEHOLDER, tune`:

```ts
// village.ts
export const buildings = {
  workshop: {
    site: 'west',
    name: 'The Workshop',
    cost: 120,            // gold, paid when the work starts
    buildRooms: 15,       // dungeon rooms explored before it stands
    description: 'Tools, timber and a carpenter who owes the guild a favour.',
  },
} as const;

// shop.ts
export const shopRules = {
  restockRooms: 15,       // explored rooms between restocks
  gearPrice: { common: 30, uncommon: 60 },
};

export const shopTiers = [
  {
    tier: 0, title: 'A market stall', cost: 0,
    stock: [ { itemId: 'healingPotion', count: 3 }, { itemId: 'lockpick', count: 1 } ],
    extras: 0,                         // random consumables from `extrasPool`
    gear: { count: 1, rarity: { common: 1 } },
  },
  {
    tier: 1, title: 'Stocked shelves', cost: 100,
    description: 'More potions, more picks, and a few draughts.',
    stock: [ { itemId: 'healingPotion', count: 5 }, { itemId: 'lockpick', count: 3 } ],
    extras: 2,
    extrasPool: ['strengthDraught', 'arcaneTonic', 'ironskinBrew', 'nullrootTincture', 'quicksilver'],
    gear: { count: 2, rarity: { common: 1 } },
  },
  {
    tier: 2, title: "An alchemist's corner", cost: 200,
    description: 'Bombs, oils, stronger potions and a revival draught.',
    stock: [ { itemId: 'healingPotion', count: 5 }, { itemId: 'standardHealingPotion', count: 2 }, { itemId: 'lockpick', count: 3 }, { itemId: 'revivalDraught', count: 1 } ],
    extras: 3,
    extrasPool: ['strengthDraught', 'arcaneTonic', 'ironskinBrew', 'nullrootTincture', 'quicksilver', 'firebomb', 'smokeBomb', 'emberOil', 'tideOil', 'stormOil', 'stoneOil', 'thornOil', 'viperOil'],
    gear: { count: 3, rarity: { common: 3, uncommon: 1 } },
  },
] as const;
```

Keep `shopPrices` for consumable prices. Add the gear price from `shopRules.gearPrice`. Remove `sitePanel.clearRow`'s "later guild rank" text: the west site's panel now offers the workshop (§3).

Why these numbers: a Gnawing Caves run that beats the boss banks about 100 to 145 gold, a run left early 40 to 70. So the workshop (120) comes around the second run home, the inn patch (80) one run later, and the two shop upgrades (100, 200) compete with the inn's upper floor (250) for the next several runs. A map has about 20 rooms, so 15 explored rooms is roughly one full run of building time.

## 2. Rules (pure, tested, `src/game/`)

### Explored rooms: the shared clock

- Add `profile.roomsExplored: number` (lifetime count, starts at 0).
- In `bankRun`, add the run's explored rooms: `run.visited.length - 1` (the start room doesn't count). **Count them whatever the outcome**, won, left or wiped: the rooms were explored either way, and a wipe already costs the loot. Flag this in your report if you think otherwise.
- The workshop and the shop both read this one counter, so nothing ticks mid-run: progress shows when the party gets home.

### The workshop (`src/game/village/build.ts`)

- Profile state: `buildings: { workshop: { state: 'none' } | { state: 'building'; startedAt: number } | { state: 'built' } }`, where `startedAt` is `roomsExplored` when the work began. Keep it a record keyed by building id so the next buildings are data.
- `startBuilding(profile, 'workshop'): Profile`: refuses (returns the profile unchanged, like `buyItem`) when gold is short or the building isn't `none`; otherwise deducts the cost and sets `building`.
- `buildProgress(profile, id): { done: number; needed: number } | null`.
- `settleBuildings(profile): Profile`: any `building` whose `roomsExplored - startedAt >= buildRooms` becomes `built`. Call it at the end of `bankRun`. It's idempotent.
- `hasWorkshop(profile)`: the one gate everything else reads.
- Tests: start with and without enough gold, can't start twice, progress after a won run, a left run and a wiped run, becomes built at exactly 15 rooms and not at 14, extra rooms past 15 don't matter, settling twice changes nothing.

### Inn renovations, locked behind the workshop

- `renovateInn` (`src/game/village/renovate.ts`) also refuses when `!hasWorkshop(profile)`. Add that test to the existing ones.
- Renovations stay instant once unlocked. Only buildings take explored rooms.

### The shop (`src/game/village/shop.ts`)

- Profile state: `shop: { tier: 0 | 1 | 2; stock: Record<string, number>; gear: GearInstance[]; restockedAt: number }`, where `restockedAt` is `roomsExplored` at the last restock.
- `rollStock(profile): Profile['shop']` from `shopTiers[tier]`: the fixed `stock` counts, `extras` distinct items drawn from `extrasPool` (1 of each), and `gear.count` pieces. Seed it from `` `${profile.seed}|shop|${roomsExplored}` `` so the same save always rolls the same stock.
- **The gear piece is fully random:** pick uniformly from every tier-1 weapon, armour, helmet and off-hand in `items` (the same pool `gearPiece()` in `loot.ts` uses for tier 1), and **never** weight or filter it by the roster's classes or heroes. Rarity from the tier's `rarity` weights. Make it with `makeGearPiece` and a uid like `` shop|${roomsExplored}|${i} ``.
- `restockIfDue(profile)`: when `roomsExplored - restockedAt >= restockRooms`, roll a fresh stock (unsold items are replaced, not added to) and set `restockedAt = roomsExplored`. Call it at the end of `bankRun`, after `settleBuildings`. The new game rolls the first stock in `newProfile`.
- `buyItem(profile, itemId)` now also refuses when `stock[itemId]` is 0 or missing, and decrements it. Add `buyGear(profile, uid)`: refuses when the piece isn't in `shop.gear` or gold is short, otherwise moves it into `roster.gear` and charges `shopRules.gearPrice[rarity]`.
- `upgradeShop(profile)`: refuses without the workshop, at the top tier, or with too little gold; otherwise charges the next tier's cost, bumps the tier and **restocks at once** from the new tier (the player sees what they paid for), resetting `restockedAt`.
- `roomsToRestock(profile)` for the UI.
- Tests: the starting stock is 3 potions, 1 lockpick and 1 common piece; buying empties a slot and then refuses; gear purchase moves the piece into the stash; restock happens at 15 rooms and not at 14, replaces unsold stock and is deterministic per seed; over many seeds the gear pool covers every gear slot and isn't tied to the roster (same draw whatever the roster); upgrade refuses without the workshop, then works, then restocks.

### Store actions (`src/store/gameStore.ts`)

`startBuilding(id)`, `buyGear(uid)` and `upgradeShop()`, the same shape as `renovateInn()`.

## 3. Screens

### West site panel (`SitePanel.tsx`, now aware of which site it shows)

Pass the site id from the hall (`panelOfBuilding` must keep `'west'` vs `'east'`). The panel shows one of:

| Workshop state | West site panel |
|---|---|
| `none` | Header "An empty site". The blurb. A row: hammer slot, "Build the workshop", its description, and a gold button "120 gold" (dimmed and showing the shop's "not enough gold" feedback when short). Below: "What it unlocks": Inn renovations, Shop upgrades, New buildings. |
| `building` | Header "The workshop · Under construction". A progress bar (the existing `HpBar` style is fine, or a bronze bar) with "7 / 15 rooms explored", and one line: "Builders need time. Explore dungeon rooms and they'll keep working." |
| `built` | Header "The Workshop". Short text and the list of what it unlocked, each with where to find it: "Inn renovations, at the tavern", "Shop upgrades, at Marrow's Goods". A dashed "Forge · Chapel · Training yard · Coming later" row stays as today. |

The **east site** keeps today's static locked panel, with the note changed to "Needs the workshop" before it's built, and "Coming later" after.

The frieze tag for the west site reads "Empty site", then "Workshop · 7/15", then "The Workshop". Update `villageLabels` accordingly.

### Tavern panel

Before the workshop, the renovation row shows the next renovation dimmed with a locked slot, the note "Needs the workshop", and a disabled "Locked" button instead of the gold button. After it, today's row is unchanged.

### Shop panel (`ShopPanel.tsx`; `/shop` keeps working)

- The grid shows only what's in stock, each slot with its count badge (×3). Sold-out slots stay in the grid, greyed, so the player sees what will come back.
- The gear piece(s) appear in the same grid, with their rarity frame; the tip card reuses the gear details already used by the inventory and the hero sheet (`GearDetails`, `AffixLines`), plus the price and Buy.
- A line under the grid: "New stock in 9 rooms" (`roomsToRestock`).
- An **upgrade row** at the top, built like the tavern's renovation row: before the workshop it's dimmed with "Needs the workshop"; after it, the next tier's title, description and gold button; at tier 2, "The shop is fully stocked, for now." with no button.
- Remove the "whole catalogue" listing: only stocked items show.

### The build tutorial (one time)

- Add `profile.seenBuildTutorial: boolean`, and reset it from the menu next to the fight tutorial's reset.
- It starts when the hall gains focus, the workshop is `none`, `gold >= buildings.workshop.cost`, and it hasn't been seen. It's a short, skippable 3-step overlay in the same bronze style as the first-fight tutorial:
  1. "There's gold in the chest. Time to rebuild." The frieze glides to the west site (`scrollTo`, as when tapping a building) and the site's tag lights up.
  2. The west site panel opens with the "Build the workshop" button highlighted: "The rubble left of the tavern can become a workshop. It opens renovations, shop upgrades and new buildings."
  3. After the player builds (or taps Skip): "Builders need time. Every room your mercenaries explore moves the work along." Then mark it seen.
- If the player builds before ever seeing the tutorial, mark it seen and don't show it.
- Under reduced motion, glide without animation.

## 4. Art: draw the workshop in the village's style

There's no workshop art yet, and **the rubble sprite must not stand in for it**. Draw a new workshop, in two stages, so it sits in the frieze as if it had always been part of the same set as the inn and the shop.

**Style, from the existing art (match it exactly):**
- Drawn in `doc/guild-hall/source/art.js`, next to `inn()`, `shop()` and `rubble()`, as a new `workshop(stage)` that returns `{ base, lights, smoke, glow }` like they do. Use only the `C` palette (timber, plaster, stone, roof, wood, bronze, lamp…) and the existing helpers (`R`, `roof`, `windowLit`, `windowLight`). Add a colour to `C` only if nothing there fits, and say so in your report.
- Pixel art on whole world units, flat colours, no gradients, no anti-aliasing, no outlines that the inn and shop don't have. Same light: dark, worn, lit only by warm windows and lanterns. Same ground line (y = 80) and the same stone footing as the inn.
- Two stages, both at **one shared box** so the swap never shifts anything (like the inn's stages):
  - `workshop_0`, **under construction**: the rubble partly cleared and stacked, a timber frame going up, a scaffold and a ladder, a half-laid roof, a sawhorse and a lantern hung on the frame (lit).
  - `workshop_1`, **built**: a low timber-and-plaster workshop with a wide open door or shutters, a lean-to with stacked planks, a small chimney (smoke emitter), a hanging tool sign in bronze, and one or two lit windows.
- The box: keep the building within **x −30…+26 wu** of the site's centre (the rubble's footprint, so `villageLayout` doesn't need to move) and up to **y 30** tall. Suggested `WORKSHOP_BOX = { x: -30, y: 30, w: 56, h: 52 }`. Add the matching hotspot (stage 0 and 1), glow ellipse and smoke emitter, as for the inn.
- Each stage gets its `_lights` layer (only the lit window and lantern pixels), so the existing flicker animates it.

**Export:** add `workshop_0`, `workshop_0_lights`, `workshop_1` and `workshop_1_lights` to `assetSvg`, and write the small script that turns them into PNGs the same way the other village sprites are stored: `name.png` at 2 px per wu, `@2x` at 4, `@3x` at 6, nearest-neighbour, with transparent background, cropped to the box. Put the script beside the source (for example `doc/guild-hall/source/export-village.mjs`, plain Node: the art is axis-aligned rects, so it can paint them straight into a pixel buffer and encode with `node_modules/pixelfx/tools/lib/png.mjs`; draw the workshop with `R` only, not `rot`, so this stays exact). Don't re-export or touch the existing PNGs. Copy the new files into `assets/images/village/`, and add `villageArt.workshop`, the box, hotspot, glow and smoke numbers to `src/content/village.ts`.

**Check it:** render the frieze with the workshop built and under construction, night and day, and look at it next to the inn and shop at 2x. It should read as the same hand. With the inn centred at 328, 390 and 430 pt wide, the workshop must still be out of view on the left (extend the layout test with the workshop box). Include both stages, cropped and at 4x, in your report.

## 5. Pixel effects (pixelfx)

Animate the new moments with `pixelfx`, the way the rest of the hall already does. Reuse an already-baked effect when one fits. When one doesn't, pick an effect from `node_modules/pixelfx/docs/CATALOG.md`, add it to `fxEffects` in `src/content/fx.ts` with one of the game's `fxPalettes` (brass, ash, ember… never the library's own colours), a fixed `seed`, `ptPerPx: 2` if it sits in the frieze's pixel grid, and a `still` frame for loops; then run `npm run fx:bake` and commit the generated sheets and `fx.generated.ts`. Put the names in a new `workshopFx` (and `shopFx`) block in `src/content/fx.ts`, like `villageFx`, never inline.

Where (a starting point; adjust if something reads better, and say so):

| Moment | Effect |
|---|---|
| Building starts (gold paid) | `guildFx.spend` over the build button, then grey dust (`enemy-down`) rolling off the west site as the rubble sprite cross-fades to `workshop_0`. |
| Under construction, while the site is on screen | Now and then (every 3 to 6 s, random), a small brass spark (`hit-spark`, or `impacts/blunt-hit` baked small in `ash`) at the frame, as if someone were hammering. Pauses when the hall isn't focused. |
| The workshop is finished (first time the hall is shown after it became built) | The same treatment as the inn's renovation (`villageFx.renovate`: dust at its foot, a brass burst over it) during the stage cross-fade, plus the frieze gliding to it once. Remember it's been shown (`profile.buildings.workshop.revealed` or similar) so it plays once. |
| A renovation or a shop upgrade unlocks (first time the panel is opened after the workshop) | A one-off `nav-glint` sweep over the row that was locked. |
| Shop upgrade bought | `guildFx.spend` over the button, then a brass burst over the shop building in the frieze. |
| Shop restocked (first time the shop is opened after a restock) | A short `collect-burst` over each new slot in the grid, staggered by about 60 ms. |
| Gear bought | `guildFx.equip` on the slot, like equipping. |
| Tutorial step 2 | A looping glint (`nav-glint` or a `pickups/power-star` baked in brass) on the "Build the workshop" button until it's pressed. |

Rules: everything goes through `PixelFx` / `useFxQueue`, so under reduced motion one-shots don't play and loops hold their `still` frame (or nothing). Keep effects behind the text and buttons they decorate, never covering a price. No effect plays twice for the same event after an app restart. Add a test that each new name in `workshopFx` / `shopFx` exists in the baked table (as `fx.test.ts` does).

## 6. Don'ts

- Don't change hiring, the tavern's offer, the dishes minigame, the loot rules or run gold.
- Don't weight the shop's gear piece toward the roster in any way.
- Don't make renovations or shop upgrades take build time. Only buildings do.
- Don't reuse or recolour the rubble (or any existing) sprite for the workshop, and don't edit the existing village PNGs.
- Don't put the numbers inline. Don't add new dependencies (`pixelfx` is already one).
- Don't build the Forge, Chapel or Training yard: they stay "Coming later".

## 7. Done means

Run the full Jest suite (488 tests on `main` today, plus yours), `npm run typecheck` and `npm run lint`. Then check on a device or simulator, and list anything you couldn't check:

1. A new game: the shop shows 3 minor healing potions, 1 lockpick and 1 common piece of gear, with "New stock in 15 rooms". Buying the lockpick greys its slot.
2. The tavern's renovation row and the shop's upgrade row are locked, with "Needs the workshop".
3. Coming home with 120 gold or more starts the tutorial: the frieze glides to the west site, the build button is highlighted, and building takes the gold and shows "0 / 15 rooms explored".
4. After runs totalling 15 explored rooms (a wiped run counts), the workshop is built, its tag reads "The Workshop", and renovations and shop upgrades unlock.
5. The shop restocks after 15 explored rooms and replaces what wasn't sold. Upgrading restocks at once with the new tier.
6. Bought gear appears in the inventory and can be equipped.
7. An old save opens on the new-game screen.
8. The workshop art, under construction and built, night and day, looks like it belongs with the inn and shop, and is crisp at 2x and 3x.
9. Each effect in §5 plays once where it should, and none play under reduced motion.

Report back with what you built, the files touched, the test count, the two workshop stages at 4x and the frieze with each of them (night and day), screenshots of the site panel in all three states, the tavern's locked renovation row, the shop at tier 0 and tier 1, and the tutorial's three steps, and anything you changed from this prompt and why.
