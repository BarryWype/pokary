# Early game progression: a story-led first act

> **Superseded by [act-one-overview.md](act-one-overview.md)** (2026-12-03 flow fixes): the built flow now lives there.

Status: **draft v2, refined with Clovis** (2026-12-01). No code yet. Every name and number is a placeholder.

Today a new guild picks 3 heroes and goes straight into the Gnawing Caves, a 20-room tier 1 dungeon with keys, a boss door, torches and threats all at once. Gold is the only goal, and the workshop tutorial fires when the chest reaches 120 gold.

This draft puts a short, story-led **Act I** in front of the dungeons. It is played on small maps (4 to 8 rooms), it doubles as a levelling ground, and each step unlocks one piece of the village through a character met in play, rather than a gold threshold. The existing dungeons become **Act II** (Gnawing Caves, Old Cemetery) and **Act III** (Collapsed Mine and the hard dungeons to come).

Related docs: `doc/design/workshop-and-shop-prompt.md` (the workshop and shop this changes), `doc/design/new-dungeons.md` (Acts II and III), `doc/TODO.md` (resources and rotation).

### Changes in v2

- The premise is now Clovis's: a betrayed company, a badly hurt captain, and the picked heroes as the escort while the rest hold the line (§2).
- Mechanics are taught by play, one or two at a time, never by blocks of text (§1, §6).
- NPCs use portraits reused from Pocket Quartermaster (§6).
- The Hunting Woods take 3 or 4 full clears. Tamsin is met **in the woods** at about 45% of the food goal (§3.2).
- The Ravine opens from cries for help, once the workshop is started or the food goal reaches about 75%. It's now the **second repeatable zone**, for **stone**, and Marrow is in a random room of the first run (§3.4).
- Tamsin and Marrow are found in two deliberately different ways (§3.5).

---

## 1. Goals

1. **A reason to be here.** The player knows who they are, why they don't fight, and who they owe.
2. **Taught by play.** Each step brings one or two new mechanics, met in a room, not read in a card: by the caves the player has used everything once.
3. **Unlocks with a face.** The workshop, the shop and recruiting open because someone was saved or fed, not because a number was reached.
4. **Levelling ground.** Act I takes the first three heroes to about **level 3 or 4**, and the woods and the ravine stay open afterwards so new recruits can catch up.
5. **Gold feels short.** Nothing is free, except the first recruit: healing, hires, the workshop and the shop all cost gold, and the player should always want more of it than they have. The dishwashing is the one fallback, paid in effort rather than gold.
6. **Short.** Act I takes **40 to 60 minutes**: about 8 to 10 runs of 4 to 8 rooms.

---

## 2. The setup

### 2.1 Premise

> *The company held the pass for Lord ___, who sold it. When the enemy came over the ridge, the lord's men opened the gate and stood aside. The captain took a blade in the side in the first hour.*
>
> *In the dark, the last of the company gathered around him. "You're the company now. Get out, keep the name alive, and make him pay." Three of them would carry him out. The rest would hold the gap as long as they could.*

- **The player is the captain**, too badly wounded to fight, which is why they command and never appear in battle. Healing the wound can be a much later story beat, or never.
- **The hero pick is the escape.** The new-game screen shows today's offer (one hero per base class) as **the survivors of the company**. The player picks the **3 who carry the captain out**. The others **stay behind to hold the line**: one closing card shows them turning back toward the gap. Those classes can come back later as recruits, or even as survivors found in Act II or III (open question 2).
- **The goal is revenge and rebuilding.** Keep the company alive (the guild) and avenge it on the lord who betrayed it. That's the long arc, well past Act I.
- **The goblins.** At dawn, the escort finds a tavern on the old road, ransacked by goblins. The goblins are a local problem at first. Whether they tie back to the lord (he sold the pass to a warband whose scouts they are) is open question 1. The orc warband (`orcWarcamp` and the Orc Warlord already exist in the enemy data) is one way to tie it.

