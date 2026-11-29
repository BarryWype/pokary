// Fitted in Pocket Quartermaster by its `npm run sim:fit`.

/**
 * Strength factors, fitted to the reference roster's win-odds targets (see
 * src/game/sim/difficultyOdds.ts and the fitting script scripts/sim/fitDifficulty.ts).
 */

/** Chain dungeons' S keys (src/content/enemies.ts), plus the tier bosses' keys. */
export const dungeonFactors: Record<string, number> = {
  ratCellar: 5.02,
  spiderBurrow: 6.78,
  oldGraveyard: 5.63,
  goblinWarren: 7.09,
  smugglersCove: 6.53,
  millRuins: 7.5,
  sunkenFord: 2.61,
  boarThicket: 5.2,
  wolfDen: 8.1,
  trollBridge: 5.51,
  watchtower: 6.62,
  barrowMounds: 5.79,
  dwarfhold: 5,
  stormRidge: 3.72,
  witchMarsh: 4.89,
  fungalGrotto: 5.6,
  cinderHollow: 4.76,
  hauntedMine: 5.32,
  clockworkVault: 4.38,
  thunderPlateau: 3.19,
  harpyCliffs: 7.68,
  frozenLake: 4.69,
  orcWarcamp: 5.23,
  boneField: 6.22,
  stormIsle: 3.12,
  abyssalDepths: 2.91,
  ashenCitadel: 3.27,
  titanRuins: 3.6,
  wyvernPeaks: 6.27,
  ossuary: 6.45,
  banditStockadeBoss: 5.08,
  ogreQuarry: 4.07,
  drownedCrypt: 3.2,
  giantsHall: 4.12,
  dragonLairBoss: 3.48,
};
