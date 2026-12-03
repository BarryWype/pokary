# The endless Hunting Woods

Agreed with Clovis in the difficulty pass thread. The woods are where the squad goes for meat, so they have no boss: they go on, and the further in, the bigger the packs. That gives two things: no "easy clear" when the boss is close, and no "clear it twice for enough meat". It also teaches greed: a wipe loses the whole run's loot and sends the squad home knocked out, to pay Odda for healing.

## Shape

- A run is a chain of **stretches**, each a small woods map (5 to 8 rooms, `content/templates/woods.ts`). The far room (X on the template) is **the way deeper** (room type `deeper`), not a boss.
- At the way deeper the party can light a **campfire** (3 meat from the run's loot, every standing hero gets 30% of max HP back, once per way deeper), then **go deeper**: the next stretch's map, the same squad, HP, torches, dark and loot.
- **Leaving** works as before, from any cleared room, keeping everything. A **wipe** loses the run's loot (meat included) and the squad comes home knocked out.
- The 6 torches are for the whole run, so the dark rises the deeper the squad goes.
- Story beats are unchanged: Tamsin's room is the furthest room of the first stretch, the cries sound after 2 rooms, the first woods run banked offers the free recruit.

## Difficulty from depth

No flat multiplier. A room's **depth** is its distance from the run's way in, counted through every stretch. Every 3 rooms (`endless.bandRooms`) is a new **band**, and each band has its own fights (`endless.bands` in `content/locations.ts`):

| Band | Rooms deep | Fights |
|---|---|---|
| 0 | 0–2 | pups, rats, the odd grey wolf or boar |
| 1 | 3–5 | bigger litters, a grown wolf or boar leading |
| 2 | 6–8 | grown wolves and boars lead |
| 3 | 9–11 | pairs of grown wolves, boars with piglets |
| 4 | 12–14 | packs, the first berserk boar |
| 5 | 15–17 | the deep woods: three wolves, berserk boars |
| 6+ | 18+ | band 5 with one more grown wolf per band |

From band 3, a fight room is **old one-eye** (with a pup) 12% of the time: the roaming elite. His room shows "Huge tracks, one eye" at the door, so the player chooses the fight. He pays 4 to 5 meat and a sure uncommon piece.

From full HP every band's fight is winnable (`npm run pace:woods`). What ends runs is attrition: HP doesn't come back between rooms except at the campfire.

## Loot

- Gear is **common or uncommon only**. Fights roll 70/30; loot rooms 75/25 at first, 50/50 from band 3.
- 60% of the gear is of a type carrying **Wild or Watch** (spear, leather, bow; sallet, tome, runestone), the woods' two threats' families.
- **The first woods run** (before the first woods run is banked): the fight or loot room nearest the way in holds a sure **uncommon Wild piece**, so a druid or a ranger plus that piece reaches Wild's first level.
- **Meat**: 1 a fight and 2–3 a loot room at first, rising to 2 and 3 from band 3. About 6 a stretch at first, 12 to 13 for two stretches.

## Family tags

- The Set Out card's threat lines show the current squad's tags of each answering family against its first level ("squad 1/2").
- The captain's cards on the first woods run: Wild answers the beasts, Watch answers the dark. Then, the first woods run with two Wild tags in the squad: Wild's first level, and the second to aim for.

## Measured (`npm run pace:act-one -- --locations=huntingWoods`)

Every trio of the eight base classes, each class's specials in turn, every room of each stretch cleared before going deeper, the campfire lit below 70% average HP, pushing on until the squad falls:

| Share reaching the end of | Stretch 1 | 2 | 3 | 4 |
|---|---|---|---|---|
| Level 1 squad | 97% | 64% | 18% | 3% |
| Level 2 squad | 99% | 82% | 36% | 11% |
| Meat carried | 6.3 | 12.5 | 19.5 | 26 |

Target was about 85 / 60 / 35 / 15; the level 2 curve is close, a fresh level 1 squad should bank after one or two stretches.

## Future

- A depth record on the Set Out card (agreed for later, too early in the game now).
- Hunt trophies: Wild's fangs and horns turned into gear upgrades at the workshop.
