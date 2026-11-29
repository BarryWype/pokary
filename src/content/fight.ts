import { expeditionRules } from './dungeons';

/** Rows of the formation (see game/fight/). */
export const formationRules = {
  /** A back-row hero is this likely to be picked by an enemy, against 1 in the front row. */
  backRowWeight: 0.35,
  /** Melee hits from the back row deal this share; ranged and magic hits are unaffected. */
  backRowMelee: 0.6,
};

/** A room fight's rules: PQ's expedition rules, shorter fights. */
export const fightRules = {
  ...expeditionRules,
  /** A fight still going after this many rounds is lost: the party falls back to the room it came from. */
  maxRounds: 25,
  /**
   * Enemy HP and damage against PQ's, so fights last 4–8 rounds and a party
   * lives through several. Measured on tier 1 rooms with level 1 parties of the
   * base classes in common tier 1 gear: 4–9 rounds (median 6), about a third
   * of the party's HP lost per fight.
   */
  enemyHpScale: 1.4,
  enemyDamageScale: 0.3,
  /** Bosses (and mini-bosses) on top of that: a median of 13 rounds at level 1, 10 at level 3. */
  bossHpScale: 1.3,
  bossDamageScale: 0.55,
  /** Charges a hero's consumable slot holds: healing potions, every other consumable. */
  consumableCharges: { potion: 2, other: 1 },
  /** One round's length on the fight screen, in ms, at 1x — slow enough to follow each round (a first fight runs ~10s+). */
  roundMs: 2500,
};

export type FightRules = typeof fightRules;
