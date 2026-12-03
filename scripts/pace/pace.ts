// Prints how long tier 1 room fights last and what they cost, for tuning the
// fight scales in content/fight.ts: base-class trios at levels 1 and 3, in
// common tier 1 gear with a healing potion each, every hero on Auto.
// Clock mode: reports fight length in seconds and how unevenly actions are
// shared between the classes (max share / fair share, 1.5 is the design limit).
import { baseClasses } from '@/content/roster';
import { classSpecials } from '@/content/classSpecials';
import { dungeons } from '@/content/dungeons';
import { mobById } from '@/content/enemies';
import { classAffinities } from '@/content/equipment';
import { fightRules } from '@/content/fight';
import { newHero } from '@/content/heroes';
import { items } from '@/content/items';
import { createFight, outcome, step } from '@/game/fight/fight';
import { makeGearPiece } from '@/game/gear/make';
import { partyMember } from '@/game/team/team';
import type { BossDef, GearDef, HeroClassId, MobDef, Roster } from '@/game/types';

// --classes=warrior,ranger,fireMage: the classes to draw trios from (default: the eight base classes, content/roster.ts).
// --specials: each hero fires its special as soon as it is ready, except heals, which wait until their target
// (the party average for party heals) is below 60%, and Bulwark, which fires on an enemy wind-up or below 70%.
const arg = (name: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const classes: HeroClassId[] = (arg('classes')?.split(',') ?? baseClasses) as HeroClassId[];
const playSpecials = process.argv.includes('--specials');
const HEALS = new Set(['mend', 'regrowth', 'secondWind', 'sanctuary', 'patchUp', 'feast']);
/** The special policy: fire when ready, with heals and Bulwark waiting for their moment. */
function specialActions(state: ReturnType<typeof createFight>): { kind: 'special'; heroId: string }[] {
  const live = state.world.live();
  if (!live) return [];
  const v = state.world.heroes.map((h) => ({ hp: h.hp, maxHp: h.member.maxHp, out: h.out }));
  const avg = v.filter((h) => !h.out).reduce((s, h) => s + h.hp / h.maxHp, 0) / Math.max(1, v.filter((h) => !h.out).length);
  const weakest = Math.min(...v.filter((h) => !h.out).map((h) => h.hp / h.maxHp), 1);
  const windingUp = live.enemies.some((e) => e.windUp !== null && e.hp > 0);
  return state.world.heroes
    .filter((h) => live.playable(h))
    .map((h) => {
      const id = h.member.special;
      if (id && HEALS.has(id)) {
        const partyHeal = id === 'regrowth' || id === 'sanctuary' || id === 'patchUp' || id === 'feast';
        if ((partyHeal ? avg : weakest) >= 0.6) return null;
      }
      if (id === 'bulwark' && !windingUp && avg >= 0.7) return null;
      return { kind: 'special' as const, heroId: h.member.heroId };
    })
    .filter((a): a is { kind: 'special'; heroId: string } => a !== null);
}
type Affinities = Record<string, string>;
const weaponFor = (c: HeroClassId) => items.find((i): i is GearDef => i.slot === 'weapon' && i.tier === 1 && !!i.gearType && (classAffinities[c] as Affinities)[i.gearType] === 'favoured')!;
const armourFor = (c: HeroClassId) => items.find((i): i is GearDef => i.slot === 'armor' && i.tier === 1 && !!i.gearType && (classAffinities[c] as Affinities)[i.gearType] !== 'unfit')!;
function roster(level: number): Roster {
  return {
    heroes: classes.map((c, i) => ({ ...newHero(`h${i}`, c, c, '', level, classSpecials[c].common[0]), equipment: { weapon: `w${i}`, armor: `a${i}`, helmet: null, offhand: null, consumable: 'healingPotion' } })),
    gear: classes.flatMap((c, i) => [makeGearPiece(`w${i}`, weaponFor(c).id, 'common', undefined, { roll: 10.5 }), makeGearPiece(`a${i}`, armourFor(c).id, 'common', undefined, { roll: 10.5 })]),
  };
}
// Every trio of the classes (56 for the eight base classes).
const trios: number[][] = [];
for (let a = 0; a < classes.length; a++) for (let b = a + 1; b < classes.length; b++) for (let c = b + 1; c < classes.length; c++) trios.push([a, b, c]);
// npm run pace -- [enemyHp enemyDamage bossHp bossDamage]: the scales to try (default: content/fight.ts).
const [enemyHpScale, enemyDamageScale, bossHpScale, bossDamageScale] = [2, 3, 4, 5].map((i, k) => {
  const raw = process.argv[i] ?? String([fightRules.enemyHpScale, fightRules.enemyDamageScale, fightRules.bossHpScale, fightRules.bossDamageScale][k]);
  const n = Number(raw);
  return Number.isFinite(n) ? n : [fightRules.enemyHpScale, fightRules.enemyDamageScale, fightRules.bossHpScale, fightRules.bossDamageScale][k];
});
const rules = { ...fightRules, enemyHpScale, enemyDamageScale, bossHpScale, bossDamageScale };
const rooms: { kind: string; enemies: (MobDef | BossDef)[]; isBoss: boolean }[] = [];
for (const d of dungeons) {
  for (const e of d.encounters) if (e.type === 'fight') rooms.push({ kind: 'fight', enemies: e.mobs.flatMap((g) => Array(g.count).fill(mobById[g.mobId])), isBoss: false });
  rooms.push({ kind: 'boss', enemies: [d.boss], isBoss: true });
}
const pct = (sorted: number[], p: number) => (sorted.length > 0 ? sorted[Math.floor(p * (sorted.length - 1))] : 0);
for (const level of [1, 3, 5]) {
  const r = roster(level);
  for (const kind of ['fight', 'boss']) {
    const seconds: number[] = []; const shares: number[] = []; let wins = 0; let deaths = 0; let timeouts = 0; let n = 0; let hpLost = 0;
    for (const room of rooms.filter((x) => x.kind === kind)) for (const trio of trios) for (let s = 0; s < 20; s++) {
      const party = trio.map((i) => { const m = partyMember(r, r.heroes[i]); return { member: m, row: 'front' as const, auto: true, consumableCharges: 1, potionLeft: false }; });
      const state = createFight(party, { name: 'x', enemies: room.enemies, isBoss: room.isBoss, threats: [], tier: 1 }, `pace${s}`, undefined, rules);
      // Count acts, not hits: a gauge that wraps (drops by more than half) is one action, so multi-hit specials don't inflate a class's share.
      const actions = [0, 0, 0];
      let prev = state.world.heroes.map((h) => h.gauge);
      while (!state.done) {
        const { events } = step(state, playSpecials ? specialActions(state) : []);
        const now = state.world.heroes.map((h) => h.gauge);
        now.forEach((g, i) => { if (prev[i] - g > 0.5) actions[i]++; });
        for (const e of events) if (e.kind === 'consumable') actions[e.hero]++;
        prev = now;
      }
      const o = outcome(state)!;
      n++;
      if (o.result === 'lost') deaths++;
      else if (o.result !== 'won') timeouts++;
      if (o.result === 'won') {
        wins++;
        seconds.push((o.ticks * fightRules.tickMs) / 1000);
        const total = actions.reduce((a, b) => a + b, 0);
        if (total > 0) shares.push(Math.max(...actions.map((a) => (a / total) * 3)));
      }
      hpLost += party.reduce((sum, p, i) => sum + (p.member.maxHp - o.heroes[i].hp) / p.member.maxHp, 0) / 3;
    }
    seconds.sort((a, b) => a - b); shares.sort((a, b) => a - b);
    console.log(`L${level} ${kind}: win ${(100 * wins / n).toFixed(0)}% (lost ${(100 * deaths / n).toFixed(0)}%, timed out ${(100 * timeouts / n).toFixed(0)}%)  won in seconds p10 ${pct(seconds, 0.1).toFixed(0)} p50 ${pct(seconds, 0.5).toFixed(0)} p90 ${pct(seconds, 0.9).toFixed(0)}  hp lost ${(100 * hpLost / n).toFixed(0)}%  max action share x${pct(shares, 0.5).toFixed(2)} p90 x${pct(shares, 0.9).toFixed(2)}`);
  }
}
