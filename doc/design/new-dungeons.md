# Two new dungeons: the Old Cemetery and the Collapsed Mine

Status: design, no code yet (2026-11-30). The implementation brief is `doc/design/new-dungeons-prompt.md`.

Today the guild has one place to go, **the Gnawing Caves** (tier 1, `src/content/locations.ts`, three map templates, enemies from the `ratCellar` and `goblinWarren` pools). This adds two:

| | **The Old Cemetery** | **The Collapsed Mine** |
|---|---|---|
| Role | Sideways: same tier as the caves, a different problem | Harder: the next tier up |
| Tier | 1 | 2 (tier 2 gear and enemies) |
| Problem to plan for | The dead get back up unless finished with **fire** or by a **Faith** hero | **Armour**, **kobold sappers** with telegraphed blasts, and **cave-ins** that eat torches |
| What the squad wants | A Cleric or Exorcist, fire (Ember oil, Firebombs, a fire weapon) | A Breaker (heavy weapons, Stagger), a Cunning hero for traps, someone to interrupt wind-ups |
| Threats | Holy 6, Darkness 3, Traps 2, Beasts 1 | Armoured 5, Darkness 4, Traps 4, Beasts 1 |
| Torches | 12 | 10 |
| Bosses | **The Hollow Sexton** (new) or the Grave Lord (existing) | **The Old Engine** (new) or the **Kobold Blastmaster** (new) |
| Unlocks | Beat the Gnawing Caves' boss once | Beat the Gnawing Caves' boss once **and** the workshop is built |
| Special loot | Holy water (new consumable) | Iron ore (new material) and tier 2 gear |

Every number below is a placeholder, to be tuned with `scripts/pace` and play.

---

## 1. The Old Cemetery

*"The village buried its dead on the hill behind the chapel. Something keeps digging them up."*

### 1.1 Mood

A walled hillside of leaning headstones, a lych-gate, open graves and a roofless chapel whose bell still hangs. Night, fog, one lantern. It's the same tier as the caves, so a level 1 to 3 squad can go, but the squad that cleared the caves (front-liner, ranger, rogue) will have a hard time if nobody can put the dead down for good.

### 1.2 The new mechanic: the restless dead

In the cemetery, **undead enemies get back up**.

