# Act I at a glance: goal and flow

Status: review summary, 2026-12-03. Built from `early-game-progression.md` (partly outdated), the act-one part 1/2/3 prompts, the shop-cart add-on, `endless-woods.md`, `difficulty-pass-balance.md`, and the code on `main`, `difficulty-pass` and `endless-woods`. **Built** means on `main`. **Branch** means built on `endless-woods` (which contains `difficulty-pass`), not merged yet.

## The goal

The company was sold out by its lord. The wounded captain (the player) escapes with three heroes and lands at a ransacked tavern on the old road. Act I turns that tavern into a working guild base in about 40 to 60 minutes. It has four aims:

1. **A reason to be here.** Revenge and rebuilding. The goblins are scouts for the warband that broke the company.
2. **Unlocks with a face.** Each village piece opens because someone was rescued or fed: Odda (the inn and healing), Tamsin (the workshop), Marrow (the shop), and later the reeve (the Night Watch, then Act II).
3. **Taught by play.** One or two mechanics a step, met in a room. No text tutorials.
4. **Levelling ground.** Heroes reach about level 3 or 4 before the caves. The woods and the ravine stay open for recruits to catch up.

Two food resources come in: **meat** (raw, from the woods — the larder, the campfire, Tamsin's lure all spend it) and **provisions** (cooked by Odda's kitchen from meat, and what hot meals spend). **Timber** also comes from the woods, **stone** from the ravine. Gold is always short. The dishwashing is the free fallback heal when the guild is broke.

## The flow

| # | Step | What the player does | What it unlocks | What it teaches | Status |
|---|---|---|---|---|---|
| 0 | **The escape** | Picks the 3 heroes who carry the captain out of today's offer. The others stay to hold the gap. Voiced intro cards. | The dark inn on the frieze | Who they are, and why the captain never fights | Built |
| 1 | **The ransacked cellar** | Taps the boarded-up tavern and chooses "Explore the cellar", then fights 2 goblin runts (2 rooms) | The Goblin Trail. A one-time hint then points at **Dungeons**. | Fighting, specials (first-fight tutorial), the Dungeons tab | Built. Always won. |
| 2 | **The Goblin Trail** | A 5-room daylight story map with a fork of two previews — one fork room carries a fixed **Beasts** threat (a goblin with his snarling dog), the other none — and a goblin raid leader in the camp | **Odda** is rescued. The inn lights up, gives paid healing at half price, and starts the larder quest. The woods open. The caves, the cemetery and the mine stay hidden until Act II. | The map, enemy previews, a first choice, the first threat, wounds carried home | Built. Tuned to be always won (difficulty pass, branch). |
| 3 | **The Hunting Woods** (endless) | **Run 1 is one stretch**: its far room is a way out ("the trail goes on, but not today") with "Head home". **From run 2**: stretches of 5 to 8 rooms, a **campfire** at the way deeper (free before the kitchen, then 3 meat, +30% HP), then go deeper. Packs grow every 3 rooms. Leave any time and keep everything; a wipe loses it all and comes home knocked out. | Meat for Odda's larder (goal 40), timber, gear capped at **uncommon** | Torches over a whole run, greed versus safety, attrition, healing costs | Branch |
| 3a | Captain's **family tags** tips | From the second woods run: Wild answers beasts, Watch answers the dark. The first run with 2 Wild tags explains level 1 and level 2. A sure uncommon Wild piece sits near the way in on run 1. | Nothing | Family tags and squad building for threats | Branch (the tags UI itself is on main) |
| 3b | **Old one-eye** (elite) | From the second woods run, the first fight room at depth 6+ (band 2) is his, until he has been beaten once. Then he roams as before: band 3 and up, 12%. The door reads "Huge tracks, one eye". | 4 to 5 meat and a sure uncommon piece | Reading a room before going in | Branch |
| 3c | **First recruit** | The first woods run banked brings a **free recruit** (pick 1 of 3). No wanderers: before the kitchen the free recruit is the only way to hire. | A 4th hero | Hiring | Built (wanderers removed, flow fixes) |
| 4 | **Tamsin** | At 18 meat brought home, he is heard of: on the next woods run his room's door shows from anywhere — the wolves and his portrait, "Up a broken tree". His room offers **fight the wolves** (+5 timber on a win) or **lure them off · 3 meat** (no fight, no bonus). | The **workshop** (60g + 10 timber, 12 rooms to build), offered by his 3 voiced hall cards. | A story lead seen from the map's start; spending meat in the field | Built (voiced dialogue on main) |
| 5 | **The workshop finishes → the cries → the Ravine** | When the workshop stands (12 rooms after it started), Tamsin's stone card plays in the hall; the next woods run hears shouting after 2 rooms. An edge marker offers to leave toward it. | The **Ravine** (a repeatable zone, 6 to 8 rooms) and Odda's lockpick. The workshop's first use meanwhile: **torch bundles** (3 timber → +2 torches on the next woods or ravine run). | Side doors (Cunning or a lockpick), rockfall rooms with the Traps threat | Built (cries re-keyed to the workshop's finish, flow fixes) |
| 6 | **Marrow** | On the first ravine run he's in a random, unmarked room. Hot-and-cold lines guide the player. Freeing him costs **1 torch**. His third card promises the shop's upgrade. | **Marrow's cart** in the empty spot by the inn (shop tier 0, with tier 1's cost as a "next" hint). **Stone** joins the renovation and shop-upgrade costs. | Reading the map, spending light | Built |
| 7 | **Odda's kitchen** | Hands over 40 meat at the tavern (an explicit "Give" tap), then cooks meat into provisions there ("Cook 6 meat → 6 provisions") | **Recruiting** (the regular tavern offer) and **hot meals** (healing paid in provisions) | A full roster, a second currency for healing | Built |
| 8 | **The Night Watch** | 3 short night maps of village lanes, with a threat in every room. The goblin scout is caught on night 3. | **Act II**: the Gnawing Caves (the caves, the cemetery and the mine appear on Dungeons only now) | Choosing the squad for the threats | Planned |
| — | **XP catch-up** | | Full XP for heroes below the guild's average level | Act I zones as a levelling ground | Planned. Today the tier-based `lowerTierShare` applies, and Act I zones are tier 1. |

