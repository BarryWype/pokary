@AGENTS.md

# Claude context: Pocket Mercenaries

AGENTS.md above holds the code rules (Expo docs, checks, saves, game rules, text and emoji). This file adds the project context a fresh session needs.

## The game

A portrait mobile roguelike dungeon crawler and semi-auto-battler, offline only. A squad of 3 heroes explores a location room by room on a map. Fights run on their own on a fight clock; the player steps in with each hero's special and consumable, a focus target and the formation (front row takes melee hits). Loot comes home to the guild hall / village (tavern recruits, Odda's kitchen and hot meals, Tamsin's workshop, Marrow's shop cart).

The story is **Act I**, delivered as story cards (`src/content/story.ts`, rules in `src/game/story.ts`), some voiced:
- **Part 1**: the escape, the cellar, the Goblin Trail, Odda.
- **Part 2**: the Hunting Woods, Odda's larder, recruits, hot meals, Tamsin (escort ally in fights) and the workshop.
- **Part 3**: the Ravine, Marrow, the shop, the empty shop spot and Marrow's cart.

Phase plans: `doc/plan.md` (phase 1), `doc/phase2.md`. Backlog of unscheduled ideas: `doc/TODO.md`.

## Stack

Expo SDK 58, React Native 0.88, React 19.3, TypeScript 6, Expo Router, Zustand persisted to AsyncStorage, Reanimated 4, expo-audio, seedrandom, Jest 30 (`@swc/jest` + `jest-expo`). Node 24 (`.nvmrc`). Pixel effects come from the `pixelfx` dev dependency, baked by `npm run fx:bake` into `src/content/fx.generated.ts`. The combat/content layer was ported from Pocket Quartermaster (`../pocket-quartermaster`, never edit it).

## Layout

```
src/app/            Screens (Expo Router): index (village), location, squad, hero, inventory,
                    shop, dishes, menu, dev-fx; run/ map, room, fight, summary
src/game/           Pure rules, no React. Subfolders: dungeon, enemies, equipment, expeditions
                    (simulate.ts = the fight world), families, fight (fight, formation, speed,
                    inspect, ally), gear, generation, roster, taverns, team, threats, village.
                    migrations.ts = save migrations; story.ts; profile.ts
src/content/        Data and tuning: heroes, specials, classSpecials, enemies, dungeons, locations,
                    fight, items, affixes, families, shop, village, dishes, story, ui, fx
src/store/          gameStore.ts (Zustand, persisted SaveData + version)
src/components/     Shared UI (HeroCard, HeroDetails, FightInspect, StoryCard, BronzeFrame,
                    InventoryGrid, IconLabel...), fx/, village/ (TavernPanel, VillageFrieze...)
src/__tests__/      Screen/integration tests (app project)
assets/             audio/narration (voice clips .m4a), fonts, fx, icons, images, textures
scripts/pace/       Fight pacing sims: npm run pace | pace:woods | pace:ravine | pace:act-one (whole runs, every location, all base-class trios)
scripts/fx/         pixelfx bake
doc/                Design docs and art sources (below)
```

## Build, run, test

```bash
npm install
npx expo start          # Expo Go works (no own native modules); android/ is generated, don't hand-edit
npm test                # logic + app Jest projects, ~930 tests, all passing
npm run test:changed    # while working
npm run typecheck
npm run lint
```

Logic tests live beside the code in `src/game` and `src/content`; app tests in `src/__tests__`, `src/components`, `src/store`. Run all three checks before a commit.

## Git and commits

- Work on `main` unless told to branch. Feature work has used branches like `act-one-3` merged into main.
- **One commit at a time. Never run commits in parallel on main** (parallel sessions caused `.git/index.lock` collisions before). If a lock file appears, check no other git process is running before removing it.
- Commit only the files of your change; no drive-by edits.
- **Don't push unless asked.**
- Commit subjects are short and plain, often prefixed by area: `Story:`, `Map:`, `Voice:`, `Design:`, `Act I, part N:` (citing the prompt doc they implement).
- Never edit `../pocket-quartermaster`.

