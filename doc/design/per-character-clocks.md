# Per-character clocks and the Speed system: design

Status: design, no code yet. The owner's decisions are marked **Decided** (2026-11-29).

## 0. Today

A room fight runs in rounds (`simulate.ts`, the round loop near line 1851). The
screen plays one round every `fightRules.roundMs` (2.5 s at 1x) and shows its
result all at once. Within a round:

1. The player's orders.
2. Reach and Volley heroes.
3. Heroes at least as fast as the fastest enemy.
4. All enemies.
5. The slower heroes.

Beyond that order, Speed only gives a second-attack chance: 10% per point above
the fastest enemy, up to 50% (`expeditionRules.speed`). Enemies roll their
target when they attack, from the combat stream `createRng(seed)`; specials use
`createRng(seed + '|specials')`.

The same loop runs PQ's whole-run simulation (`simulateRun`). That simulation
is pinned by `__fixtures__/pq-runs.json` and used by the difficulty fitting.

## 1. The clock

- **Gauges:** every hero, enemy and summon has a gauge that fills over its
  action time and acts when full; the overflow carries into the next fill.
- **Ticks:** the fight advances in fixed 100 ms ticks. At 1x one tick plays per
  100 ms, at 2x one per 50 ms. Pause stops the ticks. Gauges animate smoothly
  between ticks.
- **Action time:** comes from effective Speed `S`:

  `time(S) = 2.5 s + 1.5 s × 2^(−(S − 6) / 5)`

  Heroes and enemies share this curve. Only the final clamp, applied after
  haste and slow, differs:

  | | Final clamp |
  |---|---|
  | Heroes | 2.75–5.5 s |
  | Enemies | 2.0–7.0 s (only haste gets an enemy under 2.5 s) |

  | Speed S | Hero action time | Typical |
  |---|---|---|
  | −2 | 5.5 s (clamped) | Plate, shield and warhammer on a slow class |
  | 0 | 5.5 s (clamped) | Heavy kit |
  | 3 | 4.8 s | Slow |
  | 6 | **4.0 s** | **Normal:** a level 1 base class in ordinary gear |
  | 9 | 3.5 s | Ranger or Thief with a dagger |
  | 12 | 3.2 s | Fast hero with Swift gear |
  | 16 | 2.9 s | Level 10 Speed class |
  | 21 | 2.7 s | |
  | 26+ | 2.75 s (the floor) | |

  Each point of Speed is worth less than the one before (about 0.2 s at
  normal, about 0.02 s near the cap). So stacking Speed always helps a little but
  never runs away. The hero clamp also keeps pacing even: one fast hero against
  two slow ones tops out at exactly 1.5× its fair share of actions. All the
  constants live in `content/fight.ts`.
- **Ties:** when several actors fill on the same tick, they act in this order:
  1. Highest overflow first.
  2. Heroes before enemies.
  3. Party or enemy index.

  No randomness.
- **Determinism:**
  - The fight is a pure function of (seed, input log). Input entries become
    `{ tick, actions }`, applied at the start of their tick.
  - Player orders never draw from the combat stream.
  - Enemy intent is drawn from the combat stream at a fixed moment (the gauge
    restart).
  - Gauge effects with a chance draw from the specials stream, as today.

## 2. Speed sources and stacking

**Order:**
1. Effective flat Speed `S` = class base + level growth + recruit roll + gear
   extras + affixes + passives + flat buffs (elixirs).
2. Action time = `time(S)`.
3. Fill rate × the product of haste and slow multipliers (each multiplier is
   clamped to 0.5–1.6).
4. The final time is clamped to the floor and ceiling.

Flat sources read as "+2 Speed"; buffs and debuffs read as "+30% / −30% speed".

**Audit of everything that touches Speed today, mapped to the new system:**

