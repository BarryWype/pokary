# Hero specials on cooldowns: implementation prompt

You are reworking hero specials in **Pocket Mercenaries** (Expo ~58, React Native, TypeScript, Zustand, Reanimated 4, Jest).

Today almost every special is **once per fight** (or once per run), and the player plays it by hand. A single use makes the choice empty: every attack special is tapped in the first second of every fight. This change:

1. Puts the fight specials on **cooldowns in fight-clock seconds**, so they come back during the fight and the player decides *when* to fire them. Heals open on a wait, so they belong to the middle and end of a fight.
2. Moves the specials' numbers into a **CSV** that Clovis edits in a spreadsheet, with a generator and a drift test.
3. Replaces the Cleric's **Resurrection** with **Sanctuary**, a party heal over time.
4. Reworks **Vanish**, **Steal** and **Patch up** (which has a bug today), and retunes a few others.
5. Adds six specials: **Onslaught**, **Blessed strikes**, the defensive buffs **Bulwark** and **Evasion**, and the boss debuffs **Hex** and **Cripple**.
6. Unifies the wording of every description.

The balance reasoning is in `doc/design/skill-cooldowns-balance.xlsx` (sheets "Abilities" and "Party check"). Keep everything not named here working, and keep the tests green.

## 0. Before you start

- Work on a new branch from `main`: `skill-cooldowns`. Don't merge it. Ask before anything destructive in git. Read `CLAUDE.md` and `AGENTS.md` first.
- **Story allies:** Tamsin no longer joins his woods fight (569d25b), so no story ally fights today. The ally code (`src/game/fight/ally.ts`, `storyRules.tamsinTargetWeight` in `simulate.ts`) is still there: leave it working, and have ally-targeting specials (heals, Bulwark, Evasion, Blessed strikes) treat an ally like a hero if one is ever in the party.
- Don't start long-running processes. Don't hand-edit lockfiles. Never touch `../pocket-quartermaster`.
- No new dependencies.
- Every number is a **placeholder to tune**, and lives in `src/content/specials.csv` (§2) or a `src/content/` rules object, never inline.

### What exists today (checked on `main` at 39fb5b0)

- **Catalogue:** `src/content/specials.ts`. Each `SpecialDef` has `effect`, `trigger` and `uses: 'perFight' | 'perExpedition' | 'betweenFights'` (`src/game/types.ts`). Class pools: `src/content/classSpecials.ts`.
- **Play is by hand only.** The fight screen (`src/app/run/fight.tsx`, `playSpecial`) queues a `special` player action. Nothing in the engine reads `trigger` any more. Leave `trigger` in the data as it is (out of scope).
- **Use bookkeeping, `simulate.ts`:** `ownUseLeft` / `hasUseLeft` (about line 1112), spent at the end of `fireSpecial` (about line 1550), `playable` (about line 2100), `usesLeft` (about line 2150), exposed to `src/game/fight/fight.ts` `view()` as `specialReady` and `specialUses`.
- **The Patch up bug:** `uses: 'betweenFights'` counts as infinite uses (`ownUseLeft` returns true, `usesLeft` returns `Infinity`), so Patch up is a 5.5% party heal the player can play **any time in a fight, without limit**. Nothing fires it between fights.
- **Extra uses:** `bonusUses` (about line 770), from the Rally playstyle's third tier (`R.rally.extraSpecialUses: 1`, `src/content/families.ts`; hook in `familyEffects.ts` about line 626, logged `rally3`) and the **Arcane** helmet affix (`effect: { kind: 'specialUses' }`, `src/content/affixes.ts`). They carry across the run via `carry.bonusUses`.
- **Between-fights hook:** `hooks.betweenFights` runs after a won fight (about line 2650); the Rally family's heal uses it.
- **Clock:** `fightRules.tickMs` 100. A hero acts about every 4 s. Haste, slow and freeze exist as timed gauge effects (`withHaste`, `withSlow`, `withFreeze`). Enemies have `damageType: 'power' | 'magic'`.
- **Button:** `HeroControls` in `fight.tsx` (about line 330) greys the special when `!specialReady`, shows an "N×" badge for 2+ uses, explains "no uses left" on tap, and opens the inspect panel when held.
- **Hold-to-inspect:** `src/components/FightInspect.tsx`, `specialPanel` (about line 97): the description, a "Uses" line built from `hero.specialUses` and `usesWhen[def.uses]`, the target line, and a status ("Ready: tap it to play it." / "Not ready now."). Holding pauses the clock.
- **Auto-aim:** a tap plays the special at once. `play` in `fight.tsx` asks `specialTarget(def)` (`src/game/fight/fight.ts`, about line 138: `'enemy' | 'fallenAlly' | null`) and `autoTarget` picks the focused enemy or a fallen ally.

