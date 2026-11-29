# Pocket Mercenaries

A roguelike dungeon crawler and semi-auto-battler for phones (portrait). A squad of 3 heroes explores a location room by room. Fights run on their own in real time; the player steps in with each hero's special and consumable, a focus target and the formation. Loot comes home to the guild hall.

Offline only: no account, no server. The combat and content layer comes from [Pocket Quartermaster](../pocket-quartermaster).

The phase 1 plan is in [doc/plan.md](doc/plan.md).

## Develop

Node 24 (`nvm use`), then:

```bash
npm install
```

```bash
npx expo start
```

The app has no native modules of its own, so it runs in Expo Go.

## Checks

```bash
npm test
```

```bash
npm run typecheck
```

```bash
npm run lint
```

## Tuning

`npm run pace` prints how long tier 1 room fights last and what they cost, for the fight scales in `src/content/fight.ts`. Pass other scales to try them: `npm run pace -- 1.4 0.3 1.3 0.55` (enemy HP, enemy damage, boss HP, boss damage).

## Structure

```
src/
  app/          Screens (Expo Router)
  game/         Pure game rules, no React or Expo, unit-tested
  content/      Game data and tuning numbers
  store/        Zustand store persisted to AsyncStorage
  components/   Shared UI
```
