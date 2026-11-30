# Bottom nav bar for the guild hall: implementation prompt

You are adding a **bottom navigation bar** to the landing "Guild Hall" screen of **Pocket Mercenaries** (Expo ~58, React Native, TypeScript, Zustand, Reanimated 4, Jest). Work on the **`guild-village`** branch (do not merge it, do not push). Ask before anything destructive in git. Never touch `../pocket-quartermaster`. Don't hand-edit lockfiles, don't start long-running processes.

## 0. Before you start

- Read `doc/guild-hall/implementation-prompt.md` (the hall rework spec — the frieze, panels and save v5 are already built and committed on `guild-village`).
- Open and play with **`doc/guild-hall/bottom-nav-mockup.html`** (open it from disk in a browser; all images are relative, no server needed). It shows the landing with the real village PNGs and five nav variants:
  - **A** full bronze bar, clean (rejected: too flat/clean),
  - **B** bronze with Set out raised above the bar,
  - **C** today's dark bar with bronze edge (the current look),
  - **D** **worn bronze** — chipped noise-displaced edges, hammer dents, scratches, rivets along both edges, Set out in a dark plate, active tab with a gold tick,
  - **E** old worn silver, same wear.
  - The decision from the design discussion: the bar must look **used and worn** — chipped edges, dents, rivets — not flat. Start from **D (worn bronze)**; keep **E (worn silver)** in the mockup as the alternative if the team prefers it. Each variant is shown in a phone and as a 2× zoom.
- **No new dependencies.** `react-native-svg` is NOT installed and must not be added — the mockup's SVG filters don't port. In-app the worn bar must be either (a) image asset(s): one horizontally tileable worn-bar tile with rivets/dents baked in (pixel art, integer scaling, density @1x/@2x/@3x like `assets/images/village/`), exported/drawn from the mockup's look, or (b) the existing `BronzeFrame` edge tiles with the chipped/broken variants mixed in (see how `BronzeFrame` picks `bronze_edge_*_chipped`/patina tiles by seed). Pick one, say which in your report.
- Current state on the branch: `src/app/index.tsx` has `Hall` = top bar (village name, guild line + runs, gold chip, padded by `insets.top`), `VillageFrieze`, an **action rail** (bronze-framed `Set out` + `Inventory` buttons), and a lower `BronzeFrame` panel (roster default; tavern/shop/site panels opened by tapping frieze buildings; cross-fade; Android back closes a panel first). `src/components/village/{VillageFrieze,ShopPanel,TavernPanel,SitePanel}.tsx` exist. Save is v5 (`innTier`, `tavern`). 537 tests green on the branch.

## 1. What to build

**Bottom nav bar** on the hall screen, replacing the action rail, holding exactly:

| Entry | Behaviour |
|---|---|
| **Inventory** | `router.push('/inventory')` |
| **Set out** | primary action: `router.navigate('/location')`, disabled when `profile.squad.length === 0`. Visually primary (dark plate with gold icon/text, wider slot — see mockup D) |
| **Settings** | `router.push('/menu')`. The `main-menu` branch (settings cog, `/menu` route) is **not merged yet** — check whether `src/app/menu.tsx` exists on your base; if it doesn't, do NOT pull that branch in yourself: make the Settings entry render disabled with label "Settings" and a comment, so merging `main-menu` later just wires the route |
| **Roster** | swaps the lower panel to the hero roster (same panel content as today's default). This is the "home" entry and shows the active state |

- Order left→right as listed: Inventory, Set out, Settings, Roster.
- The bar sits at the very bottom of the screen, **padded by `useSafeAreaInsets().bottom`** (home indicator), full width, above everything else.
- Active state: gold tick on the top edge of the active entry (mockup D) + lighter icon/label. Roster is active when the roster panel is open; when a building panel (tavern/shop/site) is open, no nav entry is active (or Roster stays active if you prefer — pick one and note it).
- Icons: pixel-art icons in the game's style. Reuse existing ones where they fit (Roster → `war-banner.png`, Set out → `stone-tower.png` gate); a bag and a cog need to be added as new pixel icons under `assets/icons/` (integer-scaled PNGs, @2x/@3x if the source is scalable, like the village art). Labels in the game font, ~11.5 pt.

## 2. The lower panel: what sits below the frieze

With the rail gone, the area between the frieze and the bottom nav must not look empty. Make the **default panel a "guild overview"** (see the phone in the mockup):

- header "The Guild Hall" (+ guild rank if one exists — check `content/roster.ts`; otherwise omit rank),
- a stats row: **gold banked**, **heroes n / cap** (`rosterCap(profile)`), **last run result** (won/lost/left + gold — derive from profile; if there's no stored last-run summary, show runs played instead and note it),
- "The squad" — the current squad members at a glance (class icon, name, level, HP bar using `HpBar`), tappable → `/hero?id=…`,
- a hint line: "Tap a lit building in the village above — the inn, the shop, an empty site."

Panel behaviour stays as today: tapping a frieze building swaps in tavern/shop/site (cross-fade 150 ms, none under reduced motion), the **Roster nav entry** swaps in the existing hero list (header "Roster", count `n / rosterCap`, hero cards with squad mark + injured badge, tap → `/hero?id=…`). **Remove the Squad button from the roster panel** — the roster list is enough (the `/squad` route itself stays; `/location` still links to it for choosing the squad). ✕ / tapping the open building / Android back return to the overview (the default), not the roster.

## 3. Constraints

- Don't change the frieze (`VillageFrieze`), the shop/tavern/site panels' logic, hiring rules, prices, or the `/shop`, `/inventory`, `/squad`, `/hero` routes.
- Keep panel state in `Hall` (`src/app/index.tsx`); put the nav bar in a new `src/components/village/BottomNav.tsx`. Cross-fade panels as today (`FadeIn`, skipped under `useReducedMotion`).
- No emoji mixed with words in one `Text` (use `IconLabel`/separate elements); `src/components/noMixedEmojiText.test.ts` enforces it.
- Numbers/names in `src/content/` (e.g. add nav labels to `src/content/village.ts`), not inline.
- Tests: keep the suite green and add coverage — a screens test that the nav renders the four entries, Roster swaps the panel, Set out navigates to `/location` (and is disabled with an empty squad), Settings is disabled until `/menu` exists. Update existing hall tests if the default panel changes ('Set out' text must still be findable — it now lives in the nav).

## 4. Done means

- `npm test`, `npm run typecheck`, `npx expo lint` all green; commit on `guild-village`.
- `npx expo export --platform android` bundles (web export fails on missing react-native-web — pre-existing, ignore).
- On a device/simulator: the bar clears the home indicator, the worn bar reads as battered metal (chips, dents, rivets) at 2x/3x with no blur, active entry is marked, all four entries work, panels cross-fade, Android back closes a panel then leaves.
- Report: which look you built (D/E/other) and how (asset vs BronzeFrame tiles), files touched, test count, screenshots of the landing with each panel, and anything you changed from this prompt and why.
