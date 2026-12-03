# Difficulty pass: Act I ramp and class damage

Measured with `npm run pace:act-one -- --seeds=12`: whole runs on generated maps, every trio of the eight base classes (56), each class's three common specials in turn, common tier 1 gear and a healing potion each, HP and potions carried between rooms, every fight room cleared nearest first and the X room last, specials fired as an engaged player would (`--auto` leaves them unused). Levels: cellar, trail and woods 1; ravine 2; caves and cemetery 3; mine 4.

## Targets (agreed with Clovis)

- The ransacked cellar and the Goblin Trail (Odda's rescue) are won every time.
- Difficulty ramps up after Odda. The woods are being redesigned separately (endless stretches, no boss), so their numbers here are the old map's.
- Damage classes (barbarian, ranger, thief, fire mage, scholar) within ±20% of their average damage. Tank and heal roles (warrior, cleric, druid) are left out.

## Changes

| What | Before | After |
|---|---|---|
| Goblin Trail `enemyScale` | 0.6 | 0.55 |
| Goblin Trail camp (`endRoom.scale`) | 1 (× 0.6) | 0.6 (× 0.55) |
| `ravineDepths` strength factor | 5.0 | 7.5 |
| Ravine brood mother (`endRoom.scale`) | 1.0 | 0.7 (net ×1.05) |
| Wing ends (`mapRules.scales.miniBoss`) | 0.75 | 0.65 |
| Barbarian rage | ×1.4 | ×1.25 |
| Ranger base Power | 5 | 7 |
| Thief base Power | 5 | 6 |

## Before / after (engaged player)

| Location | Run clear | Normal rooms: win / HP cost | X room win |
|---|---|---|---|
| Cellar | 100% → 100% | n/a | 100% → 100% |
| Goblin Trail | 84% → 100% | 100% / 14% → 100% / 10% | 84% → 100% |
| Hunting Woods (old map) | 61% → 63% | 96% / 14% → 97% / 14% | 67% → 69% |
| Ravine | 87% → 68% | 100% / 7% → 96% / 16% | 87% → 73% |
| Caves | 10% → 14% | 89% / 15% → 88% / 15% | wing ends 65% → 75% |
| Cemetery | 49% → 58% | 98% / 6% → 98% / 6% | wing ends 86% → 91% |
| Mine | 1% → 1% | 91% / 14% → 91% / 14% | wing ends 51% → 58%; boss times out ~70% |

With specials unused, the cellar and the trail still clear 100%.

## Class damage (damage per fight second against the damage classes' average, all locations)

| Class | Before | After |
|---|---|---|
| Barbarian | +16% | +6% |
| Ranger | −27% | −17% |
| Thief | −18% | −13% |
| Fire mage | +15% | +11% |
| Scholar | +15% | +13% |
| Warrior (tank) | −33% | −35% |
| Cleric (heal) | −27% | −29% |
| Druid (heal) | +3% | −1% |

## Open

- The mine's boss runs out the 100 s clock most of the time even with its strength cut to 4.5 (tried, not kept): it needs a look at its mechanics, not just its HP.
- Clearing every room of the caves at level 3 is hard (14%) mostly from attrition; a player who leaves and comes back does much better. Left as the post-Act I ramp.