## 1. The model

Replace `SpecialUses` with:

```ts
export type SpecialUses =
  /** Comes back `seconds` after it fires; first usable `ready` seconds into each fight (default 0). */
  | { cooldown: number; ready?: number }
  | 'perExpedition'
  /** Fires on its own after each won fight; never played in a fight. */
  | 'afterFight';
```

`'perFight'` and `'betweenFights'` go away. Rules:

- Each hero has a **ready tick** for its special. At every fight's start it is set to `ready` seconds (0 for most). The special is playable when the hero is conscious and the fight clock has reached the ready tick.
- When the special **fires**, the ready tick becomes now + `cooldown`. A special that fires and fails its chance (`specialFailed`) still goes on cooldown.
- The cooldown counts **fight-clock seconds**: it pauses when the fight pauses and ignores the hero's haste, slow and freeze. A knocked-out hero's cooldown keeps running.
- Cooldowns don't carry between fights.
- **Round mode** (`simulate()` and the family test helpers): one round counts as 4 s, so a cooldown is `ceil(seconds / 4)` rounds, and `ready` likewise.
- `specialRules.cooldownScale` (start at **1**) multiplies every cooldown and `ready`: the single knob for all of them.
- `perExpedition` works as today (only Feast keeps it).
- **`afterFight`** (only Patch up): after each won fight, each conscious hero with it fires it once, through the existing `betweenFights` hook path, before the Rally family heal. It is never playable in a fight, which removes the infinite-use bug.

### Cooldown reduction replaces extra uses

Replace both `bonusUses` sources with a cooldown cut, multiplied together, applied to `cooldown` only (not `ready`):

- Rally playstyle, third tier: `extraSpecialUses: 1` becomes `cooldownCut: 0.2` (the party's cooldowns 20% shorter). Keep the `rally3` log, firing when a shortened special fires.
- Arcane affix: effect `{ kind: 'specialCooldown' }`, range 15 to 15, unit `pct`: the wearer's cooldown 15% shorter. Update its description.
- Remove `bonusUses` from the run carry.

## 2. The numbers live in a CSV

The specials' tunable numbers live in **`src/content/specials.csv`**, one row per special. Clovis edits it in a spreadsheet app; Claude edits it as text. `specials.ts` keeps everything else: types, icons, effect kinds, the description helper.

- **The CSV is supplied:** copy `doc/design/skill-cooldowns-specials.csv` to `src/content/specials.csv`. It holds every number for this change, including the new specials; the tables below only explain it.
- **Columns:** `id, name, uses, ready_s, cooldown_s, amount, hits, duration_s, chance, notes`.
  - `uses`: `cooldown`, `perExpedition` or `afterFight`. `ready_s` and `cooldown_s` are filled only for `cooldown`.
  - `amount`: the effect's main number: a share of a hit (allEnemies, multiHit, chainHits, damageOverTime, counter, ally, steal), a multiplier (strike, nextAttack, partyDamage), a heal share (heal, healOverTime, lifesteal), or a stat change (taunt's damage taken, Bulwark, Evasion, Hex, Cripple, Vanish's dodge, Tremor's knockback). Blank for effects with none.
  - `hits`: hit counts (Flurry 3, Onslaught up to 5, Riposte 2, Ward and Mana shield 1).
  - `duration_s`: for timed effects. Effects counted in rounds today get `rounds = duration_s / 4`; the generator fails if that isn't whole. New timed effects use seconds on the clock and the same rounds in round mode.
  - `chance`: blank for sure effects.
  - `notes`: free text, ignored by the game.
- **Generator:** `npm run content` (a script in `scripts/content/`, run the same way as `scripts/pace`) reads the CSV and writes `src/content/specials.data.ts`, a typed record by `SpecialId`, with a "generated, don't edit" header. `specials.ts` builds each `SpecialDef` from its effect kind plus that row. It fails loudly on an unknown or missing id, a bad number, or a column the effect kind doesn't take.
- **Drift test:** a Jest test parses the CSV and checks it matches `specials.data.ts`, so a CSV edit without `npm run content` fails the tests.
- **Report:** the same script writes `doc/design/specials-report.csv`: the CSV's columns plus the computed ones from the spreadsheet's "Abilities" sheet (damage per cast and per second in normal hits, offence vs a hero's attack, heal per cast and per second in % of a hero's max HP, defence as a share of incoming damage, uses and totals per level 1 room and boss fight, uptime). Its assumptions sit in one object at the top of the script, copied from the spreadsheet's "Assumptions" sheet. Generated; nobody edits it.
- Plain CSV: comma-separated, a header row, UTF-8, no formulas, quotes only around text with commas.

