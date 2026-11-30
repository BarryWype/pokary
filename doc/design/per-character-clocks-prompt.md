# Implementation brief: per-character clocks and the Speed system

You are implementing a large change to the combat of **Pocket Mercenaries**: an
Expo / React Native game in this repository. Room fights move from shared
rounds to a **clock per character**: every hero and enemy fills its own action
gauge at a rate set by Speed, and acts when it is full.

The full design is `doc/design/per-character-clocks.md`. Read it first, all of
it. This brief tells you how to build it, in which order, and when each stage
is done. Where the two disagree, the design doc's **Decided** points win.

---

## 0. Before you start

1. Read `AGENTS.md` and follow it. The parts that matter most here:
   - Game rules are pure TypeScript under `src/game/`: no React, no Expo. Every
     rule module has unit tests next to it.
   - Content and tuning numbers live in `src/content/`. A new number goes in
     config there, never inline in a rule.
   - Fights are deterministic: the same seed and the same input log give the
     same fight. Combat draws from `createRng(seed)`; specials and consumables
     from `createRng(seed + '|specials')`. A player action must never draw from
     the combat stream.
   - Saves must survive updates. Bump the persisted version and add a pure
     migration step in `src/game/`, with a test (see `src/game/migrations.ts`).
   - Never put an emoji and words in one `Text` (use `IconLabel`).
     `src/components/noMixedEmojiText.test.ts` enforces it.
   - Never edit `../pocket-quartermaster`.
   - Expo SDK 58: check the versioned docs before touching any Expo or React
     Native API. Animations use `react-native-reanimated` (4.x), already
     installed.
2. Owner's working rules:
   - Don't push.
   - Don't start long-running processes (dev servers, watchers).
   - Ask before destructive git commands.
   - Don't hand-edit lockfiles.
   - Keep changes as small as the task allows and follow the existing style.
   - Keep comments to a minimum: explain how the code works, never what changed.
3. Check the git state. At the time of writing, `main` has uncommitted fight
   screen work: the new fight screen, `src/game/fight/formation.ts`, failed-special
   events, and uses left. Ask the owner to commit it, or commit it yourself with
   their OK. Then create a branch `clocks` for this work. Commit at the end of
   every stage.
4. Checks:
   - While working: `npm run test:changed`.
   - Before each commit: `npm test`, `npm run typecheck`, `npx expo lint`.
   - All must pass. The project uses `npx` (no `bun.lock`).

## 1. Owner decisions (fixed: don't reopen them)

1. **New passives (Swift and others) are recruit traits:** new entries in
   `src/content/traits.ts`, rolled like today's traits. There is no level-up pick
   system.
2. **Underwater slows the party:** a slow of ×0.8 on the fill rate, on top of
   its current effects.
3. **No automatic pause on boss wind-ups.** The player pauses by hand.
4. **Whole-run simulation stays on rounds for now.** `simulateRun` and
   `runPrepared` keep the current round loop untouched, so
   `src/game/expeditions/__fixtures__/pq-runs.json` and every
   `src/game/expeditions/*.test.ts` keep passing unchanged. Only room fights
   (`src/game/fight/fight.ts`, which drives `createWorld().run.next`) move to
   clocks.
   - If a shared helper must change, it must not change round-mode results. The
     expedition tests are your guard: they must stay green with no edits.

## 2. Where things are