| Source (file) | Today | New | Action |
|---|---|---|---|
| Class base: 14 classes at 5, 12 at 7 (`heroes.ts`) | Flat Speed | Flat, unchanged | 5 → 4.2 s and 7 → 3.8 s; fine |
| Speed as a primary stat (Ranger, Fire Mage, Druid…; `heroes.ts`) | +1 per level | Unchanged | A level 10 Ranger reaches about 16 S, 2.9 s; check at the pace step |
| Other classes (`growthRules.milestones`) | +1 at levels 5, 10 and 15 | Unchanged | |
| Recruit roll (3d6 pull, `team/stats.ts`) | ±15% of base | Unchanged | |
| Gear extras (`equipment.ts`): dagger +2; wand, knuckles, throwing, leather +1; axe, mace, crossbow, totem, shield −1; warhammer, plate −2 | Flat | Flat, unchanged | Speed is now worth far more: **re-price `gearBudgetRules.cost.speed`** (0.09 per point today) |
| Heavy (warhammer, plate, great helm) | No Speed itself; doubled Underwater penalty | Unchanged | Plate's −2 already makes heavy kit slow |
| Swift affix (weapon, +1–3, `affixes.ts`) | Flat | Flat, unchanged | Re-price its bird-feather cost |
| Far sight affix, `firstRoundSpeed` (helmet) | Extra Speed in round 1 | **Head start**: the gauge starts 30% full | Reword the affix text |
| Watch family level 1 (+4 Speed in round 1) | Speed in round 1 | **Head start** +40% | Reword |
| Watch level 3 and Volley level 1, "strike first" turn-order hooks (`familyEffects.ts`) | Act before the enemies | Gauge starts full for the first action | Rewrite the hooks as gauge-start effects |
| Reach keyword | Acts before the enemies in round 1 (rounds 1–2 if strong) | Gauge starts full (strong: full, plus +30% on the next fill) | |
| Quicksilver elixir (`items.ts`, +2 for the fight) | Flat | **Haste ×1.25 for the fight** | Reword to "acts 25% faster" |
| Second-attack chance (`expeditionRules.speed`) | Up to +50% chance to strike twice | **Removed**: more Speed already means more actions | Delete; the family and keyword tests that count extra attacks get rewritten |
| Enemy speed classes (`enemySpeedRules`: slow 3, normal 5, fast 7, +1 per tier) | Turn order only | New Speed values on the shared curve: slow S 2 (5.1 s), normal S 6 (4.0 s), fast S 13 (3.1 s); tier adds +1 | Retune at the pace step |
| Darkness threat missed: "enemies strike first" (`threats.ts`) | Enemies act first in round 1 | Enemies start full, heroes at 0 | |
| Party ambush, Watch 2: "enemies lose their first turn" | Enemies skip | Enemies start at 0, heroes at 50% | |
| `skipTurn` specials: Entangle (one enemy, 75%), Stagger (strongest, 30%), Dirty trick (boss, 55%), Deep freeze (all enemies, 70%) | Lose next turn | **Gauge reset to 0** (an interrupt) | Their timing now matters: see section 3 |
| Stagger keyword (`gearKeywordRules.stagger`, a 15% chance) | Target loses a turn | Target gauge −50% | |
| Row change | Mover loses their next attack | Mover's gauge reset to 0; a downed hero moves free | Already in `formation.ts`; rewording only |
| Specials that count rounds: Poison 3, Taunt 2, Distraction 4, Vanish 3, Regrowth 3, Rally 2, Turret 3 | Rounds | **1 round = 4 s** (one normal action); damage and heals land every 4 s | The numbers are kept; text changes to seconds |
| Trigger hints ("first round", "boss's first turn", "on the hero's turn") | Round-based | "Before the hero's first action", "before the boss's first action" | Text only; specials stay player-played |
| Underwater threat | Weakened, ×2 for heavy gear | Unchanged, plus **Slow ×0.8** while underwater | **Decided:** add the slow |

**New levers (content to add):**