### 2.2 Cast (placeholder names)

| Who | Met | Unlocks |
|---|---|---|
| **Odda Brack**, the tavern keeper | Taken by the goblins, rescued on the Goblin Trail | The inn as the guild's base, the dishwashing, the food quest |
| **Tamsin**, a carpenter | Cornered by wolves in the Hunting Woods | The workshop |
| **Marrow**, a pedlar | Lost in the Ravine, his cart wrecked | The shop |
| **The reeve** of the village | Comes to the inn once the kitchen is open | The Night Watch, then Act II |

Each NPC has a **portrait** reused from Pocket Quartermaster's portrait set (§6). Hero portraits are left for later. Picked so far (from `../pocket-quartermaster/assets/characters/`): **Tamsin** `monk/457.png`, **Marrow** `monk/459.png`, **the reeve** `porter/434.png`. Part 1 picked **the captain** `warrior/296.png` and **Odda** `cook/181.png`. (`warrior/290` to `299` are all variants of the captain's face: don't reuse them for another NPC.)

---

## 3. Act I, step by step

| Step | Place | Kind | Rooms | Enemies (existing pools) | Resource | Unlocks | Mechanics it brings |
|---|---|---|---|---|---|---|---|
| 0 | The ransacked tavern | Scene + 1 fight | 1 | 2 goblin runts | | The trail | Fighting, specials |
| 1 | **The Goblin Trail** | Story, once | 5 | `goblinWarren`, scaled down | | Odda, the inn, the food quest | The map, enemy previews |
| 2 | **The Hunting Woods** | Repeatable | 6 to 8 | woods beasts (§3.2) | **Provisions**, **timber** | A free recruit after the first run, Tamsin at ~45% | Loot rooms, torches, leaving early |
| 3 | **The Workshop** | Building | | | gold + timber | Renovations, shop upgrades | Building, room-time |
| 4 | **The Ravine** | Repeatable | 6 to 8 | `spiderBurrow`, `smugglersCove` | **Stone** | Marrow and the shop (first run) | Side doors and lockpicks, traps |
| 5 | **Odda's kitchen** | Goal met | | | provisions | Recruiting, the reeve | Hiring, a squad of more than 3 |
| 6 | **The Night Watch** | Story, 3 short maps | 4 to 5 | `millRuins`, `goblinWarren` | gold | Act II (the caves) | Threats, squad choice |

### 3.0 Prologue: the ransacked tavern

- After the escape card, the game opens on the village frieze with only the inn, dark, and the rubble on each side (as today).
- One short card: *"Muddy little footprints. Goblins. And they took someone."* The rest is shown, not told: the frieze's inn has a smashed door, and the Set Out button pulses.
- Two goblin runts still loot the cellar: **the first fight**, with today's first-fight tutorial, which is the one place where a few lines of help stay. It can't be lost (§5).
- After it, the Set Out panel has one place: the Goblin Trail.
- No shop, no site panels yet: the frieze tags read "Boarded up" and "Rubble".

### 3.1 Step 1: the Goblin Trail (story, once)

- **Map:** 5 rooms, nearly a line with one fork. No keys, no locks, no torches (daylight). **New:** moving on the map, and the enemy preview before entering a room. The fork shows two previews side by side, so the player makes their first choice.
- **Enemies:** `goblinWarren` (goblin runt, goblin, goblin slinger) at about 60% strength. The camp holds a **raid leader** with mini-boss scales (`mapRules.scales.miniBoss`), not the Goblin Chief, who stays for the caves.
- **Rewards:** about 25 gold, a minor healing potion, one common weapon in the camp. XP as normal fights.
- **End:** Odda, tied up in the camp. Card: she gives the guild the run of the inn "as long as you keep the goblins off it", and asks for food: her larder was stripped. **The food quest starts.**
- **Unlocks:** the inn as base (tavern panel with healing and the dishwashing, hero sheets, inventory), and the Hunting Woods.

