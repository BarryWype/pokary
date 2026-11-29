/**
 * What the store between runs sells, by item id, in banked gold. The lockpick
 * is a pseudo-item: it opens side doors during a run.
 */
export const shopPrices: Record<string, number> = {
  lockpick: 10,
  healingPotion: 15,
  standardHealingPotion: 30,
  greaterHealingPotion: 50,
  strengthDraught: 20,
  arcaneTonic: 20,
  ironskinBrew: 20,
  nullrootTincture: 20,
  quicksilver: 20,
  firebomb: 25,
  smokeBomb: 25,
  emberOil: 15,
  tideOil: 15,
  stormOil: 15,
  stoneOil: 15,
  thornOil: 15,
  viperOil: 20,
  revivalDraught: 40,
};
