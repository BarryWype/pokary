import { expeditionRules } from './dungeons';

/** Rows of the formation (see game/fight/). */
export const formationRules = {
  /**
   * A back-row hero's target weight against an enemy that reaches the back row,
   * against 1 in the front row. Melee enemies never reach the back row while
   * the front row stands (see simulate.ts).
   */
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
   * Enemy HP and damage against PQ's. Measured on the clock (scripts/pace,
   * tier 1 rooms, level 1 parties of the base classes in common tier 1 gear):
   * fights run 22–46 s (median 29), about a third of the party's HP lost per
   * fight; bosses 31–81 s (median 49), none running out the clock
   * (doc/design/per-character-clocks-balance.md).
   */
  enemyHpScale: 1.35,
  enemyDamageScale: 0.15,
  /** Bosses (and mini-bosses) on top of that: at 1.25 a quarter of level 1 boss fights ran out the 100 s clock. */
  bossHpScale: 0.85,
  bossDamageScale: 0.32,
  /** Charges a hero's consumable slot holds: healing potions, every other consumable. */
  consumableCharges: { potion: 2, other: 1 },
  /** One tick's length on the fight screen, in ms, at 1x. The clock advances one tick at a time (doc/design/per-character-clocks.md). */
  tickMs: 100,
  /** A clock-mode fight still going after this many seconds is lost: the party falls back. */
  maxSeconds: 100,
  /** The clock: action time from Speed, `base + factor × 2^(−(S − ref) / per)` seconds, then haste/slow and the final clamp per side. */
  clock: {
    base: 2.5,
    factor: 1.5,
    ref: 6,
    per: 5,
    /**
     * Final action-time clamp, in seconds, applied after haste and slow:
     * heroes 2.75–5.5, enemies 2.0–7.0. The hero clamp keeps every class
     * within 1.5× its fair share of actions (one fast hero against two slow
     * ones tops out at exactly 1.5×).
     */
    heroClamp: [2.75, 5.5] as [number, number],
    enemyClamp: [2.0, 7.0] as [number, number],
    /** Each haste/slow multiplier is clamped to this range before they multiply. */
    hasteClamp: [0.5, 1.6] as [number, number],
    /** A big enemy hit telegraphs this long before it lands (clock mode), in seconds. */
    windUpSeconds: 1.5,
    /** A knockback during a wind-up delays the blow by this many seconds. */
    windUpDelaySeconds: 0.5,
    /** Haste: fill multiplier for this many seconds. */
    haste: { mult: 1.3, seconds: 8 },
    /** Slow / chill: fill multiplier for this many seconds. */
    slow: { mult: 0.7, seconds: 8 },
    /** Freeze: the gauge pauses this many seconds. */
    freezeSeconds: 2,
    /** Rouse: every ally's gauge gains this share at once. */
    rousePct: 0.25,
    /** Knockback: the target's gauge loses this share at once. */
    knockbackPct: 0.3,
    /** A water hit chills the target with this chance. */
    chillChance: 0.25,
    /** Quicksilver's haste for the rest of the fight. */
    quicksilverHaste: 1.25,
    /** While underwater (a water dungeon), the party's fill is multiplied by this. */
    underwaterSlow: 0.8,
    /** The Stagger keyword knocks the target's gauge back by this share. */
    staggerKnockback: 0.5,
    /**
     * Gauges at the start of a fight: Reach, Volley 1 and Watch 3 strike
     * first (strong Reach carries the rest into the next fill); Watch 1 and Far
     * sight are partial head starts; a turned ambush (Watch 2) starts the party
     * halfway and an ambush (Darkness missed) starts the enemies full.
     */
    headStart: { firstStrike: 1, strongReach: 1.3, watch: 0.4, farSight: 0.3, turnedAmbush: 0.5, ambush: 1 },
  },
  /** One round, in ms, for effects that count rounds (1 round = 4 s in clock mode). */
  roundMs: 4000,
};

export type FightRules = typeof fightRules;
