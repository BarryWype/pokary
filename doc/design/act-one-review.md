# Act I review: pacing, duplicates, complexity, fun

Status: review notes, 2026-12-03. Read together with `act-one-overview.md`. Numbers come from the code on `endless-woods` and from `endless-woods.md`. Run time is estimated, not measured.

## Verdict in short

The opening (escape, cellar, trail) is tight and the four aims hold up. Two problems sit in the middle of Act I:

- **The first woods run teaches far too much at once.**
- **The middle is a long stretch of woods runs with several goals overlapping.** Three beats in a row also use the same "someone is shouting" hook.

The end (the reeve, the watch, the caves gate) isn't built, and the caves already open early, so today Act I has no real finish line.

## Rough pacing today

| Phase | Runs | Feel |
|---|---|---|
| Escape, cellar, trail | 2 short runs, about 6 to 8 min | Good: quick, story-led, can't fail |
| Woods to Tamsin (18 meat brought home) | about 2 to 3 woods runs | OK, but the first run is overloaded (below) |
| Workshop (60g + 10 timber, then 12 rooms) | overlaps the above | Tamsin's payoff is empty for a while (below) |
| Cries, Ravine, Marrow | 1 to 2 ravine runs | Good change of scene, though heavy in mechanics |
| Larder to 40, kitchen | about 2 to 4 more woods runs | The grind: same zone, and ravine runs bring no meat |
| Reeve, Night Watch, caves | not built | No ending yet |

Meat: a level 1 squad banks about 6 meat for one stretch and 12 to 13 for two, before campfires (3 each). So 40 meat is about **5 to 7 woods runs**, plus 1 or 2 ravine runs and the 2 story runs. That's roughly **10 to 12 runs before recruiting opens**, at the top of the 40 to 60 minute target, before the Night Watch is even counted.

## 1. Too much at once: the first woods run

On one run the player meets:

- torches lasting a whole run, and the dark;
- stretches, the way deeper and the campfire;
- leaving versus a wipe that loses everything;
- meat and timber, and felled-tree rooms;
- the beasts and darkness threats;
- family tags (2 captain cards, then a 3rd later);
- a gift piece of gear.

Then, back home:

- wounds and paid healing, used for the first time;
- the larder meter and the Give button;
- the free recruit.

The trail taught only the map and a fork. The difference is a cliff.

**Suggestions:**
- **Make the first woods run one stretch only.** Its far room is a plain way out ("the trail goes on, another day"). Going deeper and the campfire unlock from the second run. That also gives run 2 its own news.
- **Move the family tags tips to run 2**, or to the Set Out card the first time a squad faces beasts. Run 1 keeps torches, meat and leaving.
- **Give the trail one threat** to teach threats in a safe place. For example, one fork room with Darkness or Beasts. The trail is always won, so that costs nothing.
- **Soften the first woods wipe**, for example by keeping half the meat once. Losing everything and paying to heal on the first real run, at level 1 with 3 heroes, is the harshest moment of the act.

## 2. Duplicates

- **"Someone is shouting" three times in a row:** Tamsin's cry, the ravine cries, then Marrow's hot-and-cold cries. Tamsin and the ravine can even land on the same run (heard at 18 meat but skipped, then the cries at 30). **Suggestion:** give Tamsin a different hook, such as the wolves' preview with a figure up the tree (the original design), or a sound like an axe left in a stump. Keep "cries" for Marrow alone.
- **Tamsin's rescue is now Odda's rescue again.** Both are: win a fight at a far room, someone saved. Without the protect fight, the "two rescues, two shapes" idea is half gone. **Suggestion:** let Tamsin's room ask something other than a fight. He could come down only once the wolves are gone *and* the squad brings a torch or meat to lure them off. Or bring the escort back as a short "walk him home" leg back to the way in. The ally engine still exists.
- **Three ways to get recruits before the kitchen** (the free one, wanderers every 18 rooms, then the full offer), plus a roster of 6. **Suggestion:** drop the wanderers. The free recruit takes the squad to 4, and the kitchen is the moment hiring opens. One fewer rule, and the kitchen means more.
- **Three ways to turn meat into HP or progress:** the campfire, the larder and hot meals. That's fine after the kitchen, but before it the campfire quietly eats the larder. **Suggestion:** make the campfire free once a stretch, or cost 1 meat, until the kitchen opens.
- **A 4th NPC who's just a messenger.** The reeve's only job is to start the Night Watch. **Suggestion:** give that beat to Marrow ("the road's not safe at night, and my cart's on it"), or to Odda. That's one fewer portrait, voice and introduction.

## 3. Payoffs that feel empty

- **The workshop has nothing to build until Marrow.** Its only uses are inn renovations (stone, which only exists after the ravine) and shop upgrades (needs the shop). Renovation 1 raises the roster cap from 6 to 8, which Act I never needs. **Suggestion:** give the workshop an immediate Act I use, such as a rack, torches (timber → torches), or a gear repair or upgrade. Or open the ravine as soon as the workshop finishes, so Tamsin points to the next goal ("I need stone").
- **Marrow's cart is small** (3 potions, a lockpick, 1 common piece). That's fine as a first stage, but the beat should promise the upgrade aloud ("bring timber and I'll build shelves"). That ties Tamsin, Marrow and timber together.
- **Old one-eye is a rare sighting.** He appears from 9 rooms deep at 12%, and a level 1 squad reaches stretch 3 18% of the time. The woods lost their landmark fight. **Suggestion:** show his tracks guaranteed once, deep in the 2nd or 3rd woods run, as a one-off "the big one" fight, then let him roam as now.

## 4. Things that need addressing

1. **The caves are open from Odda's rescue** (the bridge). The player can skip the act at level 1. Gate them now: after Marrow and the kitchen, or behind a "the road east" card until the watch exists.
2. **No ending.** Act I has no closing beat until the watch is built. Even a stub (the reeve or Marrow card plus the caves opening) would give the act a shape.
3. **One objective line in the hall.** From Tamsin on, the player juggles the larder, timber, workshop gold, the cries, the ravine and Marrow, and the order varies by player. A single "Next: …" line under the frieze, driven by `storyBeat`, would keep it readable.
4. **Pick "meat" or "provisions"** (see the overview).
5. **XP:** recruits arrive at level 1 while veterans are at 3, and there's no catch-up. The kitchen's hires will lag behind, just when the Night Watch wants a squad picked for its threats.

## 5. Possible reordered flow

1. Escape, cellar, trail (as now; the trail teaches one threat).
2. Woods run 1: one stretch, meat and torches. The free recruit follows.
3. Woods run 2: deeper and the campfire, the family tips, Tamsin's room (heard at a lower mark, about 8 meat, or simply run 2).
4. The workshop is started, then Tamsin needs stone, which leads to the cries, the Ravine and Marrow. Shop upgrade 1 needs timber, which ties them together.
5. Woods runs for the larder, with old one-eye met once. The kitchen opens recruiting and hot meals (no wanderers).
6. Marrow (or the reeve) asks for the Night Watch, then the caves.

This keeps every built piece but changes three triggers: Tamsin's mark, the cries tied to the workshop, and the caves gate. It also spreads the woods' lessons over 2 runs, and it should land near 10 runs.

## Priority

1. Gate the caves and add a stub ending (cheap, and it fixes the act's shape).
2. Split the first woods run's lessons (deeper and the campfire from run 2).
3. Give Tamsin his own hook and the workshop an immediate use.
4. Drop the wanderers, and the meat cost of the campfire before the kitchen.
5. Measure the whole act with `pace:act-one` (runs to 40 meat and the levels reached) before tuning the larder goal.
