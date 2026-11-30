// Prints how long tier 1 room fights last and what they cost, for tuning the
// fight scales in content/fight.ts: base-class trios at levels 1 and 3, in
// common tier 1 gear with a healing potion each, every hero on Auto.
// Clock mode: reports fight length in seconds and how unevenly actions are
// shared between the classes (max share / fair share, 1.5 is the design limit).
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

const classes: HeroClassId[] = ['warrior', 'ranger', 'fireMage', 'cleric', 'thief', 'scholar'];
type Affinities = Record<string, string>;
const weaponFor = (c: HeroClassId) => items.find((i): i is GearDef => i.slot === 'weapon' && i.tier === 1 && !!i.gearType && (classAffinities[c] as Affinities)[i.gearType] === 'favoured')!;
const armourFor = (c: HeroClassId) => items.find((i): i is GearDef => i.slot === 'armor' && i.tier === 1 && !!i.gearType && (classAffinities[c] as Affinities)[i.gearType] !== 'unfit')!;
function roster(level: number): Roster {
  return {
    heroes: classes.map((c, i) => ({ ...newHero(`h${i}`, c, c, '', level, classSpecials[c].common[0]), equipment: { weapon: `w${i}`, armor: `a${i}`, helmet: null, offhand: null, consumable: 'healingPotion' } })),
    gear: classes.flatMap((c, i) => [makeGearPiece(`w${i}`, weaponFor(c).id, 'common', undefined, { roll: 10.5 }), makeGearPiece(`a${i}`, armourFor(c).id, 'common', undefined, { roll: 10.5 })]),
  };
}
const trios = [[0, 1, 2], [0, 3, 4], [1, 3, 5], [0, 2, 3], [2, 4, 5]];
// npm run pace -- [enemyHp enemyDamage bossHp bossDamage]: the scales to try (default: content/fight.ts).
const [enemyHpScale, enemyDamageScale, bossHpScale, bossDamageScale] = [2, 3, 4, 5].map((i, k) =>
  Number(process.argv[i] ?? [fightRules.enemyHpScale, fightRules.enemyDamageScale, fightRules.bossHpScale, fightRules.bossDamageScale][k]),
);
const rules = { ...fightRules, enemyHpScale, enemyDamageScale, bossHpScale, bossDamageScale };
const rooms: { kind: string; enemies: (MobDef | BossDef)[]; isBoss: boolean }[] = [];
for (const d of dungeons) {
  for (const e of d.encounters) if (e.type === 'fight') rooms.push({ kind: 'fight', enemies: e.mobs.flatMap((g) => Array(g.count).fill(mobById[g.mobId])), isBoss: false });
  rooms.push({ kind: 'boss', enemies: [d.boss], isBoss: true });
}
const pct = (sorted: number[], p: number) => sorted[Math.floor(p * (sorted.length - 1))];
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
        const { events } = step(state);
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