### What changes, in short

Every fight special gets a cooldown from the CSV: attacks and control ready at 0 s and back in 10 to 40 s; heals open on a wait (Mend 8 s, Regrowth 10 s, Second wind and Sanctuary 12 s). On top of that:

| Special | Change |
|---|---|
| Execute | Cooldown 18 s (it out-damaged everything at 12) |
| Focus, Turret, Adrenaline | Shorter cooldowns: they were weak |
| Dirty trick | Targets **the strongest enemy** (the boss when there is one), not only the boss |
| Meteor | 300% of a hit on **one enemy** (aimed like Smite), not only the boss |
| Summon | The ally lasts **20 s**, was the whole fight |
| Parley | Chance 75% → **50%** |
| Second wind | Heals **35%**, was 50% |
| Regrowth | **4%** every 4 s, was 5% |
| Vanish | Reworked (§3) |
| Steal | Reworked (§3) |
| Patch up | Fires on its own after each won fight (§1) |
| Resurrection | Removed; **Sanctuary** takes its place as the Cleric's rare |

## 3. New and reworked effects

Add the effect kinds to `SpecialEffect` in `src/game/types.ts` and their branches in `fireSpecial`. Clock-mode timed effects follow the existing `fx` pattern (`withHaste`, `withSlow`): a value and an end tick. Show each timed buff or debuff as a small status icon on the hero or enemy card with its seconds left (reuse how haste, slow and freeze show today).

- **Onslaught** (`chainHits`): up to `hits` normal hits at `amount` of a hit on the focused enemy, each with `chance` to land. The first miss ends it. If the target falls, the rest go to the next enemy standing, like Flurry. The ticker shows "Onslaught ×3".
- **Blessed strikes** (`lifesteal`): for `duration_s`, `amount` of the damage of every direct hit the hero deals (normal attacks and special hits, not damage over time) heals the weakest conscious ally. Credited to the hero as healing in the tally.
- **Bulwark** (`partyDamageTaken`): for `duration_s`, the party takes `amount` less damage from every source. It doesn't stack with itself (a recast refreshes it). It stacks with Taunt's own cut.
- **Evasion** (`partyDodge`): for `duration_s`, every party member dodges `amount` of incoming attacks, rolled per attack, on top of their own Evasion. Doesn't stack with itself.
- **Hex** (`weaken`): one enemy, chosen like Entangle's target, deals `amount` less damage for `duration_s`. Doesn't stack with itself.
- **Cripple** (`slow`): one enemy's gauge fills `amount` slower for `duration_s`, with the existing slow (clamped by `hasteClamp`); a wind-up it is telegraphing also slows. Clock mode only, like the other gauge effects; in round mode it does nothing.
- **Vanish** (the `dodge` effect gains `chance` and `physicalOnly`): for `duration_s`, the hero dodges `amount` (60%) of attacks from enemies with `damageType: 'power'`. Magic attacks land as usual.
- **Steal** (`steal`): a hit at `amount` of a hit on the focused enemy, then one roll: **1 gold** (50%), or a **consumable** (15%), or nothing. Each enemy can be robbed once (a flag on the enemy state). A later Steal on it still hits, and the ticker says "Nothing left to steal". The gold and the consumable join the run's loot like a drop. Put the gold, the chances and the consumable list (start with the healing potion and the shop's common consumables) in `stealRules` in `src/content/specials.ts`. Remove the old `extraLoot` effect if nothing else uses it.
- **Sanctuary**: id `sanctuary`, `kind: 'unique'`, icon `assets/icons/abilities-scaled/holy-star.png`, effect `healOverTime` (the party heals `amount` every 4 s for `duration_s`).
- **Resurrection**: delete it from the catalogue and `SpecialId`, with the special `revive` effect kind and its branch, **if nothing else uses them**. The Revival draught (`elixir.kind: 'revive'`) and the Faith family's revive are separate: keep them.