One line in the hall under the frieze gives the current goal at each step (`currentObjective`), in the overview hint's place.

### Two side rules running through Act I

- **Healing.** Heroes come home with the HP they ended on, and a wipe means knocked out. Odda heals for gold at half price, and with provisions once the kitchen opens. The dishwashing is free, but only when the guild can afford neither: otherwise Odda teases the player away from the sink. Nothing makes a hero wait.
- **No soft-locks.** Story maps record no wounds on a wipe. Tamsin and Marrow come back on the next run if missed, and the cries' flag is set as soon as the line shows.

## Open questions

1. **Dead protect-fight code.** Tamsin no longer fights, but `fight/ally.ts`, `tamsinHp`, `tamsinTargetWeight` and the pace script's Tamsin room remain. Keep them for a later escort, or remove them?
2. **Timber is quiet in the woods.** `endless-woods.md` only talks about meat, but timber still drops from loot rooms and felled trees. Felled trees appear at weight 1 of 8, so 10 timber for the workshop may take a while — the workshop's torch bundles now spend it earlier. Confirm it's intended.
3. **Levels versus tiers.** The woods, the ravine and the caves are all tier 1, and catch-up XP isn't built, so nothing stops veterans farming the woods or makes recruits catch up faster. The Act I target of level 3 or 4 is unmeasured: the difficulty pass tested the ravine at level 2 (68% full clears) and the caves at level 3.
4. **Still open from the design:** whether Odda's discount stays a flat 50% (Q10), roster size before the kitchen (Q11, now up to 3 + 1 free), whether the Night Watch is 3 story maps or a recurring raid (Q8), and whether the cave difficulty should be raised for level 3 or 4 heroes (Q7).
5. **Merge order.** `endless-woods` (with `difficulty-pass`) isn't on main. Until it merges, main still has the old 6-to-8-room woods with old one-eye as their boss, and the trail at its old, losable strength.

Answered by the flow fixes (`act-one-flow-fixes-prompt.md`) and now the flow above: meat versus provisions (two resources), the caves gated to Act II, the campfire free before the kitchen, old one-eye met once from run 2, and `early-game-progression.md` superseded by this page.