| What | Where |
|---|---|
| Combat engine, round loop | `src/game/expeditions/simulate.ts`: `createWorld` (~line 527); the round loop `for (let round = 1; …)` (~1851); player orders `applyActions` (~1785); `fireSpecial` (~1114); per-hero attack, enemies' attack, `hitEnemy`; the `live` object the screen reads (~1823) |
| Family effects | `src/game/expeditions/familyEffects.ts` (`turnOrder` hooks for Watch and Volley) |
| Room fight API | `src/game/fight/fight.ts`: `createFight`, `step`, `replay`, `view` (`FightView`), `specialTarget`, `focusTarget`, `outcome` |
| Lanes and row swaps | `src/game/fight/formation.ts` |
| Fight rules and tuning | `src/content/fight.ts` (`fightRules`, `formationRules`); `src/content/dungeons.ts` (`expeditionRules`: `speed.secondAttackPerPoint`, `evasionCap`…) |
| Speed sources | `src/content/heroes.ts` (class `baseStats.speed`, `primary`, `growthRules`); `src/game/team/stats.ts`; `src/content/equipment.ts` (`gearProfiles` extras, `gearBudgetRules.cost.speed`); `src/content/affixes.ts` (`swift`, `farSight`/`firstRoundSpeed`); `src/content/items.ts` (Quicksilver); `src/content/families.ts` (`watch.firstRoundSpeed`); `src/content/enemies.ts` (`enemySpeedRules`) |
| Specials | `src/content/specials.ts`; effect kinds in `src/game/types.ts` (`skipTurn`, `damageOverTime`, `taunt`, `shieldWeakest`, `dodge`, `healOverTime`, `partyDamage`, `ally`…) |
| Threats | `src/content/threats.ts`; penalties in `src/game/threats/` |
| Hero stats | `src/game/team/team.ts` (`heroStats`, `partyMember`) |
| Fight screen | `src/app/run/fight.tsx`; screen tests in `src/__tests__/screens.test.tsx` |
| Hero sheet and equipment drawer | `src/app/hero.tsx` |
| Saves | `src/store/gameStore.ts` (persist version), `src/game/migrations.ts` (`SAVE_VERSION`, `migrateSave`), `src/game/dungeon/types.ts` (`run.pending`) |
| Pacing script | `scripts/pace/pace.ts`, run with `npm run pace` |

## 3. The core rules (summary of the design; the doc has the tables)

- **Ticks:** 100 ms (`fightRules.tickMs`).
- **Action time:** from effective Speed `S`:
  `time(S) = 2.5 + 1.5 × 2^(−(S − 6) / 5)` seconds. Heroes and enemies share the
  curve. Haste and slow multiply the fill rate, each multiplier clamped to
  0.5–1.6. The final action time is clamped to **2.5–6.0 s for heroes** and
  **2.0–7.0 s for enemies**. Every constant goes in `content/fight.ts`.
- **Gauges:** a gauge holds 0–1 and gains `tickMs / actionTime` per tick. The
  actor acts when it reaches 1; the overflow is kept.
- **Ties:** several actors full on one tick act in this order:
  1. Highest overflow.
  2. Heroes before enemies.
  3. Then index.

  Never random.
- **Orders:** player orders apply at the start of the next tick. Input log
  entries are `{ tick, actions }`. Abilities and consumables cost no gauge.
- **Row change:** resets the mover's gauge to 0. A downed hero moves free.
- **Removed:** Speed's second-attack chance, in clock mode only.
- **Rounds to seconds:** effects that count rounds use 1 round = 4 s.
  Damage-over-time and heal-over-time land every 4 s from when they were cast.
- **Turn-skip effects:**
  - `skipTurn` specials become **Interrupt**: the target's gauge goes to 0 and
    any wind-up is cancelled.
  - The Stagger keyword becomes gauge −50%.
- **Head starts:**
  - Reach and Volley (level 1), and Watch (level 3) strike first: their gauge
    starts full.
  - Watch level 1: +40% head start. The Far sight affix: +30%.
  - Darkness missed: enemies start full, heroes at 0.
  - Party ambush (Watch 2): enemies start at 0, heroes at 50%.
  - Everyone else starts at a fixed head start based on Speed (no randomness).
- **Enemy intent:**
  - Rolled from the combat stream when an enemy's gauge restarts, with today's
    weights: threat, row weight, Guard, taunt.
  - Kept until the enemy acts. Re-rolled at that moment only if the target is
    down, has changed rows, or a taunt started.
  - A sweep boss shows "all".
- **Wind-ups:** big enemy attacks and every boss special: at a full gauge the
  enemy enters a 1.5 s wind-up, then strikes. Interrupt cancels it, Knockback
  delays it, Freeze holds it.
- **Timeout:** `maxSeconds = 100`.
- **Fight length targets:** normal fights 16–32 s; bosses 40–60 s.

## 4. Stages

Build in this order. Each stage ends with all checks green, a commit, and a
short note to the owner saying what to play-test.

### Stage 1: the clock (play-test: fights run on clocks, fast heroes act more often)