New icons: pick from `assets/icons/abilities-scaled/` (for example `red-slashes` for Onslaught, `golden-chalice` for Blessed strikes, `bronze-shield` for Bulwark, `bat-moon` for Evasion, `skull` for Hex, `rope-snare` for Cripple), and say which you used.

### Class pools (`classSpecials.ts`)

| Class | Change |
|---|---|
| Barbarian | common Stagger → **Onslaught** |
| Gambler | common Flurry → **Onslaught** |
| Monk | common Ward → **Blessed strikes**; rare Stagger → **Onslaught** |
| Paladin | common Mend → **Blessed strikes** |
| Porter | common Second wind → **Bulwark** |
| Engineer | common Ward → **Bulwark** |
| Curse breaker | common Distraction → **Hex**; rare Ward → **Evasion** |
| Sorcerer | common Dirty trick → **Hex** |
| Necromancer | common Entangle → **Hex** |
| Frost mage | common Entangle → **Cripple** |
| Cleric | rare Resurrection → **Sanctuary** |

Heroes already recruited keep the special they rolled (except Resurrection, §6).

## 4. Descriptions and wording

One rule for every description:

- **Damage is always a percentage of a normal hit:** "400% of a hit", never "×4". "45% of a hit to every enemy". "3 hits at 100% of a hit".
- **Stat changes:** "+15% damage", "40% less damage", "35% slower", "dodges 35% of attacks".
- **Then the timing**, generated from `uses` by one helper in `specials.ts` so the text can't drift from the numbers: "Every 16 s." / heals: "From 10 s in, then every 20 s." / "Once per run." / "After each won fight."

Examples: "Hits every enemy for 45% of a hit. Every 16 s." · "400% of a hit on an enemy below 25% HP. Every 18 s." · "The party takes 45% less damage for 12 s. Every 18 s." Build the effect text from the CSV's numbers too (a template per effect kind), so a CSV change updates it. If specials have a French name table, add the new names.

## 5. The fight screen

