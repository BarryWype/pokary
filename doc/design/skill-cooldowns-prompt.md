# Hero specials on cooldowns: implementation prompt

You are changing how hero specials are used in **Pocket Mercenaries** (Expo ~58, React Native, TypeScript, Zustand, Reanimated 4, Jest).

Today almost every special is **once per fight** (or once per run), and the player plays it by hand. A single use makes the choice empty: every attack special is tapped in the first second of every fight. This change puts the fight specials on **cooldowns in fight-clock seconds**, so they come back during the fight and the player decides *when* to fire them. Heals open on a wait, so they belong to the middle and end of a fight rather than its first second. The Cleric's **Resurrection** is removed and replaced by a party heal in the spirit of the Druid's Regrowth, which plays much better.

Keep everything not named here working, and keep the tests green.

## 0. Before you start

- **Land this after Act I part 2.** Part 2 is being built on `act-one-2` (off `act-one-1`). Branch from `act-one-2` once part 2 is finished and committed: `skill-cooldowns`. Don't merge it. Ask before anything destructive in git.
- **Overlap with part 2.** Part 2 adds Tamsin, the escort in the woods, to the fight world in `src/game/expeditions/simulate.ts`, and checks which specials work on him. You will touch the same file (the special-use bookkeeping around `ownUseLeft`, `fireSpecial` and `usesLeft`). Effects don't change here except Summon's duration and the targets of Dirty trick and Meteor (§2), so part 2's list of ally specials that work on Tamsin stays valid. Re-check the list against the new Sanctuary heal. Part 2 also bumps `SAVE_VERSION` to 9; your migration is the **next** step (§5).
- Don't start long-running processes. Don't hand-edit lockfiles. Never touch `../pocket-quartermaster`.
- No new dependencies.
- Every number below is a **placeholder to tune**. They end up in `src/content/specials.csv` (§2b), never inline.

### What exists today (checked on `act-one-2` at 80826ad)

- **Catalogue:** `src/content/specials.ts`. Each `SpecialDef` has `effect`, `trigger` and `uses: 'perFight' | 'perExpedition' | 'betweenFights'` (`src/game/types.ts`, `SpecialUses`). Class pools: `src/content/classSpecials.ts`.
- **Play is by hand only.** The fight screen (`src/app/run/fight.tsx`, `playSpecial`) queues a `special` player action. Nothing reads `trigger` in the engine any more. Leave `trigger` in the data as it is (out of scope).
- **Use bookkeeping, `simulate.ts`:** `ownUseLeft` / `hasUseLeft` (about line 1112), spent at the end of `fireSpecial` (`ctx.spent` per fight, `specialRunSpent` per run, about line 1550), `playable` (about line 2100), `usesLeft` (about line 2150), exposed through `live` to `src/game/fight/fight.ts` `view()` as `specialReady` and `specialUses`.
- **Extra uses:** `bonusUses` (about line 770), filled from the Rally playstyle's third tier (`R.rally.extraSpecialUses: 1` in `src/content/families.ts`, hook in `familyEffects.ts` about line 626, logged as `rally3`) and the **Arcane** helmet affix (`effect: { kind: 'specialUses' }`, `src/content/affixes.ts`). They carry across the run via `carry.bonusUses`.
- **Clock:** `fightRules.tickMs` 100. A hero acts every 2.75 to 5.5 s, about 4 s at Speed 6. Measured fight lengths (doc/design/per-character-clocks-balance.md): rooms median 29 s at level 1 (16 s at level 5), bosses median 49 s at level 1 (26 s at level 5), 100 s cap.
- **Button:** `HeroControls` in `fight.tsx` (about line 295) greys the special when `!specialReady`, shows an "N×" badge for 2+ uses, and explains "no uses left" on tap.

## 1. The model

Replace `SpecialUses` with:

```ts
export type SpecialUses =
  /** Comes back `seconds` after it fires; first usable `ready` seconds into each fight (default 0). */
  | { cooldown: number; ready?: number }
  | 'perExpedition'
  | 'betweenFights';
```

`'perFight'` goes away. Rules:

- Each hero has a **ready tick** for its special. At every fight's start it is set to `ready` seconds (0 for most specials). The special is playable when the hero is conscious and the fight clock has reached the ready tick.
- When the special **fires**, the ready tick becomes now + `cooldown`. A special that fires and fails its chance (`specialFailed`) still goes on cooldown.
- The cooldown counts **fight-clock seconds**: it pauses when the fight pauses and ignores the hero's haste, slow and freeze. A knocked-out hero's cooldown keeps running.
- Cooldowns don't carry between fights: every fight starts fresh at `ready`.
- **Round mode** (used by `simulate()` and the family test helpers): one round counts as 4 s, so a cooldown is `ceil(seconds / 4)` rounds and `ready` likewise.
- `specialRules.cooldownScale` (start at **1**) multiplies every cooldown and `ready`. It's the single knob for tuning them all at once.
- `perExpedition` and `betweenFights` work as today.

### Cooldown reduction replaces extra uses

`bonusUses` no longer makes sense. Replace both sources with a cooldown cut, multiplied together, applied to `cooldown` only (not `ready`):

- Rally playstyle, third tier: `extraSpecialUses: 1` becomes `cooldownCut: 0.2` (the party's cooldowns 20% shorter). Keep the `rally3` log, firing when a shortened special fires.
- Arcane affix: effect `{ kind: 'specialCooldown' }`, range 15 to 15, unit `pct`: the wearer's cooldown 15% shorter. Update its description text.
- For `perExpedition` specials these cuts do nothing. (They used to give a second use. That's accepted.)
- Remove `bonusUses` from the run carry.

## 2. The numbers

Speeds for reference: a 16 s cooldown fires about twice in a level 1 room and three or four times against a boss. **Heals open on a wait** (`ready`) and have longer cooldowns for their size, so the first heal lands once the party has actually been hurt, and the heal's value is in keeping a long fight going.

### Damage and control (ready at 0 s)

| Special | Effect (unchanged unless noted) | Cooldown |
|---|---|---|
| Cleave | 45% to every enemy | 16 s |
| Elemental blast | 45% elemental to every enemy | 16 s |
| Aimed strike | Next hit a sure crit | 12 s |
| Flurry | 3 hits at 100% | 20 s |
| Poison | 60% every 4 s for 12 s | 16 s |
| Smite | ×4 on an undead or spirit | 16 s |
| Execute | ×4 on an enemy below 25% | 12 s |
| Focus | Next attack ×2 | 16 s |
| Stagger | Strongest enemy's gauge restarts (30%) | 10 s |
| Entangle | One enemy's gauge restarts (75%) | 14 s |
| Dirty trick | **The strongest enemy** (the boss when there is one) restarts its gauge (55%). It was boss-only, which a cooldown would leave dead in rooms. | 20 s |
| Double or nothing | ×8 or a miss | 20 s |
| Meteor | 300% of a hit on **one enemy** (aimed like Smite: the focused one). It was boss-only, once per run. | 24 s |
| Deep freeze | Every enemy's gauge restarts (70%) | 30 s |
| Tremor | Every enemy loses 30% gauge (60%) | 20 s |
| Adrenaline | The hero's gauge fills at once | 24 s |
| Banish | Removes one non-boss undead or spirit | 30 s |
| Parley | One non-boss enemy leaves, no loot. **Chance 75% → 50%**: it was once per run. | 40 s |
| Summon | The ally now lasts **20 s** (5 rounds), was the whole fight | 30 s |
| Turret | 40% every 4 s for 12 s | 24 s |

### Defence (ready at 0 s)

| Special | Effect | Cooldown |
|---|---|---|
| Taunt | Enemies target the hero for 8 s, 50% damage taken | 20 s |
| Distraction | Weakest ally not targeted for 16 s | 28 s |
| Ward | Absorbs the next hit on an ally | 14 s |
| Mana shield | Absorbs the next hit on self | 14 s |
| Vanish | Dodges everything for 12 s | 30 s |
| Riposte | Counters the next 2 hits | 16 s |
| Rally | Party +15% damage for 8 s (and the clock rouse) | 20 s |

### Heals (open on a wait)

| Special | Effect | Ready | Cooldown |
|---|---|---|---|
| Mend | Weakest ally +14% | 8 s | 14 s |
| Regrowth | Party +5% every 4 s for 12 s (15%) | 10 s | 20 s |
| Second wind | Self heal **50% → 35%**: it was once per run | 12 s | 40 s |
| **Sanctuary** (new, replaces Resurrection) | Party +7% every 4 s for 16 s (28%) | 12 s | 28 s |

### Unchanged

- **Steal** and **Feast** stay `perExpedition`; **Patch up** stays `betweenFights`.

### Sanctuary

- Id `sanctuary`, name "Sanctuary", `kind: 'unique'`, icon `assets/icons/abilities-scaled/holy-star.png`, effect `{ kind: 'healOverTime', pct: 0.07, rounds: 4 }`, the Cleric's rare in place of `resurrection` (`classSpecials.ts`).
- Delete `resurrection` from the catalogue and `SpecialId`, and the special `revive` effect kind with its branch in `fireSpecial`, **if nothing else uses them**. The Revival draught consumable (`elixir.kind: 'revive'`) and the Faith family's revive are separate: keep them.

## 2b. The numbers live in a CSV

From now on the specials' tunable numbers live in **`src/content/specials.csv`**, one row per special, which Clovis edits in a spreadsheet app and Claude edits as text. `specials.ts` keeps everything else: ids' types, icons, effect kinds, the description helper.

- **The CSV is supplied:** copy `doc/design/skill-cooldowns-specials.csv` to `src/content/specials.csv`. Its numbers win over the tables in §2 wherever they differ (they come from Clovis's balance pass).
- **Columns:** `id, name, uses, ready_s, cooldown_s, amount, ticks, duration_s, chance, notes`.
  - `uses`: `cooldown`, `perExpedition` or `betweenFights`. `ready_s` and `cooldown_s` are blank unless `cooldown`.
  - `amount`: the effect's main number: `share` (allEnemies, multiHit, damageOverTime, counter, ally), `multiplier` (strike, nextAttack, partyDamage), `pct` (heal, healOverTime, knockback), `damageTaken` (taunt), `rolls` (extraLoot). Blank for effects that have none.
  - `ticks`: `hits` or `rounds` where the effect has them (a round is 4 s). `duration_s` is shown to people only, as a check; the generator fails if it isn't `ticks × 4` for timed effects.
  - `chance`: blank for sure effects.
  - `notes`: free text, ignored by the game.
- **Generator:** `npm run content` (a script in `scripts/content/`, run the same way as `scripts/pace`) reads the CSV and writes `src/content/specials.data.ts`, a typed `Record<SpecialId, { uses; amount?; ticks?; chance? }>` with a "generated, don't edit" header. `specials.ts` builds each `SpecialDef` from its effect kind plus that row. It fails loudly on an unknown id, a missing id, a bad number or a column that the effect kind doesn't take.
- **Drift test:** a Jest test parses the CSV and checks it matches `specials.data.ts`, so a CSV edit without `npm run content` fails the tests.
- **Report:** the same script writes `doc/design/specials-report.csv`: every CSV column plus the computed ones from Clovis's spreadsheet (damage per cast in normal hits, damage per second and vs the hero's attack, heal per cast in % of one hero's max HP, heal per second and vs incoming damage, uses and totals per level 1 room and boss fight, uptime). Its assumptions (4 s actions, 29 s rooms, 49 s bosses, party of 3, 3 enemies, crit ×1.5, 5% base crit, a third of HP lost per room) sit in one object at the top of the script. The report is generated; nobody edits it.
- Plain CSV: comma-separated, a header row, UTF-8, no formulas, quotes only around text with commas.

## 3. Descriptions

Each description becomes **the effect, then the timing**, since play is by hand and the trigger text is no longer true:

- "Hits every enemy for 45% of a normal hit. Every 16 s."
- Heals: "The party heals 5% every 4 s for 12 s. From 10 s in, then every 20 s."
- `perExpedition`: "… Once per run." `betweenFights` as today.

Generate the timing part from `uses` (one helper in `src/content/specials.ts`) so the numbers can't drift from the text. If specials have a French name table, add Sanctuary to it.

## 4. The fight screen

- `view()` gains `specialCooldown: number` (seconds left, 0 when ready) and `specialCooldownTotal` (the full cooldown, or `ready` before the first use) per hero. `specialUses` stays for `perExpedition` specials only. Drop the "N×" badge.
- **The button while cooling down:** a dark sweep over the icon that shrinks as it comes back (clockwise, from 12 o'clock), and the whole seconds left in small type in a corner. Disabled while cooling.
- **When it comes back:** a single short glint on the button (reuse the existing glint effect), no sound.
- Tapping a cooling button explains it with the existing `why` line: "Cleave: ready in 7 s".
- Long-press shows the new description.
- A hero sheet or recruit card that shows the special shows the new description too (it's the same string).

## 5. Saves

The saved state changes (the Cleric's special id, and `bonusUses` leaving the run carry). Per `AGENTS.md`, **map, don't reset** here: it's a small change and nothing is lost.

- Bump `SAVE_VERSION` by one after part 2's (so 9 → **10**) and add `migrateV9toV10`, pure, in `src/game/migrations.ts`:
  - Every hero with `special: 'resurrection'`, in the roster, a recruit offer and a saved run's squad, gets `'sanctuary'`.
  - A saved run's `bonusUses` (wherever the carry persists it) is dropped.
- Test it with a v9 save holding a Cleric with Resurrection, in the roster and in a saved run.

## 6. Tests

Update the tests that assume once-per-fight (`src/game/expeditions/specials.test.ts`, `src/game/fight/fight.test.ts`, `familySpecials.test.ts`, and any using `bonusUses` or `rally3`). Add:

- A cooldown special can't be played again until its cooldown has passed, and can after.
- A heal can't be played before its `ready` second.
- A failed chance still spends the cooldown.
- Cooldowns reset at the next fight.
- Round mode: `ceil(seconds / 4)` rounds.
- Rally 3 and the Arcane affix shorten cooldowns, together multiplicatively, and don't touch `ready`.
- `cooldownScale` scales both.
- Dirty trick in a room fight targets the strongest enemy; Meteor hits a non-boss.
- Summon's ally leaves after 20 s.
- Sanctuary heals the party four times.
- The description helper's text for each `uses` shape.
- The v9 → v10 migration.
- The generator: a good CSV round-trips; an unknown id, a missing id and a wrong `duration_s` each fail.
- The drift test.

Run only the tests you touched while working, then the whole suite once at the end.

## 7. A quick balance check

Specials will now fire two to four times a fight instead of once, so the party gets stronger. The pace script (`scripts/pace`) doesn't play specials today. Add a simple policy to it, behind a flag (`--specials`): each hero fires its special as soon as it's ready, except heals, which wait until their target (or the party's average, for party heals) is below 60%. Run level 1 and level 3 once each, with and without the flag, and report the same table as `doc/design/per-character-clocks-balance.md`.

Targets with specials on: room HP lost about **25–35%** at level 1, boss median **40–60 s** at level 1, no timeouts. If the party is clearly too strong, raise `specialRules.cooldownScale` (try 1.25, then 1.5) rather than touching enemies, and say what you picked. Don't retune individual specials.

## 8. Don'ts

- Don't bring back automatic triggers: play stays by hand.
- Don't change any special's effect beyond what §2 names.
- Don't touch the consumables, the Revival draught or the Faith family's revive.
- Don't put numbers or text inline.

## 9. Done means

1. In a room fight, Cleave fires, its button sweeps dark with a countdown, glints when it's back, and fires again.
2. A Druid's Regrowth and a Cleric's Mend are greyed for the first seconds of the fight, then usable.
3. A Cleric rolled with the rare has Sanctuary; an old save's Resurrection Cleric loads with Sanctuary.
4. Dirty trick and Meteor work in a room fight. Steal, Feast and Patch up behave as before.
5. Rally 3 and an Arcane helmet shorten cooldowns.
6. Editing a cooldown in `src/content/specials.csv` and running `npm run content` changes it in the game; skipping the script fails the tests.
7. Tests green, `doc/design/specials-report.csv` generated, and the pace table from §7.

Report back with what you built, the files touched, the test count, the pace tables (with and without specials) and the `cooldownScale` you settled on, screenshots of a cooling and a ready special button, which ally specials work on Tamsin now, and anything you changed from this prompt and why.