| Lever | Effect | Where |
|---|---|---|
| **Swift** passive | +2 Speed | New trait |
| **Fleet-footed** passive | Haste ×1.15 while in the back row | New trait |
| **Patient** passive | −1 Speed; the first hit of each fight +25% | New trait |
| **Haste** | Fill ×1.3 for 8 s | Specials (e.g. the Troubadour), an elixir |
| **Slow / Chill** | Fill ×0.7 for 8 s | Frost and water hits (a chance), enemy casters, specials |
| **Rouse** | Every ally's gauge +25% (instant) | Specials, Inspire keyword (strong) |
| **Knockback** | A target's gauge −30% (instant) | Specials, Stagger keyword |
| **Interrupt** | A target's gauge reset to 0; cancels a wind-up (section 3) | Today's skipTurn specials |
| **Freeze** | The target's gauge pauses for 2 s | Frost specials |
| **Act now** | The hero's gauge fills at once, once per fight | A rare special |

**Decided:** Swift and the other passives are new recruit traits, rolled like
today's traits. There is no level-up pick system.

## 3. Player timing

- **Orders** apply at the next tick (100 ms), not on the hero's own gauge.
  Abilities and consumables cost no gauge, as today; they are limited by their
  uses. Pause still works, and orders made while paused apply on resume. A
  tapped button greys at once, and "Next round" goes away.
- **Visible clocks:** every token shows its gauge. Each enemy shows its intent:
  the target hero's icon, or "all" for a sweep.
- **Wind-ups (telegraphs):**
  - Big enemy attacks and every boss special take a wind-up: when the gauge is
    full, the enemy enters a 1.5 s wind-up shown as a pulsing red rim with a
    countdown, then strikes.
  - An Interrupt (gauge reset) during the wind-up cancels the attack. Knockback
    delays it. Freeze holds it.
  - Normal attacks have no wind-up.
- **Specials that gain timing hooks:**

  | Special | Timing hook |
  |---|---|
  | Entangle, Stagger, Dirty trick, Deep freeze (all skipTurn) | Interrupt: best saved for a wind-up |
  | Taunt | Taunting during an enemy wind-up redirects it to the taunter |
  | Distraction, Vanish, Ward, Mana shield | Pay off when cast just before a big hit lands |
  | Mend, Patch up, Regrowth, Second wind, Resurrection | Unchanged; enemy intent shows who is about to be hit |
  | Aimed strike (next hit a sure crit), Focus (next attack ×2) | Fire right before the hero's gauge fills: the bar shows when |
  | Rally (party +15% for 8 s) | Best when several allied gauges are nearly full |

- **Decided:** no automatic pause on wind-ups. The player pauses by hand.

## 4. Enemy intent

- When an enemy's gauge restarts (after acting, or at fight start), it rolls its
  next target from the combat stream with today's weights: threat, row, Guard,
  taunt. That intent is shown and kept until it acts.
- At the moment it acts, it re-rolls only if the target is down, or has changed
  rows, or a taunt started. So pulling a hero back can still save them.
- A sweep shows "all". A wind-up shows its attack's name, e.g. "Crushing blow".

## 5. Monster and boss levers

| Archetype | Action time | Feel |
|---|---|---|
| Swarm: vermin, birds, goblins | 2.0–3.0 s, weak hits | Constant chip damage; answered by area attacks and Slow |
| Soldier: humanoid, undead | 3.5–4.5 s | The baseline |
| Brute: brute, construct, carapace | 5.0–6.5 s, heavy hits with a wind-up | Interrupt or guard the big swings |
| Caster | 4.0–5.0 s, spells with a wind-up | Interrupt priority |
| Boss | 3.0–5.0 s; a wind-up on its specials | Phases change its pace |

Boss levers:
- Enrage below half HP: today it hits harder; add haste ×1.25.
- Speed auras: allies around the boss get haste ×1.15.
- Two gauges, e.g. a two-headed boss whose heads act separately.
- A sweep with a long wind-up.
- Phases that reset all gauges (a "roar").

Bosses don't get double actions per gauge: a second gauge is clearer.

## 6. Fight length targets (4 s baseline)

| Fight | Today | Clocks |
|---|---|---|
| Normal | 4–8 rounds (10–20 s) | 4–8 actions per hero: **16–32 s** |
| Boss | 10–15 rounds | **40–60 s** |
| Timeout | 25 rounds | **100 s** |

Fights get slower in real time on purpose: the player has time to act. 2x speed
stays. The HP and damage scales get retuned in step 6 of the plan (section 9).