- `view()` gains `specialCooldown` (seconds left, 0 when ready) and `specialCooldownTotal` (the full cooldown, or `ready` before the first use) per hero. `specialUses` stays for Feast only. Drop the "N×" badge.
- **While cooling:** a dark sweep over the icon that shrinks as it comes back (clockwise from 12 o'clock), and the whole seconds left in small type in a corner. Disabled.
- **When it comes back:** one short glint on the button (reuse the existing glint effect), no sound.
- Tapping a cooling button explains it with the existing `why` line: "Cleave: ready in 7 s".
- **The inspect panel** (`FightInspect.tsx`, `specialPanel`): replace the "Uses" line with a "Cooldown" line ("Every 16 s", or for heals "From 10 s in, then every 20 s"; "Once per run" for Feast; "After each won fight" for Patch up), and the "Not ready now." status with "Ready in 7 s." (or "Ready at 10 s." before a heal's first use). Remove `usesWhen` once nothing uses it.
- **Auto-aim:** `specialTarget` returns `'enemy'` for every special that hits or debuffs one enemy, new ones included (Onslaught, Steal, Hex, Cripple, and Meteor now that it isn't boss-only), so a tap aims them like Smite. `'fallenAlly'` goes away with Resurrection if nothing else uses it (the Revival draught keeps its own path).
- **Patch up's button** shows its icon, dimmed; holding it opens the inspect panel; tapping says "Patch up: after each won fight". After a won fight, the result shows the heal (the existing `heal` effect on the healed heroes).
- Status icons for the timed buffs and debuffs (§3).
- The new description shows everywhere the special does (inspect panel, hero sheet, recruit card), since it's the same string.

## 6. Saves

The saved state changes (the Cleric's special id, `bonusUses` leaving the run carry). Per `AGENTS.md`, **map, don't reset**: it's small and nothing is lost.

- Bump `SAVE_VERSION` from 11 to **12** and add `migrateV11toV12`, pure, in `src/game/migrations.ts`:
  - Every hero with `special: 'resurrection'`, in the roster, a recruit offer and a saved run's squad, gets `'sanctuary'`.
  - A saved run's `bonusUses` (wherever the carry persists it) is dropped.
- Test it with a v11 save holding a Cleric with Resurrection, in the roster and in a saved run.

## 7. Tests

Update the tests that assume once-per-fight or between-fights uses (`src/game/expeditions/specials.test.ts`, `src/game/fight/fight.test.ts`, `familySpecials.test.ts`, and any using `bonusUses` or `rally3`). Add:

- Cooldowns: blocks a replay until it has passed; a heal can't be played before `ready`; a failed chance still spends it; it resets at the next fight; round mode uses `ceil(seconds / 4)`; Rally 3 and the Arcane affix shorten it multiplicatively without touching `ready`; `cooldownScale` scales both.
- Patch up: not playable in a fight; fires once after each won fight for each conscious holder; not after a lost or fled fight.
- Onslaught stops at the first miss, and lands 5 with sure hits.
- Blessed strikes heals the weakest ally by its share of the hero's direct hits, and stops after its duration.
- Bulwark cuts damage taken and refreshes rather than stacks; Evasion adds dodges; Hex cuts one enemy's damage; Cripple slows one enemy on the clock and does nothing in round mode.
- Vanish dodges power attacks only.
- Steal: gold and consumable rolls (seeded), once per enemy, the loot joins the run.
- Dirty trick in a room fight targets the strongest enemy; Meteor hits a non-boss; Summon's ally leaves after 20 s; Sanctuary heals the party four times.
- The description helper and the effect templates, for each effect kind and `uses` shape, checked against a few full strings.
- The generator: a good CSV round-trips; an unknown id, a missing id and a non-whole round count each fail. The drift test.
- The v11 → v12 migration.

Run only the tests you touched while working, then the whole suite once at the end.

## 8. A quick balance check

Specials will fire two to four times a fight instead of once. This is a **measurement, not a retune**: a difficulty pass over the whole game follows once this lands, so don't change enemies, `cooldownScale` (leave it at 1) or individual specials to hit the targets below; report where they land.

The pace scripts (`npm run pace`, `pace:woods`, `pace:ravine`) don't play specials today, and their roster (`classes` in `scripts/pace/pace.ts`) leaves out the Barbarian and the Druid. Add a `--classes` option so a run can name its three classes, keeping today's roster as the default. Add a policy behind a flag (`--specials`): each hero fires its special as soon as it's ready, except heals, which wait until their target (or the party average, for party heals) is below 60%, and Bulwark, which fires when an enemy starts a wind-up or the party average is below 70%.

Run level 1 and level 3 once each, with and without the flag, and report the same table as `doc/design/per-character-clocks-balance.md`. Then, at level 1 only, compare four parties that differ in one slot, with two damage specials (Flurry and Poison) beside: **Regrowth**, **Bulwark**, **Hex**, and a third damage special (**Cleave**). Report HP lost per room and boss fight length for each. The spreadsheet's "Party check" predicts Regrowth loses the least HP, then Bulwark, with Hex and Cleave close together; say whether the run agrees.

Also run one level 1 room and boss sample with a Barbarian and a Druid in the party. The old targets, for reference: room HP lost about **25–35%** at level 1, boss median **40–60 s** at level 1, no timeouts. Say how far off they are, and what `cooldownScale` would roughly bring them back, without applying it.

## 9. Don'ts

- Don't bring back automatic triggers, except Patch up's after-fight one.
- Don't add attack buffs (a stronger Rally, a haste buff, an "enemy takes more damage" debuff): they are held until speed matters in fights.
- Don't change any special's effect beyond what this prompt names.
- Don't touch the consumables, the Revival draught or the Faith family's revive.
- Don't put numbers or text inline.

## 10. Done means

1. In a room fight, Cleave fires, its button sweeps dark with a countdown, glints when it's back, and fires again.
2. Regrowth and Mend are greyed for their first seconds, then usable. Patch up can't be tapped in a fight and heals the party after each won fight.
3. Onslaught, Blessed strikes, Bulwark, Evasion, Hex and Cripple work, with status icons for the timed ones. Vanish lets spells through. Steal takes gold or a consumable once per enemy.
4. A Cleric rolled with the rare has Sanctuary; an old save's Resurrection Cleric loads with Sanctuary.
5. Every description follows §4.
6. Editing a cooldown in `src/content/specials.csv` and running `npm run content` changes it in the game and in its description; skipping the script fails the tests.
7. Holding a special shows its cooldown and "Ready in N s"; tapping an enemy-aimed new special (Onslaught, Hex) aims it at the focused enemy.
8. Tests green, `doc/design/specials-report.csv` generated, and the pace tables from §8.

Report back with what you built, the files touched, the test count, the pace tables, the party comparison and the Barbarian/Druid sample, your `cooldownScale` estimate, screenshots of a cooling and a ready special button and of a buff and a debuff icon, the icons you picked, and anything you changed from this prompt and why.