### 3.1b Healing at the inn (Odda's discount)

Heroes come home from a run **with the HP they ended it with**. They aren't healed for free: Odda patches them up for a fee.

- **Gold:** one tap on the tavern panel, "Heal all · 12g", priced by **missing HP** (a hero can also be healed alone). Aim for about a fifth of an Act I run's gold, so it's a small, steady cost, never a wall.
- **Odda's discount:** once rescued, she gives the company **a discount for life**, "but not free, I can't afford that". The price shows the full price struck through beside hers, so the player sees what they're saved. (Open question 10: a flat discount, or one that grows with the inn's renovations.)
- **Hot meals:** once her kitchen is open (§3.6), Odda can heal with **provisions instead of gold**: "Heal all · 4 provisions". This is what provisions are for after the food quest, and it keeps the woods worth running.
- **The floor stays the dishwashing.** With no gold (and no provisions), the dishwashing heals everyone for free, as today. **Only when broke:** if the guild can afford the heal, Odda stops the player at the sink with a teasing line ("I can hear your purse jingling from here. Put the apron down.") and points them to the heal. Nothing in this rule makes a hero wait, so it can't soft-lock.
- **No waiting mechanics.** Heroes are never benched by a timer, a bed or a rest period: an earlier idea (rest by explored rooms) was dropped because a wiped guild could be left with nobody to send.

### 3.2 Step 2: the Hunting Woods (repeatable)