## 7. Screen

- A gauge bar under every token, in bronze; tinted green while hasted and blue
  while slowed.
- Wind-up: a pulsing red rim on the enemy and a small countdown.
- An intent icon over each enemy.
- A fight timer (0:24) replaces "round N".
- The hero sheet shows "Acts every 3.6 s" under Speed. The equipment compare bar
  shows Speed in seconds: "+1 Spd (−0.2 s)".

## 8. Impact and migration

- **`simulate.ts`:** a clock loop for room fights (the generator behind
  `createWorld().run.next`), reusing the per-actor attack code. `simulateRun`
  stays on rounds, so `pq-runs.json`, the difficulty fitting and the 20
  expedition test files keep passing.
  - **Decided:** keep both loops for now; whole-run simulation stays on rounds.
- **New `game/fight/speed.ts`:** the curve, the stacking, and the gauge effects,
  as pure functions with tests.
- **`fight.ts`:** `step` and `replay` work by tick; `view` gains gauge, intent,
  wind-up and tick.
- **`formation.ts`:** the row cost becomes a gauge reset.
- **`fight.tsx`:** gauges, intent, wind-ups and the timer.
- **Hero sheet and equipment:** show Speed in seconds.
- **Content:** re-price Speed in `equipment.ts` and `affixes.ts`; reword the
  items and specials text; new traits; new special effects; enemy archetypes.
- **Save:**
  - Pending fights store `{ inputs: { tick, actions }[], tick }`.
  - `SAVE_VERSION` goes to 3. The migration restarts a fight in progress from
    tick 0 (same seed). That's allowed before the first public build.
  - Hero and gear data don't change.
- **Tests:**
  - Rewrite: `fight/fight.test.ts`, the fight screen tests, `formation.test.ts`.
  - Keep: `expeditions/*` (with rounds kept for runs).
  - New: the curve and clamps, stacking order, ties, durations in seconds,
    wind-up and interrupt, intent commit and re-roll, determinism across replays,
    the save migration.
- **Balance:** extend `scripts/pace` to both modes over tier 1 rooms and bosses
  (base-class trios at levels 1, 3 and 5). It reports the win rate, the fight
  length in seconds and actions, the HP lost, and each class's share of actions.
  Tune until normal fights are 16–32 s and lose about a third of HP, and no
  class takes more than 1.5× its share of actions.

## 9. Staged plan (play-test after each stage)

| Stage | Contents | What you can play-test | Sessions |
|---|---|---|---|
| 1 | Clock loop, Speed curve, ties, gauge bars, fight timer, save migration; rounds effects converted 1:1 | Fights run on clocks; fast heroes visibly act more often | 2–3 |
| 2 | Durations in seconds, stagger, interrupts, row cost; Reach, Watch and Volley as head starts; ambush and Darkness | Specials and keywords behave sensibly in real time | 2 |
| 3 | Enemy intent, archetype action times, wind-ups and interrupt rules | Reading enemies and timing Entangle on a wind-up | 2 |
| 4 | Haste, Slow, Freeze, Rouse, Knockback; Quicksilver reworded; Swift and other passives (per the decision above) | Speed builds and debuffs | 1–2 |
| 5 | Boss speed phases, auras, two-gauge boss; "Acts every …" on the sheet and compare bar | Boss fights and gear choices | 1–2 |
| 6 | Re-price Speed in gear and affixes, then retune enemy and boss scales with `scripts/pace` | Balanced fights | 1–2 |

**Total: about 9–13 sessions.**

**Risks:**
- Speed becomes the strongest stat. The curve, the floor and re-pricing keep it
  in check, but every Speed source has to be re-checked at stage 6.
- The family turn-order hooks need a clock meaning; stage 2 rewrites them.
- Two loops (rounds for runs, clocks for rooms) can drift apart in behaviour.
- Fights last longer, so fights per run and torch costs may need a look.

**Recommendation:** do it as its own milestone, in the stages above, with a
play-test at each stage. Start with stage 1, which already gives the clocks and
bars on screen.
