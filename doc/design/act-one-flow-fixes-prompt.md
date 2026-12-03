# Act I flow fixes: implementation prompt

You are changing the flow of **Act I** in **Pocket Mercenaries** (Expo ~58, React Native, TypeScript, Zustand, Reanimated 4, Jest). Read `CLAUDE.md` and `AGENTS.md` first.

Background (read these):
- `doc/design/act-one-overview.md`: the flow as built.
- `doc/design/act-one-review.md`: the review this prompt answers.
- `doc/design/endless-woods.md`.
- The act-one part 1, 2 and 3 prompts.

Clovis approved the changes below. Anything the review raised that isn't here was declined or deferred: don't build it.

What changes, in short:

1. **The caves wait for Act II.** The caves, the cemetery and the mine are hidden.
2. **The first woods run teaches less.** It is one stretch only. Going deeper, the campfire and the family tips start on the second run. The trail teaches the first threat.
3. **Meat and provisions are two things.** Meat is the raw resource from the woods. Provisions are what Odda's kitchen cooks from it.
4. **Tamsin gets his own hook and his own rescue**, different from the cries and from Odda's fight.
5. **Fewer recruiting rules.** No wanderers.
6. **The campfire is free before the kitchen.**
7. **The workshop pays off at once**, and its completion leads to the ravine.
8. **Marrow promises the shop's upgrade.** Old one-eye is met once for sure.
9. **One objective line in the hall.**

## 0. Before you start

- **Branch:** `act-one-flow` from `endless-woods`, which contains `difficulty-pass` and isn't on `main` yet. If `endless-woods` has been merged into `main` by the time you start, branch from `main`. Don't merge, don't push. Ask before anything destructive in git. One commit at a time.
- Don't start long-running processes. No new dependencies. Never modify `../pocket-quartermaster`.
- **Saves:** bump `SAVE_VERSION` by one. This time **migrate** rather than reset, because the steps are small:
  - `materials.provisions` becomes `materials.meat`, and `provisions` starts at 0;
  - drop `recruits.wandererAt` and `recruits.wanderer`;
  - new flags default to false (§4, §7, §8);
  - a pending wanderer is simply dropped.

  Test the step. If migrating gets awkward, reset as the earlier parts did, and say so.
- Every number is a placeholder in `src/content/`, commented `PLACEHOLDER, tune`. Story text goes in `src/content/story.ts`.
- **Show, don't tell.** Portrait cards only for story beats: 1 to 3 lines each, no more than 3 in a row.
- **New lines** for the captain, Tamsin, Marrow and Odda: add them to `doc/act-one/voice-lines/README.md`'s table as "to record". Ship them text-only (a `voiceName` with no `voice`).
- **Changed lines:** where a voiced card's text changes, drop its `voice` clip, keep the `voiceName`, and list the card as "to re-record".

## 1. Hide the caves until Act II