1. Add `src/game/fight/speed.ts` (pure):
   - `actionTime(S, side)`.
   - `fillPerTick`.
   - `combineHaste(multipliers)`.
   - The clamps.

   Write `speed.test.ts` covering the table values from the design doc, the
   clamps, and that each extra point of Speed is worth less than the one before.
2. In `simulate.ts`, give `createWorld` a clock mode (an option set by
   `fight.ts`; `simulateRun` never sets it):
   - Per tick: apply that tick's orders, fill every standing actor's gauge, then
     let each full actor act in tie order.
   - Reuse the existing per-hero and per-enemy attack code. **Don't duplicate
     the damage maths:** split `enemiesAttack` into a per-enemy function if
     needed, keeping the round loop's call order identical so round mode results
     don't move.
   - Summons and raised allies act on their owner's gauge.
   - Map round-counted effects to seconds as a straight conversion (stage 2
     refines them).
3. In `fight.ts`:
   - `step(state, actions)` advances **one tick**.
   - `replay(..., tick)`.
   - `FightState` keeps `tick` instead of `round`.
   - `view` adds per actor `gauge` (0–1) and `actionTime` (s), plus `tick` and
     `seconds`.
   - Keep `outcome`, `specialTarget` and `focusTarget`.
4. Save: in `run.pending` for a fight, `round` becomes `tick`, and inputs are
   keyed by `tick`.
   - Bump `SAVE_VERSION` to 3. The migration restarts a fight in progress from
     tick 0 (same seed, no inputs).
   - Test it with a version 2 save.
   - Check `src/store/gameStore.ts` calls (`recordFight`).
5. Fight screen (`src/app/run/fight.tsx`):
   - Drive `step` every `tickMs / speed`.
   - Show a bronze gauge bar under every hero and enemy token. Animate it
     linearly between ticks with Reanimated; jump instantly under reduce-motion.
   - Replace "round N" with a timer (0:12).
   - Remove the "Next round" label: a played button greys at once.
   - Keep pause, 1x and 2x, focus, lane swaps, auto-targeting the focus, uses
     left, and the ticker.
6. Tests:
   - Rewrite `src/game/fight/fight.test.ts` to ticks: determinism and replay,
     focus, specials only on input, consumables, row cost as a gauge reset,
     back row, outcome, carry.
   - Update `formation.test.ts` and the fight tests in `screens.test.tsx`.
   - The expedition tests must pass **unchanged**.
7. Run `npm run pace` before and after. Add a clock mode to `scripts/pace` that
   prints fight length in seconds and actions per hero. Report the numbers; you
   don't need to tune yet.

### Stage 2: rules on the clock (play-test: specials and keywords make sense in real time)

- Durations in seconds for Poison, Taunt, Distraction, Vanish, Regrowth, Rally
  and Turret. Damage and heal over time tick every 4 s from when they were cast.
- `skipTurn` becomes Interrupt (gauge to 0) for Entangle, Stagger (the special),
  Dirty trick and Deep freeze. The Stagger keyword becomes gauge −50%.
- Head starts: Reach (strong: full plus +30% on the next fill), Volley level 1,
  Watch levels 1 and 3, Far sight. Rewrite the `turnOrder` hooks in
  `familyEffects.ts` as gauge-start effects **for clock mode only**; round mode
  keeps the old hooks.
- Ambush, Darkness and the timeout.
- Reword every player-facing text that says "round", "turn" or "first round"
  (specials, affixes, families, items) to seconds or "first action". Keep the
  numbers.
- Tests for each of these.

### Stage 3: enemy intent and wind-ups (play-test: reading enemies, interrupting a wind-up)

- Intent: roll at gauge restart from the combat stream; commit it; re-roll on
  act only for a downed target, a row change or a taunt.
  - `view.enemies[i].intent`: `{ hero: index } | 'all' | null`.
  - `view.enemies[i].windUp`: seconds left, or null.
- Enemy archetype action times by main tag, per the design doc: swarm 2–3 s,
  soldier 3.5–4.5 s, brute 5–6.5 s, caster 4–5 s, boss 3–5 s. Put them in
  `content/enemies.ts` as Speed values on the shared curve.
- Wind-ups (1.5 s) on brute and caster big hits and on boss specials. Interrupt
  cancels, Knockback delays, Freeze holds.