- When an enemy with the `undead` tag (and not the `spirit` tag: ghosts have no body to raise) drops to 0 HP, it doesn't leave the fight. It lies as a **grave mound** for **5 s** (one round in round mode), then **rises** with **40%** of its max HP. It rises **once**; the second time it goes down for good.
- It stays down at once (it's **finished**) when the killing blow is:
  - a **fire** hit: an Ember-oil weapon, a fire-element weapon or class, a Firebomb;
  - from a hero with the **Faith** family tag (the Cleric and the Exorcist, or any hero carrying a Faith tag from gear or a trait);
  - or the fight is **consecrated** by Holy water (below).
- A fight isn't won while a mound is waiting to rise: the party has to wait it out (their gauges hold) and beat it again. That's the cost of not bringing an answer: a longer fight, so more damage taken.
- The Holy threat still works as today (missed, undead have more HP). The two stack: a squad with no Faith suffers twice, which is the point of this place.

Why this rule: it uses what the game already has (Faith tags, fire infusions, consumables), it's easy to read on screen (a mound with a countdown ring), and it doesn't punish a squad that brought the answer.

### 1.3 The dark: the dead grow restless

When the torches run out, the cemetery raises **Holy** instead of Darkness, by 1 level for every room entered (the caves keep raising Darkness). So a long, careless run gets harder in the same way the cemetery is already hard.

### 1.4 Enemies

Two pools, like the caves:

**`oldGraveyard` (exists, tier 1, PQ's):** restless bones (weak), grave robber (normal, humanoid, never rises), ghoul (tough). Boss: **the Grave Lord** (undead caster, magic).

**`chapelCrypt` (new, tier 1):**

| Id | Name | HP / dmg (tier 1 base) | Tags | Speed | Note |
|---|---|---|---|---|---|
| `corpseCrow` | corpse crow | 8 / 3 | bird, beast | fast | Never rises. Brings Beasts into the room's draw. |
| `mourningWisp` | mourning wisp | 12 / 4 | spirit, undead | normal, magic | A spirit: never rises, but Faith hits it harder as today. |
| `chapelWarden` | chapel warden | 18 / 5 | undead | slow | Armoured by name (add to `enemyArmourRules.names`). Rises. |
| `hollowSexton` (boss) | the Hollow Sexton | 50 / 6 | undead, caster | normal, magic | Tolls the bell (below). |

### 1.5 Boss: the Hollow Sexton

The chapel's last bell-ringer, still at his post.

- **Toll the bell:** when he first drops below **66%** and again below **33%** HP, he winds up a **Toll** (1.5 s, telegraphed like a big hit, a knockback delays it). When it lands, **every grave mound rises at once**, and if fewer than 2 of his allies stand, **a restless bones crawls out** (at most 2 per fight). It deals no damage.
- So against the Sexton, finishing the dead properly matters even more: a squad that leaves mounds behind faces them all again at once.
- He rises himself like any undead, unless finished. The boss's hoard follows the normal rules.

The Grave Lord stays as the alternate boss (the map draws one pool's boss as the boss and the other as the gatekeeper and wing guards, as in the caves).

### 1.6 Maps

Three new templates (`src/content/templates/cemetery.ts`), 5 columns wide like the caves, but laid out as **rows of graves**: long, parallel wings reached from the outer yard, and the chapel (the boss) at the top behind the gatekeeper. Drawn in the implementation brief.

### 1.7 Loot

- Gear and gold as in the caves (tier 1, same `lootRules`).
- **Holy water** (new consumable): drops only in the cemetery, weight 2 among its consumables. *"Sprinkled on the fight: the fallen stay down, and every undead or spirit enemy is scalded."* It works like the Firebomb (same damage), but only hits undead and spirits, and it consecrates the fight. One charge, like the other non-potion consumables. Icon: reuse `assets/icons/rpg/potion-blue-bulb.png`.
- Later, when monster parts are saved: grave dust (undead), ectoplasm (spirit), feathers (crows).

---

## 2. The Collapsed Mine

*"The guild's old iron mine, closed after the collapse. Kobolds have moved in, and they're digging with powder."*

### 2.1 Mood

Timber shoring, rail tracks, rubble, iron-red rock, a pit-head frame at the top. You go **down**: the way in is at the top of the map and the boss at the bottom. It's tier 2, a step up: tier 2 enemies and gear, two fewer torches, and three overlapping problems.

### 2.2 New mechanic 1: cave-ins

- Some corridors are **blocked by rubble** (a new door lock, `rubble`). The party can **dig through**: it costs **2 torches** (1 with a **Breaker** hero in the squad). With no torch left it can still dig, and the dark deepens by 2 instead.
- Rubble only ever blocks **shortcuts, an optional wing and side rooms**, never the only way to the keys or the boss. It's a trade: spend light now to save rooms (and torches) later, or reach the side loot.
- **Trap rooms** in the mine are cave-ins: if the squad's Cunning doesn't answer the Traps threat, the trap wounds as usual **and** the shoring gives way: **1 more torch** is lost.

### 2.3 New mechanic 2: sappers and lit charges

- A **kobold sapper** doesn't hit. Each of its actions is a **Lit charge**: a telegraphed wind-up (the clock's 1.5 s) that then hits **every hero** for 60% of its damage (like a boss sweep).
- What the existing fight already lets players do about it: a **knockback** during the wind-up delays it (existing rule), **Stagger** knocks its gauge back, and killing it first is the best answer.
- **Downed with a lit fuse:** a sapper that goes down during its wind-up drops the charge, and it blows up **its own side**: every other enemy takes 100% of the sapper's damage. Players learn to kill sappers mid-fuse. It reads well and makes the fight feel smart.

### 2.4 New mechanic 3: armour

The mine is the first place where most enemies are armoured (constructs and carapaces, via the existing `enemyArmourRules`), and the Armoured threat has the heaviest weight. Breaker heroes, heavy weapons and Pierce damage pay off. No new rule: it's a new reason to use the existing one.

### 2.5 Enemies

Tier 2, two pools.

**`koboldDiggings` (new, tier 2):**

| Id | Name | HP / dmg (tier 1 base) | Tags | Speed | Note |
|---|---|---|---|---|---|
| `koboldDigger` | kobold digger | 8 / 3 | goblinoid | fast | |
| `koboldSapper` | kobold sapper | 12 / 4 | goblinoid | normal | Lit charge (2.3). |
| `oreBeetle` | ore beetle | 16 / 4 | carapace, beast | slow | Armoured. |
| `koboldBlastmaster` (boss) | kobold blastmaster | 55 / 7 | goblinoid | normal | Sweep. Lights every fuse (below). |

**`deepWorkings` (new, tier 2):**

| Id | Name | HP / dmg (tier 1 base) | Tags | Speed | Note |
|---|---|---|---|---|---|
| `shaftCrawler` | shaft crawler | 8 / 3 | vermin, beast | fast | |
| `oreGolem` | ore golem | 16 / 5 | construct | slow | Armoured. |
| `rockGolem` | rock golem | (exists, `ogreQuarry`) | construct | | **Reused** as the tough foe. |
| `oldEngine` (boss) | the Old Engine | 75 / 8 | construct | slow | Armoured, enrage: it overheats. |

Typical fights then mix 3 diggers, a sapper with two diggers, a golem with a sapper, and so on, through the existing `encounterPool`.

### 2.6 Bosses

- **The Kobold Blastmaster** (sweep). When he first drops below **50%** HP, he **lights every fuse**: every standing sapper starts a Lit charge at once, and if none stands, one sapper scurries in (once per fight). The wing guards and gatekeeper drawn from his pool bring sappers, so the squad meets the trick before the boss.
- **The Old Engine**, a steam-driven ore crusher the kobolds got running again. Armoured (construct), slow, and it **overheats** below half HP (the existing `enrage` effect: harder hits and the clock's enrage haste). A Breaker squad melts it, others grind.

### 2.7 Maps

Two new templates (`src/content/templates/mine.ts`), **way in at the top, boss at the bottom**, a little taller than the caves, each with **two rubble doors** (a shortcut and an optional wing) and a side room. Drawn in the brief.

### 2.8 Loot and the workshop

- Gear is tier 2 (the loot code already picks the location's tier), gold and XP scaled up a bit (`lootRules` by location: fights 5–12, loot rooms 12–28, boss 45–70; XP 18 / 120).
- **Iron ore**, a new material banked with the run: won fights 0–1, loot rooms 1–3, the boss 3–5. Lost on a wipe like the rest.
- **What ore is for (decision for Clovis):** the workshop is the reason the mine reopens ("the carpenter shores up the entrance"), and the mine is where the guild's building material comes from. Proposal: the **Forge**, the next building on the east site ("Coming later" today), costs gold **and ore**, and is designed separately. Until it exists, the shop buys ore at 4 gold each so it's never dead weight.
- Later, when monster parts are saved: cogs (constructs), goblin ears (kobolds), chitin (beetles).

---

## 3. Unlocks and the Set Out panel

- The Set Out panel lists every location. Locked ones are dimmed, with a padlock and their condition:
  - Old Cemetery: *"Beat the Gnawing Caves' boss."*
  - Collapsed Mine: *"Beat the Gnawing Caves' boss and build the workshop."*
- When a location unlocks, the next time the panel shows, its card gets a one-off brass glint, and the frieze's "Set out" button pulses once.
- Each card shows the location's new **vignette** (art, §4) and a short line on what to bring, generated from its threats as today plus one written line per location ("Bring fire or faith: the dead get back up." / "Bring hammers and keep the torches: the tunnels give way.").
- The mine's card also says "Tier 2 · harder".

To know this, the profile records **bosses beaten per location** (`cleared`), and the run's banked **materials** (`ore`). That's a save change (version 6 → 7, migrated, not reset).

---

## 4. Art

All new, in the existing worn bronze and dark pixel style (the village frieze's palette in `doc/guild-hall/source/art.js`, drawn on whole pixels, flat colours, no anti-aliasing, lit only by warm lanterns). Nothing existing is recoloured to stand in.

| Asset | What it is | Where it shows |
|---|---|---|
| `map/grave_soil` | 32×32 seamless floor tile: dark peat, root threads, stone chips, a rare muted-green grass tuft | The map panel's background in the cemetery (today `map/stone`) |
| `map/mine_rock` | 32×32 seamless tile: dark rock with iron-red and brass ore flecks, the odd plank splinter | The map panel in the mine |
| `map/rubble` | Rubble door marker, same size and placement as `map/padlock`: a heap of stones under a broken beam, bronze-lit edges | Blocked rubble doors on the map |
| `locations/cemetery_vignette`, `mine_vignette`, `cave_vignette` | 160×48 wu frieze-style scenes: lych-gate, crooked headstones, a chapel with a bell tower and one lantern / a pit-head frame, rails, a cart and fallen timbers / the cave mouth, for consistency | The top of each Set Out card |
| `locations/*_emblem` | 24×24 pixel emblems (headstone and bell / pick and pit-head / fanged cave mouth) | In place of each location's emoji |
| `fight/grave_mound` | A small earth mound with a tilted marker, sized like an enemy token | Where a downed restless enemy waits |
| `items/iron_ore` | Item icon in the existing icon style | Inventory, run summary, shop |

## 5. Pixel effects (pixelfx)

Baked like the rest (`src/content/fx.ts`, game palettes only), grouped in a new `dungeonFx` block.

| Moment | Effect |
|---|---|
| An undead goes down and will rise | `spawn/poof` (ash, the existing `enemy-down`) then a slow `fire/spirit-flame` loop in `bile`, small, over the mound |
| It rises | `spawn/summon-rise` in `ash` |
| Finished by fire | `spawn/dissolve-burn` in `flame` |
| Finished by Faith or Holy water | `spawn/soul-rise` in `brass` |
| Holy water used | `holy/blessing` in `brass` over the party, then the fight's undead flash |
| The Sexton tolls the bell | `holy/halo` in `ash` as a ring over him, while every mound rises |
| A sapper's Lit charge (wind-up) | `fire/candle`'s flame, cropped and small, `flame`, looping on the sapper |
| The charge blows | `explosions/dirt-explosion` in `ember` over the party; on the enemy side when a sapper is downed mid-fuse |
| The Blastmaster lights every fuse | `lightning/spark-arc` in `brass` over each sapper |
| The Old Engine overheats | `explosions/smoke-bomb` in `ash`, once |
| Digging through rubble (map) | `explosions/dirt-explosion` in `ash`, small, on the door, and the existing torch flicker |
| A cave-in trap | `impacts/heavy-landing` in `ash` on the room, then `torch-low` on the torch chip |
| Map ambience | Cemetery: a slow `weather/fog` in `ash` at 6 fps across the map's lower edge. Mine: a `water/drip` in `ash` now and then. Paused off screen, still under reduced motion. |
| A location unlocks | The existing `nav-glint` over its card, once |

## 6. Open questions for Clovis

1. **Ore's use.** Proposed: the Forge (designed next) costs ore; meanwhile the shop buys it. Alternative: shop tier 2 costs ore too.
2. **Rising once vs. every time.** Proposed: once. "Every time until finished" is much harsher and could softlock a squad with no answer (it's capped by the 100 s clock, but feels bad).
3. **Mine unlock.** Proposed: caves' boss + workshop. Alternative: also require the cemetery cleared, making it a strict chain.

## 7. TODO: dungeon rotation and regional resources

Not part of this brief's build. The idea and its assessment now live in **`doc/TODO.md`** (the project's TODO list), under "Dungeon rotation and regional resources". The early-game draft (`doc/design/early-game-progression.md`) adds the first common resources (provisions and timber).

### How it touches this brief

- **Iron ore** (§2.8) becomes the first of these resources: the mine's, and later one other hard or normal dungeon's. Open question 1 (ore's use) is answered by this system once it's designed.
- The **unlock conditions** (§3) would become "available in the rotation" rather than "unlocked forever", or unlock a dungeon into the rotation pool. Decide which when the rotation is designed.
- The cemetery's resource would likely be **bone** (or grave dust, if monster parts become the resources).