- Add `story.flags.actTwo` (false; nothing sets it yet).
- The caves' unlock becomes `{ flag: 'actTwo' }`. The cemetery and the mine also need `actTwo`, on top of their current conditions.
- Locked locations must not appear at all on the Dungeons list before `actTwo`: no padlocked cards. Only the cellar, the trail, the woods and the ravine show.
- **Retire the bridge.** Remove `storyBridge` / `bridgeOpen` and their remaining uses: the caves' gate and the mine's workshop condition. Update the comments in `src/content/story.ts` to match.
- **The dev menu** (if there's a debug or dev screen; check `src/app/menu.tsx` and `dev-fx`) gets "Open Act II", which sets `actTwo`, so the caves can still be played and tested. If there's no dev surface, add none and say so.
- **Tests:** the Dungeons list at each beat (no caves anywhere in Act I); `actTwo` opens the caves; the cemetery and the mine keep their own conditions.

## 2. The trail teaches the first threat

- One of the trail's two fork rooms carries a fixed **Beasts** threat: the goblins' wolf, or "a goblin with a snarling dog". Use the template's `fixedTypes` mechanism, or an equivalent fixed-threat option, so it's always the same room. The other fork room stays threat-free, so the player sees the difference side by side.
- The trail is tuned to be always won (difficulty pass). After the change, check with `npm run pace:act-one -- --locations=goblinTrail` that it still clears 100% with specials unused. Lower the threatened room's enemies if it doesn't.
- **Tests:** that fork room always has Beasts, and the other has none.

## 3. Meat and provisions

**Meat** is raw: the woods drop it, the larder takes it, and the campfire burns it. **Provisions** are cooked by Odda once her kitchen is open, and only hot meals use them.

- `MaterialId` gains `'meat'`, and keeps `'provisions'` with the new meaning.
  - `meat`: name "Meat", the current haunch icon.
  - `provisions`: name "Provisions". Find a fitting icon in `assets/icons/` (a pot, a sack, a wrapped parcel). If none fits, draw a 16×16 one in the item icon style.
- Every woods source that gives provisions today gives **meat**: fights, loot rooms and the elite (`endless.provisions`, `elite.provisions`; rename those keys to `meat`).
- **These use meat:**
  - the larder (`larderGoal` 40, the meter reads "18 / 40 meat", the button "Give 18 meat");
  - Tamsin's and the cries' "brought home in total" marks;
  - the campfire;
  - `woodsText` (it already says meat).
- **Cooking.** Once the kitchen is open, the tavern panel gets a row: Odda's portrait, "Odda's kitchen", and **"Cook 6 meat → 6 provisions"**.
  - Ratio `kitchenRules.meatPerProvision = 1` (`PLACEHOLDER, tune`).
  - The button cooks everything banked. It's an explicit tap, as the larder is.
  - Effect: the larder's `collect-burst`, in `flame`.
- **Hot meals** keep their price and their rules, paid in provisions, as now.
- `canWashUp` and `sinkTeaseLine` count provisions, not meat, after the kitchen.
- **Text:** go through every player-facing string and doc line in `src/` that says provisions, and make it say meat or provisions by the meaning above. Odda's cards already say meat. The two kitchen cards stay as they are.
- **Tests:**
  - the woods bank meat;
  - the larder takes meat;
  - cooking is refused before the kitchen, and converts at the ratio after;
  - hot meals spend provisions and not meat;
  - the dishes rule counts provisions.

## 4. Tamsin: his own hook and his own rescue

### The hook: no cry

Remove `tamsin-cry` and its sequence. "Cries" now belong to the ravine and Marrow only. Tamsin is found by **sight**:

- On a woods run with Tamsin's room, his room's door preview shows from anywhere on the map: the wolves, plus his small portrait marked "Up a broken tree". It doesn't wait for the room to come into view, so the player sees him from the start and chooses to go there.
- Keep `tamsin-found-1` / `tamsin-found-2`. They play on the map at the start of that run, not when the room is in view. The captain sees him from the trail's edge.

### The rescue: a choice, not just a fight

Tamsin's room offers two ways:

| Way | What happens |
|---|---|
| **Fight the wolves** | As now: the fixed wolves, Tamsin out of the fight, +5 timber on a win. |
| **Lure them off · 3 meat** | Spend 3 meat from the run's loot (`storyRules.tamsinLureMeat`). There's no fight: the wolves go after the meat, and Tamsin climbs down. No timber bonus, and no fight XP. Disabled with "Needs 3 meat" when the run hasn't found enough. |

- The room's card shows both buttons, in the style of Marrow's "Free him · 1 torch" room.
- Either way, he's rescued, and his cards (`tamsin-1`, `tamsin-2`) play as now.
- This makes him the "trade" rescue: Odda is a story fight, Tamsin is fight or meat, and Marrow is search plus a torch. It also teaches early that meat is spent in the field, before the campfire unlocks.
- Keep `fight/ally.ts` and the ally tuning, which were left alone in the review.
- **Tests:**
  - his room's preview is visible from the run's start;
  - luring spends exactly 3 meat, gives no fight and rescues him;
  - lure is refused when short;
  - fighting still pays the timber;
  - no `tamsin-cry` card plays.

## 5. No wanderers

- Remove the wanderers: `storyRules.wandererRooms`, `recruits.wandererAt`, `recruits.wanderer`, the "A wanderer at the door" row and its glint.
- Before the kitchen, the only new hero is the **free recruit** after the first woods run. The kitchen opens hiring, as now.
- Remove their tests, and add one: no hire is possible before the kitchen apart from the free recruit.

## 6. The first woods run is one stretch; deeper and the campfire from run 2

- **First woods run** (no woods run banked yet; add `story.flags.woodsFirstDone`, set by `bankRun` on any banked woods run: won, left or wiped).
  - The first stretch's far room is a **way out**, not a way deeper. Its card reads "The trail goes on, but not today." (`woodsText.firstWayOut`).
  - It offers **"Head home"**, which ends the run as won and banks everything. There's no campfire and no "Go deeper".
- **From the second woods run:** the way deeper and the campfire as now.
  - The first time the way deeper shows, it plays one captain card, then the usual way-deeper card: *"The trail runs on past where we turned back last time. We could go further. Bring meat for a fire."* (`woods-deeper-1`, text-only for now.)
- **The wipe rule doesn't change:** a wipe loses the run's loot and comes home knocked out, on the first run too.
- **The family tips** (`woods-families-1/2`) move to the **second woods run**. Keep the `woods-wild-1` rule as it is. The first-run gift (the sure uncommon Wild piece) stays on the first run. It's found in play, without words, and the tips explain it on the next run.
- **Pacing check:** run `npm run pace:act-one -- --locations=huntingWoods` and report the meat banked on the first run, which is now one stretch.
- **Tests:**
  - the first run's far room is a way out with no campfire;
  - the second run's far room goes deeper;
  - the family cards play on run 2, not run 1;
  - the gift is still on run 1.

## 7. The campfire is free before the kitchen

- `campfire.provisions` becomes `campfire.meat` (3), plus `campfire.freeBeforeKitchen: true`. While `kitchenOpen` is false, lighting the fire costs nothing. The button reads "Campfire · +30% HP".
- After the kitchen it costs 3 meat, as now.
- **Tests:** the cost before and after the kitchen.

## 8. The workshop pays off at once, and leads to the ravine

### The cries come from the workshop

- `ravineCalling` is set **when the workshop is finished** (12 rooms after it's started), not when it's started and not at 30 meat. Remove `storyRules.criesAt`.
- On the first hall view after the workshop is finished, Tamsin's card (`tamsin-stone-1`, text-only):

  > *"Done, and not a splinter out of place. Next I'll want stone for the inn, and there's none on this side of the ravine. Folk say it's not safe down there."*

  Then the next woods run plays the cries as now (after 2 rooms, the edge marker, `ravineHeard` when the line shows).
- **Tests:** no cries before the workshop is finished, whatever the meat; the cries on the first woods run after it's finished.

### The workshop's first use: torch bundles

- Once the workshop stands, the west site's panel offers **"Torch bundle · 3 timber"** (`workshopRules.torchBundle = { timber: 3, torches: 2 }`).
  - It gives **+2 torches on the next woods or ravine run**.
  - One bundle can be waiting at a time (`profile.torchBundle: boolean`), and it's spent when that run starts.
  - The Set Out card shows "+2 torches" when one is waiting.
- This uses timber straight away and eases the woods' scarcest resource. Show a small pixel effect when it's made: the renovation dust, small.
- **Tests:**
  - refused without the workshop, or short of timber;
  - only one waiting at a time;
  - the next woods or ravine run starts with 8 torches;
  - the bundle is consumed by that run.

## 9. Marrow promises the upgrade; Old one-eye is met once

- **Marrow:** add a third card after `marrow-2` (`marrow-3`, text-only):

  > *"A cart's a start. Get your carpenter to knock me up some shelves, and you'll see what I can really sell."*

  It points at shop tier 1 (100g + 10 timber, needs the workshop). If the cart's panel has room, show tier 1's cost line under the stock as a "next" hint.
- **Old one-eye, once for sure:** from the **second woods run**, the first fight room at depth 6 or more (band 2) is old one-eye with his pup, until he has been beaten once (`story.flags.oneEyeBeaten`).
  - His door shows "Huge tracks, one eye", as now.
  - After he's beaten, he roams as now: band 3 and up, 12%.
  - The first time his tracks show, one captain line under the map, once: *"Those tracks. Something big hunts these woods."*
- **Tests:**
  - one-eye placed in the first band 2 fight room of run 2+ until beaten;
  - not placed on run 1;
  - back to roaming after `oneEyeBeaten`.

## 10. The objective line in the hall

- One line under the frieze, above the bottom bar, giving the current goal. It's derived from the story state, so there's no save change. Put the rules in `src/game/story.ts` (`currentObjective(profile)`) and the text in `src/content/story.ts`.
- The first matching rule wins (`PLACEHOLDER` wording):

| When | Line |
|---|---|
| Cellar not cleared | Clear the goblins from the cellar. |
| Trail not done | Follow the tracks: rescue whoever they took. |
| No woods run yet | Hunt the woods: Odda needs meat. |
| Tamsin heard, not rescued | Someone's trapped in the woods. |
| Tamsin rescued, workshop not started | Bring Tamsin 60 gold and 10 timber. |
| Workshop building | Keep exploring: the workshop is going up (5 rooms left). |
| Ravine heard, Marrow not rescued | Find who's crying out in the ravine. |
| Larder not done | Fill Odda's larder: 18 / 40 meat. |
| Kitchen open | Hire a sellsword, and ready the company. |

- It reuses the hall's existing overview hint where that sits, and the hint's style; check `src/app/index.tsx`. The cellar's "tap it above" hint and the one-time Dungeons pointer stay as they are.
- Tapping the line does what the goal needs: opens Dungeons, the tavern panel or the west site. Do this if it's cheap; skip it if not, and say so.
- **Tests:** `currentObjective` at each row, and the hall shows it.

## 11. Docs

- Update `doc/design/act-one-overview.md` to the new flow. That means:
  - steps 1 to 7;
  - remove the reeve, which is to be reworked;
  - meat and provisions;
  - remove the open questions this answers.
- Mark `doc/design/early-game-progression.md` as superseded by the overview, with one line at the top.

## 12. Don'ts

- Don't soften a wipe anywhere.
- Don't build the reeve, the Night Watch, the Act I ending or XP catch-up.
- Don't add any other way to open the caves (except the dev toggle).
- Don't change specials, enemy stats or other tuning beyond the checks named here.
- Don't put numbers or story text inline. Don't mix emoji and words in one Text.

## 13. Done means

1. Run `npm test`, `npm run typecheck` and `npm run lint`.
2. Run `pace:act-one` for the trail and the woods.
3. Check on a device or simulator, and list anything you couldn't check:
   - a new game shows no caves anywhere;
   - the trail's fork shows one Beasts room;
   - woods run 1 ends at "The trail goes on, but not today";
   - run 2 offers a free campfire and plays the family tips;
   - Tamsin is visible from the run's start, and lure versus fight both work;
   - no wanderer appears;
   - the larder takes meat;
   - the kitchen cooks provisions, and hot meals spend them;
   - the workshop's finish plays Tamsin's stone card, and the cries follow;
   - a torch bundle gives 8 torches;
   - Marrow's 3rd card plays;
   - old one-eye is met on run 2 or 3;
   - the objective line updates at each step.
4. Report what you built, the files touched, the test count, the pace numbers, the provisions icon you used, the new lines added to the voice table, and anything you changed from this prompt and why.