## Design docs

In the repo, `doc/`:
- `doc/design/`: implementation prompts and specs: `act-one-part-1/2/3-prompt.md`, `act-one-part-2-fixes-prompt.md`, `act-one-part-3-shop-cart-prompt.md`, `early-game-progression.md`, `new-dungeons.md` + `new-dungeons-prompt.md`, `skill-cooldowns-prompt.md` (+ `-balance.xlsx`, `-specials.csv`), `per-character-clocks*.md`, `workshop-and-shop-prompt.md`, `dishwashing-prompt.md`, `intro-narration-prompt.md`, `equipment-redesign/`.
- `doc/act-one/`: Act I art sources (`source/*-art.js`, `export-*.mjs`), exported assets, `voice-lines/`.
- `doc/dungeons/`, `doc/guild-hall/`: art sources, mockups and the guild hall / bottom nav prompts.

The project's shared files (outside the repo) keep the originals under `pocket-mercenaries/`: `design/` (the same act-one, new-dungeons, skill-cooldowns, per-character-clocks prompts), `guild-hall/`, `equipment-redesign/`, `pixelfx/` (assessment + implementation prompt), `shop-cart/`. When a prompt is implemented, the repo copy in `doc/` is the one to cite.

## Voice lines

Story cards can carry a voice clip. Workflow (details and the card/line tables: `doc/act-one/voice-lines/README.md`):

```bash
cd ~/chatterbox-game
source venv/bin/activate
python speak.py "<text or path to a .txt script>" --voice <name> [--out DIR]
```

- `--voice <name>` reads `reference/reference_<name>.wav`. Voices: `captain`, `hero_male`, `hero_female`, `odda`, `tamsin`, `marrow`.
- A script file is one line per card, in card order (`doc/act-one/voice-lines/<voice>.txt`). WAVs land in `audio/` as `line_NNN_<voice>_<timestamp>.wav` unless `--out` is given.
- Convert to the game format (AAC mono 24 kHz ~64 kbps):
  `ffmpeg -y -i <wav> -ac 1 -ar 24000 -c:a aac -b:a 64k assets/audio/narration/<card_id>.m4a`
  (card id with `_` for `-`; Android resource names).
- Wire it in `src/content/story.ts`: `voice: require('../../assets/audio/narration/<file>.m4a') as AudioSource`. A card with `voiceName` and no `voice` shows text only. `escape-2` picks `_f`/`_m` from the leader's name.
- Update the README tables when you record or wire a line.

## Recent systems

- **Hold-to-inspect in combat** (`src/game/fight/inspect.ts`, `src/components/FightInspect.tsx`): holding a special, consumable, hero or enemy opens a read-only panel; the fight clock waits and resumes at its prior pause/speed. Enemy panel shows HP, pace, intent, attacks/boss moves, reach, armour, elemental matchup.
- **Auto-targeting abilities**: specials and revives fire on tap at the party's target (focus, else the front-most enemy) or a fallen hero; there is no pick step any more.
- **Recruit hero sheet**: tapping a tavern recruit opens `HeroDetails` (stats, special, trait, gear) with Hire/Cancel; the same sheet is shared with hero screens.
- **Cooldown skills**: specified in `doc/design/skill-cooldowns-prompt.md` (specials on fight-clock cooldowns, numbers in a specials CSV, Resurrection replaced by a party heal, a save migration). **Not yet in code**: specials are still once per fight (`ownUseLeft` / `usesLeft` in `src/game/expeditions/simulate.ts`). Check `git log` before assuming either way.
- **Endless woods** (`doc/design/endless-woods.md`): the Hunting Woods have no boss; stretch after stretch (`goDeeper`, the campfire) with fights by depth band (`location.endless`), gear capped at uncommon, a first-run Wild gift, the captain's family tips.
- Also live: per-hero speed clocks (`src/game/fight/speed.ts`), formation rows, Tamsin as an ally (`fight/ally.ts`), Collapsed Mine rules, pixel effects, story-card narration with a mute button.