- **Odda's quest:** bring **40 provisions** so she can cook again. A meter on the tavern panel and on the woods' Set Out card. A **full clear gives about 11 to 13**, so 3 or 4 full clears; leaving early gives less.
- **Map:** 6 to 8 rooms, 2 or 3 templates, no keys or boss door. **New:** **loot rooms** (game trails, a hunter's cache), **torches** (6 of them, so wandering costs light) and **leaving early**, which still banks what was found.
- **Enemies:** forest beasts at tier 1 strength. The mobs exist at tier 2 (`wolfPup`, `greyWolf`, `thornPiglet`, `wildBoar` in `wolfDen` and `boarThicket`). Make a tier 1 pool, `forestEdge`, reusing those mob definitions with a tier 1 strength, plus `giantRat` for the undergrowth. The deepest room holds an optional **old one-eye** (a big wolf or boar) as the run's mini-boss.
- **Resources:** **provisions** from won fights (1 to 2), loot rooms (2 to 3) and one-eye (4). **Timber** from loot rooms (1 to 2) and a felled-tree room (3), needed for the workshop.

**Tamsin, at about 45% of the goal (18 of 40 provisions):**
- On the next woods run, one room is replaced by a scripted encounter: the preview shows wolves **and a figure up a broken tree**. It is the run's furthest room from the way in, so the player has to choose to go there.
- **The fight is a protect fight** (new mechanic): Tamsin is on the field as a non-fighting ally with a small HP bar, and some of the wolves go for him. If he drops, he's only knocked out and the fight goes on, but the reward is smaller (open question 5). Specials that taunt, heal or knock back suddenly matter.
- **After the fight:** Tamsin's portrait card: he's a carpenter from the village who went for timber and met the pack. He'll build the guild a workshop on the rubble west of the inn.
- **Unlocks:** the workshop (step 3).

**New recruits before the kitchen (a trickle):**
- **The first one** comes home with the squad from the **first woods run**: a straggler who smelled the fire, or a hunter who saw them fight. The player picks 1 of 3, for free. This reuses today's free recruit after the first run (`profile.freeRecruit`), moved to fire after the first woods run instead of the first run overall.
- **Then one every 30 explored rooms** (placeholder): a single wanderer at the inn's door, **for gold**, never free. If they're not taken, they leave when the next one arrives.
- That's up to **3 + 1 + 1 heroes** by the time the kitchen opens. That may be too many: to review in play (open question 11). The full tavern offer only opens with the kitchen (§3.6), and the 30-room trickle stops then.

### 3.3 Step 3: the Workshop (building)

This replaces the gold-triggered tutorial of the workshop prompt.

- **Trigger:** Tamsin is rescued (a story flag), not `gold >= 120`. The tutorial keeps its three steps, said in Tamsin's voice, and mostly shown: the frieze glides to the west site, the build button glints, and the progress bar appears after building.
- **Cost:** **60 gold and 10 timber** (today 120 gold). By the time Tamsin is found the player has run the woods about twice, so they'll have most of it. Act I runs pay about 20 to 35 gold each.
- **Build time:** **12 explored rooms** (today 15), because Act I maps are small. About two woods or ravine runs.
- **What it unlocks:** unchanged: inn renovations, shop upgrades, new buildings. **Stone** from the ravine joins the cost of renovations and later buildings (open question 6).
- **Before Tamsin** the west site panel reads only "Rubble." with no build row.

### 3.4 Step 4: the Ravine (repeatable)

**The trigger: cries for help.**
- When the workshop is **started**, or the food goal reaches about **75%** (30 of 40), whichever comes first, the next woods run plays **cries for help after 2 or 3 rooms**: a short line under the map ("Someone is shouting, down toward the ravine.") and a new exit marker on the map's edge.
- The player can follow it at once (the run ends, banking what's found, and the ravine opens) or finish the woods first. Either way, the Ravine is on the Set Out panel from then on.

**The place.**
- **Map:** 6 to 8 rooms going down a ravine. **New:** a **side room behind a locked door** (Odda hands over one lockpick when the ravine opens) and **trap rooms** (loose ledges, rockfalls), which bring the **Traps threat**.
- **Enemies:** `spiderBurrow` (weblings, burrow spiders, brood guard) and wreckers from `smugglersCove` (cutpurse, smuggler), at tier 1.
- **Resource:** **stone**, from loot rooms (2 to 3), a rockfall room (3) and won fights against the wreckers (0 to 1). Used by renovations and later buildings (§7).
- It stays a **repeatable zone** next to the woods: woods for provisions and timber, ravine for stone.

**Marrow, on the first ravine run.**
- Marrow is in **a random room** of the first run, never the way in. The map doesn't mark him: his **cries get louder** as the party gets closer (the room line reads "faint", "closer", "very close" in rooms next to him), so the player searches the ravine like a hot-and-cold game.
- When found, there's no fight: he's pinned under his cart. Freeing him **costs a torch** (light to work by, and to scare off the spiders), a small, clear trade.
- **After:** Marrow's portrait card: he'll open a stall by the inn if the guild keeps the road safe.
- **Unlocks:** **the shop**, at tier 0 (3 potions, 1 lockpick, 1 random common piece), as in the shop rework. Its restock clock starts now. Marrow's cart is the frieze's shop sprite until the shop is upgraded.

### 3.5 Keeping the two rescues different

| | Tamsin | Marrow |
|---|---|---|
| Where | A fixed, scripted room: the woods' furthest room | A random room of the first ravine run |
| How the player knows | The room preview shows him with the wolves | Cries that grow louder room by room, never marked |
| What it asks | Win a **protect fight** | **Search**, then spend a **torch** to free him |
| What it teaches | Allies on the field, taunts and heals | Reading the map, managing light |

Odda (step 1) is the third shape: the end of a short story map, after a mini-boss.

### 3.6 Step 5: Odda's kitchen (goal met)

- At **40 provisions**, Odda's kitchen reopens. The inn's chimney smokes on the frieze, and travellers start to stop.
- **Unlocks:** **hot meals** (healing paid in provisions, §3.1b), and **recruiting** (today's tavern offer, hired for gold): sellswords drawn by a hot meal, a fresh set after every run as today. Until now the guild only had the 3 who escaped and the trickle of stragglers (§3.2). And **the reeve** comes to ask for the Night Watch (step 6).
- The woods stay open, for provisions' later uses (§7) and as a levelling ground.

### 3.7 Step 6: the Night Watch (story, 3 short maps)

- **Trigger:** the kitchen is open and the shop is open.
- **Map:** 3 nights, each 4 or 5 rooms of village lanes at night (reusing the frieze's night palette). **New:** **every room shows threats** (Darkness, Traps, Beasts), and with recruiting open the player has 4 to 6 heroes, so **choosing the squad for the threats** is the lesson.
- **Enemies:** thieves from `millRuins` (squatter, mill brute) the first two nights, goblins from `goblinWarren` on the third, led by a goblin scout (mini-boss).
- **Rewards:** the best gold of Act I (about 35 per night) and stolen goods returned as random consumables.
- **End:** the scout is caught. He comes from the **Gnawing Caves** east of the village, where a chief gathers the goblins. Act II opens.

---

## 4. Acts II and III

### Act II: the caves and the cemetery

- **The Gnawing Caves** open at the end of the Night Watch (today they're open from the start). They're the first full dungeon: **keys, the boss door and 12 torches are the new mechanics**.
- **The Old Cemetery** keeps its unlock (beat the caves' boss), with a word from the reeve: the dead keep climbing out on the hill.
- Heroes arrive at about level 3 or 4 (today 1), so the first caves clear is easier. Keep that, or tune the caves up (open question 7).

### Act III: the mine and the hard dungeons

- **The Collapsed Mine** keeps its unlock (caves' boss and the workshop). Tamsin shores up the entrance.
- Act III is where dungeon rotation and regional resources start (`doc/TODO.md`), and where the trail can lead back toward the lord.

---

## 5. Failure in Act I

- **Story maps can't soft-lock.** On the Goblin Trail and the Night Watch, a wipe sends the squad home with **no injury**, and the map can be retried at once.
- **Repeatable zones follow the normal rules** (injury for a run, the dishwashing heals). Before recruiting opens there are only 3 heroes, so the dishwashing is the floor, as it is today.
- **Rescues can't be missed.** If the party wipes in Tamsin's fight or before finding Marrow, the encounter comes back on the next run of that zone.
- **What a wipe banks:** resources found before it are lost, like the rest of the loot. Rooms explored still count for building, as today.

---

## 6. How it's shown

- **Show, don't tell.** New mechanics appear in play: a fork with two previews, a loot room, a locked side door with a lockpick in hand, a threat on every room of the watch. Text is a single line under the map at most, and only the first time.
- **Portrait cards** for the NPCs: a bronze-framed card with the NPC's portrait (reused from Pocket Quartermaster), their name, and 1 to 3 short lines, with one "Go on" button. Used only for the story beats (meeting someone, a quest starting or ending), never to explain a mechanic. Replayable from the menu.
- **One goal on show:** "Odda's larder · 18 / 40 provisions", with a bronze meter, on the tavern panel and the Set Out card.
- **The Set Out panel** lists only places that are open in Act I (no padlocked cards yet), so it stays short: the trail, then the woods, then the ravine, then the watch.
- **The frieze tells the story:** the inn dark until the trail is done, lit after, smoking from the chimney once the kitchen is open. The west site shows Tamsin's work, and Marrow's cart appears beside the inn after the ravine.

---

## 7. Resources, and the rotation TODO

- Act I introduces **three common resources**: **provisions** (woods), **timber** (woods) and **stone** (ravine). Together with ore (mine) and a rare one or two from Act II and III (bone, arcane dust), that's the 5 or 6 resources the rotation idea calls for (`doc/TODO.md`).
- **Provisions** keep a use after the kitchen: **hot meals**, healing paid in provisions instead of gold (§3.1b). Meals cooked before a run, for a buff, are in `doc/TODO.md` for later.
- **Timber and stone** pay for the workshop, renovations and later buildings.
- **The woods and the ravine sit outside the rotation.** They are always open, so common resources always have a source. That answers the TODO's "getting stuck" risk: rotation only moves the rare resources between Act II and III dungeons.
- **Levelling ground:** today `xpRules` cuts XP from dungeons below the highest unlocked tier. Act I zones should be **tier 0** with a catch-up rule instead: full XP for heroes below the guild's average level, reduced for the rest, so new recruits catch up and veterans can't farm.

---

## 8. What this changes in the game (rough, for the later implementation prompt)

- **Profile:** a `story` record (current step, quest progress, flags like `oddaRescued`, `tamsinRescued`, `ravineHeard`, `marrowRescued`, `kitchenOpen`, `actTwo`), and `materials` grows from `{ ore }` to `{ ore, provisions, timber, stone }`. Saves are reset, not migrated (before the first public build).
- **Locations:** `LocationDef` gains a `kind` (`story` | `repeatable` | `dungeon`), an optional quest meter, and a story-flag `unlock` beside `clearedLocation` and `building`. The caves' unlock becomes `{ flag: 'actTwo' }`.
- **Scripted encounters:** a run can carry one scripted room (Tamsin's protect fight, the ravine cries, Marrow's random room), picked when the map is generated from the story state.
- **Fights:** a non-fighting **ally to protect** on the hero side (Tamsin), targeted by some enemies, knocked out at 0 HP.
- **Templates:** about 7 small templates (trail, 2 or 3 woods, 2 ravine, watch), no keys or boss door, in today's template format.
- **Pools:** `forestEdge` (tier 1 copies of the woods beasts). The rest reuse `goblinWarren`, `spiderBurrow`, `smugglersCove`, `millRuins` at tier 1 or reduced strength.
- **Village:** recruiting, the shop and the west site's build row each get a story gate. The workshop's tutorial trigger becomes Tamsin's flag, its cost gains timber, and its build time drops to 12 rooms.
- **Hero pick:** the new-game screen is reframed as the escape (title, one line, and the closing card).
- **New UI:** portrait cards, the quest meter, the map's cries line and edge marker.
- **Art:** vignettes and emblems for the trail, woods, ravine and watch, floor tiles (forest floor, ravine rock, village lane at night), the inn's dark, lit and smoking states, Marrow's cart, provisions, timber and stone icons, and the NPC portraits picked from Pocket Quartermaster.

---

## 9. Open questions for Clovis

1. **The goblins and the lord.** Are the goblins tied to the betrayal (the lord sold the pass to a warband whose scouts they are), or just a local problem?
2. **The ones who stayed behind.** Lost for good, or can some turn up later (a prisoner in a dungeon, a recruit at the tavern)? Finding one alive later would be a strong moment.
3. **The prologue fight.** Keep today's first-fight tutorial in the tavern cellar (proposed), or move it to the trail's first room?
4. ~~Provisions after the kitchen.~~ Settled: hot meals heal (§3.1b).
5. **Tamsin knocked out.** If he drops in the protect fight, a smaller reward (proposed), or a retry?
6. **Stone in renovations.** Should the inn's renovations (80 and 250 gold today) also cost stone and timber?
7. **Cave difficulty.** Keep the caves as they are (an easier first clear), or tune them up for level 3 or 4 heroes?
8. **The Night Watch.** Keep it as 3 story maps (proposed), or make it a recurring raid every so many rooms?
9. **Names.** Odda, Tamsin, Marrow and the lord: keep, change, or leave as placeholders until the story pass in the TODO?
10. **Odda's discount.** A flat discount (say 50%), or one that grows with each inn renovation?
11. **Roster size in Act I.** Up to 5 heroes when the kitchen opens may be too many. Review in play: a longer trickle timer, or no wanderer before the kitchen at all. Also: should the trickle stop when the kitchen opens (proposed)?
