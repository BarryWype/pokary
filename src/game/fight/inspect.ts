import { expeditionRules } from '@/content/dungeons';
import { elementRules } from '@/content/elements';
import { bossClockRules, bossEventRules, isBigHit, windUpNameOf } from '@/content/enemies';
import { fightRules } from '@/content/fight';
import type { RestlessRules } from '@/content/locations';

import { beaterOf, type Element } from '../elements';
import { familyTags } from '../enemies/tags';
import type { EnemyState, World } from '../expeditions/simulate';
import type { BossDef, DamageStat, MobDef, Tag } from '../types';

// What a held enemy token shows: read from its def and the room's rules, never
// from the fight's random streams, so inspecting changes nothing.

/** One thing an enemy does, with the numbers the panel words. */
export type EnemyMove =
  /** A plain hit on one hero. */
  | { kind: 'strike'; damage: number }
  /** Every hit winds up first (brutes, casters): the red rim. */
  | { kind: 'windUp'; name: string; damage: number; seconds: number }
  /** A thrown charge: winds up, lands on every hero for `share`; downed mid-fuse, it hits its own side for `ownShare`. */
  | { kind: 'blast'; name: string; share: number; ownShare: number; seconds: number }
  /** A boss that hits every hero for `share` of its damage after a wind-up. */
  | { kind: 'sweep'; name: string; share: number; seconds: number }
  /** A boss that hits harder and hastes below half HP. */
  | { kind: 'enrage'; multiplier: number; haste: number }
  /** A boss that roars once below `atHpShare`: every hero's gauge restarts. */
  | { kind: 'roar'; atHpShare: number }
  /** The Hollow Sexton's Toll: raises every mound, may summon. */
  | { kind: 'toll'; atHpShares: readonly number[]; summon: string }
  /** The Blastmaster lights every fuse, may summon a sapper. */
  | { kind: 'lightFuses'; atHpShares: readonly number[]; summon: string }
  /** A boss's allies act faster while it stands. */
  | { kind: 'aura'; haste: number }
  /** Rises from its mound once fallen, unless finished by fire or faith. */
  | { kind: 'restless'; seconds: number; hpShare: number; times: number };

export type EnemyInfo = {
  /** Its families, the main one first (no element). */
  families: Tag[];
  element: Element | null;
  /** Hit damage before the hero's defence. */
  damage: number;
  damageType: DamageStat;
  /** The share of a Power hit its armour blocks now (a shred lowers it), and of a Magic hit; null when unarmoured. */
  armour: { power: number; magic: number } | null;
  /** Melee enemies reach only the front row while anyone stands there. */
  reachesBack: boolean;
  /** Weapons of this element deal `strong` × to it; of `resists`, `weak` ×. */
  weakTo: { element: Element; multiplier: number } | null;
  resists: { element: Element; multiplier: number } | null;
  /** Its hits on a hero with no protection from its element. */
  unprotectedMultiplier: number | null;
  moves: EnemyMove[];
};

/** The live enemy at `index` in the room, or null. */
export function enemyAt(world: World, index: number): EnemyState | null {
  return world.live()?.enemies[index] ?? null;
}

/** Whether the room's restless rules raise this enemy again when it falls. */
export const isRestless = (def: MobDef | BossDef, restless?: RestlessRules) =>
  !!restless && def.tags.includes(restless.tag) && !def.tags.some((tag) => restless.except.includes(tag));

/** What the panel shows of an enemy: its stats as they stand in this fight, its moves, and its elemental matchup. */
export function enemyInfo(
  def: MobDef | BossDef,
  opts: { isBoss: boolean; armourLeft?: number; restless?: RestlessRules } = { isBoss: false },
): EnemyInfo {
  const boss = opts.isBoss || 'effect' in def ? (def as BossDef) : null;
  const seconds = fightRules.clock.windUpSeconds;
  const moves: EnemyMove[] = [];
  if (def.blast) moves.push({ kind: 'blast', name: windUpNameOf(def), share: def.blast.share, ownShare: def.blast.ownShare, seconds });
  else if (boss?.effect === 'sweep') moves.push({ kind: 'sweep', name: windUpNameOf(def, true), share: expeditionRules.sweepShare, seconds });
  else if (!boss && isBigHit(def)) moves.push({ kind: 'windUp', name: windUpNameOf(def), damage: def.damage, seconds });
  else moves.push({ kind: 'strike', damage: def.damage });
  if (boss?.effect === 'enrage') moves.push({ kind: 'enrage', multiplier: expeditionRules.enrageMultiplier, haste: bossClockRules.enrageHaste });
  if (boss && bossClockRules.roar.bosses.includes(def.id)) moves.push({ kind: 'roar', atHpShare: bossClockRules.roar.atHpShare });
  const event = boss ? bossEventRules[def.id as keyof typeof bossEventRules] : undefined;
  if (event) moves.push({ kind: event.kind, atHpShares: event.atHpShares, summon: event.summon });
  if (boss) moves.push({ kind: 'aura', haste: bossClockRules.auraHaste });
  if (opts.restless && isRestless(def, opts.restless))
    moves.push({ kind: 'restless', seconds: opts.restless.delaySeconds, hpShare: opts.restless.hpShare, times: opts.restless.times });

  const armour = def.armour ? def.armour * (opts.armourLeft ?? 1) : 0;
  const element = def.element ?? null;
  return {
    families: familyTags(def),
    element,
    damage: def.damage,
    damageType: def.damageType,
    armour: armour > 0 ? { power: armour, magic: armour * expeditionRules.magicArmourShare } : null,
    reachesBack: !!def.reachesBack,
    weakTo: element ? { element: beaterOf(element), multiplier: elementRules.strongMultiplier } : null,
    resists: element ? { element: elementRules.beats[element], multiplier: elementRules.weakMultiplier } : null,
    unprotectedMultiplier: element ? elementRules.unprotectedMultiplier : null,
    moves,
  };
}
