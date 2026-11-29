# Equipment drawer redesign: plan

Replaces the hero sheet's slot picker (the button list under "Choose for …")
with the inventory grid in a drawer over the bottom half of the screen, and
puts worn bronze frames on the sheet.

## Where things live

- Sheet: `src/app/hero.tsx`. Its native header is hidden (`_layout.tsx`) so the
  sheet draws its own (back button, name, class and level, XP bar, next hero).
- Grid: `Cell` and the grid layout move from `src/app/inventory.tsx` into
  `src/components/InventoryGrid.tsx` without restyling. They gain two optional
  props: `selected` (green inner line) and `greyed` (dark, grey, faded icon).
  The inventory screen uses the component as before.
- Bronze: `src/components/BronzeFrame.tsx`, with tiles in `assets/images/bronze/`
  (the originals and their sources are in `textures/`). Tiles are chosen by
  `createRng(frameKey|size|edge)`, so a frame looks the same on every launch.
- Colours: new `bronze` and `sheet` tokens in `src/theme.ts`. Existing tokens
  are reused where they match.
- Rules: `src/game/equipment/bag.ts` (pure, tested):
  - `heroBag`: the drawer's cells in order.
  - `slotFit`: why an entry can't go in a slot, or null. The drawer greys by it
    and equips through it.
  - `equipFromBag`: equips, and the replaced item takes the new item's cell.
  - `unequip`.

## How it maps onto this game

- The game has no class or level restrictions on gear. The fit rule checks the
  item's slot, whether another hero wears it, that consumables go only in
  consumable slots, that the Alchemist's second slot takes healing potions only,
  and that there is stock left.
- The bag has no capacity: the grid grows by rows. So "Bag full" can never
  happen and isn't shown.
- Bag cells are derived from `roster.gear` order and `consumables` key order.
  Swapping an item in place reorders those. The save shape doesn't change, so no
  migration is needed.
- The stat summary uses Dmg (Power + Magic), Def (Armour + Resistance), Spd and
  HP. Gear has no heal stat; a consumable shows its effect text instead.

## Behaviour

Closed and open states, compare bar, preview bob, slot flash, light haptic and
close paths (✕, back via `usePreventRemove`, tap on empty panel space), as in the
brief. Animations use Reanimated: 350 ms, `Easing.bezier(.3,.8,.3,1)`.
`useReducedMotion` makes them instant and turns off the bob.
