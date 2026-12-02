# Act I, part 2: review fixes — implementation prompt

Small follow-up on branch `act-one-2` (part 2, `doc/design/act-one-part-2-prompt.md`). Keep the scope to the five items below. Numbers stay in `src/content/`, commented `PLACEHOLDER, tune`. No save bump is needed (no saved shape changes). Don't merge; ask before anything destructive in git.

## 1. Old one-eye is softer than a normal fight

`huntingWoods.endRoom.scale` is `0.4` (not in the prompt). At forestEdge's factor 4.5 that makes him 72 HP / 11 damage, while a single grey wolf hits for 18 and a two-wolf room has 126 HP / 36 damage a round. The X room should be the map's hardest fight.

- Raise `endRoom.scale` to **0.85** (about 153 HP / 23 damage; with the pup about 189 HP / 37 damage).
- Run `npm run pace:woods -- 4.5` and check: the den (alone and with the pup) costs more HP than any regular room, and a level 1 trio still wins it at least 85% of the time. If not, tune the scale between 0.7 and 1.0 and say what you picked.
- Add a test: old one-eye's room (at the woods' scale) has more total enemy HP than the strongest regular `forestEdge` encounter.

## 2. Tamsin drops in one or two hits

`storyRules.tamsinHp = 20` means two grey-wolf hits knock him out, so the "standing" bonus is almost never earned.

- Set `storyRules.tamsinHp` to **65** (about 3 to 4 grey-wolf hits).
- Extend `scripts/pace/woods.ts` with a `tamsin` room (the fixed wolves plus `allyMember('tamsin', 'Tamsin', storyRules.tamsinHp)`) and print how often he's still standing at the end. Target: **roughly 30 to 50%** on Auto with no taunt or heal, higher with a warrior's taunt or a cleric. Tune `tamsinHp` (or `tamsinTargetWeight`) to hit it and say what you picked.

## 3. The dishes lock out a broke guild before the kitchen

`canWashUp` (`src/game/taverns/dishes.ts`) counts provisions even before `story.flags.kitchenOpen`. Before the kitchen there are no hot meals, so a guild with no gold but provisions saved for the larder can neither heal nor wash up, and gets the "eat, Captain" line.

- Only count provisions as a way to pay when `kitchenOpen`. Same for `sinkTeaseLine`: the larder line only when the kitchen is open.
- Also guard `healHeroProvisions` and `healAllProvisions`: refuse before the kitchen (the UI hides them, but the rules shouldn't rely on it).
- Tests: before the kitchen, no gold + enough provisions → `canWashUp` true; after the kitchen, the same profile → false.

## 4. The hiring row opens empty

When the larder fills, the wanderer leaves and `tavern.offer` stays `[]` until the next banked run, so right after Odda's "Go and have a look" the row says "No one's looking for work yet".

- In `deliverLarder`, when the larder completes, also roll the regular offer: `tavern: { offer: tavernOffer(profile.seed, profile.runsPlayed), hired: [...] }` (export/reuse what `bankRun` uses; keep it seeded).
- Test: delivering the last provisions leaves a non-empty `tavern.offer`.

## 5. Wanderers rarely arrive before the kitchen

A woods run is 6 to 8 rooms and the larder takes about 4 runs, so the kitchen opens around 25 to 30 rooms — usually just before the first wanderer at 30.

- Set `storyRules.wandererRooms` to **18**, so a typical player meets one wanderer (sometimes two) before the kitchen. Update the tests that assume 30 (the wanderer at 30, replaced at 60) to read the rule instead of a literal.

## Done means

Run only the affected test files (`dishes`, `heal`, `larder`, `profile`, `templates`/`woods`, `ally`), then `npm run typecheck`. Report the pace output for the den and for Tamsin, the numbers you settled on, and the test count. Don't commit; leave the changes for review.