- Screen:
  - The target hero's class icon over each enemy token, or an "all" mark.
  - A pulsing red rim with a countdown during a wind-up.
  - The ticker names the wind-up attack.
- Taunt during a wind-up redirects the attack to the taunter.
- Tests: intent determinism, commit and re-roll rules, interrupt and wind-up
  interactions.

### Stage 4: speed effects and traits (play-test: speed builds and debuffs)

- New effect kinds, pure with tests:
  - Haste (fill ×1.3, 8 s).
  - Slow / Chill (fill ×0.7, 8 s).
  - Rouse (all allies' gauges +25%).
  - Knockback (gauge −30%).
  - Freeze (gauge paused 2 s).
  - Act now (gauge full, once per fight).
- Wire them into specials, keywords (the Stagger keyword becomes Knockback
  where the design doc says so) and frost and water hits (a slow chance; put
  the number in content).
- Quicksilver becomes haste ×1.25 for the fight. Reword it.
- Underwater: a slow of ×0.8 on the party for the fight.
- New recruit traits in `content/traits.ts`:
  - **Swift**: +2 Speed.
  - **Fleet-footed**: haste ×1.15 while in the back row.
  - **Patient**: −1 Speed; the first hit after a full gauge +25%.

  Add the `Ability` kinds they need (e.g. a flat stat add), applied in
  `heroStats` or the clock.
  - Adding traits changes which traits new recruits roll for a given seed. That
    is fine: existing heroes keep their trait ids. Check `recruit.test.ts`, and
    any test that pins a rolled trait, and update its expectations.
- Show haste and slow as a tint on the gauge bar.

### Stage 5: bosses and readability (play-test: boss fights and gear choices)

- Boss levers:
  - Enrage below half HP adds haste ×1.25.
  - Speed aura: the boss's allies get ×1.15.
  - Optional two-gauge bosses.
  - A "roar" phase that resets every gauge.

  Wire at least enrage and the aura into existing bosses; content numbers go in
  `content/enemies.ts`.
- Hero sheet (`src/app/hero.tsx`): show "Acts every 3.6 s" in the stats. The
  equipment drawer's compare bar shows Speed changes as seconds
  (`+1 Spd (−0.2 s)`).

### Stage 6: balance (play-test: the whole run feels fair)

- Re-price Speed in `gearBudgetRules.cost.speed` and the Swift affix range so
  gear trades stay fair now that Speed is strong. Keep `budget.ts` tests green;
  update expected values only where the price changed.
- Using `scripts/pace` in clock mode over tier 1 rooms and bosses (base-class
  trios at levels 1, 3 and 5), tune `enemyHpScale`, `enemyDamageScale` and the
  boss scales until:
  - Normal fights run 16–32 s and cost about a third of the party's HP.
  - Bosses run 40–60 s.
  - No class takes more than 1.5× its share of actions.
- Report the before and after tables to the owner.

## 5. Guardrails

- Round mode must not change: `npm run test:logic` with the expedition suite
  untouched is the proof. If one of those tests fails, your change leaked into
  round mode.
- Determinism:
  - Every random draw in clock mode happens at a fixed tick and in a fixed
    order.
  - Player orders never draw from the combat stream.
  - Add a test that replays a fight from its input log to the same tick and
    compares the whole `view`.
- No timing logic in React: the screen only calls `step` and reads `view`.
- Keep `fight.tsx`'s existing behaviour and tests for focus (shown immediately),
  lane swaps (with downed heroes moving free), auto-targeting the focus, uses
  and charge counts (shown from 2 up), spent buttons greyed and tappable with a
  reason, and failed specials in the ticker.
- Don't touch `ios/` or `android/`. Add no dependencies.
- If something in the design doc turns out wrong or impossible, stop and ask
  the owner, with the trade-off, rather than guessing.

## 6. Done when

- All six stages are committed on `clocks`, each with green `npm test`,
  `npm run typecheck` and `npx expo lint`.
- The expedition tests and `pq-runs.json` are untouched and green.
- The save migration to version 3 is tested.
- The pace numbers are within the targets above and reported.
- A short summary for the owner: what changed per stage, the pace tables, and
  anything left open.
