// Prints how the Ravine's fights play for a level 2 trio, for tuning the
// ravineDepths pool's strength factor (content/enemies.ts): base-class trios
// at level 2 in common tier 1 gear, every room of the pool plus the brood
// mother's den at the ravine's endRoom scale (alone and with a burrow spider),
// every hero on Auto. The pool's factor and the den's scale are re-tuned after
// the skill cooldowns land (doc/design/skill-cooldowns-prompt.md).
// Usage: npm run pace:ravine -- [factor ...]
import { baseClasses } from '@/content/roster';
import { classSpecials } from '@/content/classSpecials';
import { dungeonById } from '@/content/dungeons';
import { mobById } from '@/content/enemies';
import { classAffinities } from '@/content/equipment';
import { locationById } from '@/content/locations';
import { fightRules } from '@/content/fight';
import { newHero } from '@/content/heroes';
import { items } from '@/content/items';
import { createFight, outcome, step } from '@/game/fight/fight';
import { makeGearPiece } from '@/game/gear/make';
import { partyMember } from '@/game/team/team';
import type { BossDef, GearDef, HeroClassId, MobDef, Roster } from '@/game/types';

const classes: HeroClassId[] = baseClasses;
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

const ravine = locationById.ravine;
const pool = dungeonById.ravineDepths;
const rooms: { kind: string; enemies: (MobDef | BossDef)[] }[] = [];
for (const e of pool.encounters) if (e.type === 'fight') rooms.push({ kind: 'fight', enemies: e.mobs.flatMap((g) => Array(g.count).fill(mobById[g.mobId])) });
// The X room: the brood mother at the ravine's endRoom scale, alone or with a spider.
// BROOD_SCALE overrides the ravine's endRoom scale, for tuning the den.
const den = mobById.ravineBroodMother;
const denScale = Number(process.env.BROOD_SCALE ?? ravine.endRoom!.scale ?? 1);
const scaled = { ...den, hp: Math.round(den.hp * denScale), damage: Math.round(den.damage * denScale) };
rooms.push({ kind: 'den', enemies: [scaled] });
rooms.push({ kind: 'den+spider', enemies: [scaled, mobById.ravineBurrowSpider] });

const factors = process.argv.slice(2).map(Number);
const BASE = 7.5; // the factor the pool's mobs are baked at (content/enemies.ts)
for (const factor of factors.length > 0 ? factors : [BASE]) {
  // Re-scale the pool's mobs at this factor (tier 1: TIER_SCALE[0] = 1).
  const at = (def: MobDef | BossDef): MobDef | BossDef => ({ ...def, hp: Math.round((def.hp / BASE) * factor), damage: Math.round((def.damage / BASE) * factor) });
  const r = roster(2);
  console.log(`--- ravineDepths factor ${factor} (brood mother at the den's scale: ${scaled.hp} HP / ${scaled.damage}) ---`);
  for (const room of rooms) {
    let wins = 0; let n = 0; let hpLost = 0;
    for (const trio of trios) for (let s = 0; s < 20; s++) {
      const party = trio.map((i) => { const m = partyMember(r, r.heroes[i]); return { member: m, row: 'front' as const, consumableCharges: 1, potionLeft: false }; });
      const enemies = room.enemies.map(at);
      const state = createFight(party, { name: room.kind, enemies, isBoss: false, threats: [], tier: 1 }, `ravine${s}`, undefined, fightRules);
      while (!state.done) step(state);
      const o = outcome(state)!;
      n++;
      if (o.result === 'won') wins++;
      hpLost += party.reduce((sum, p, i) => sum + (p.member.maxHp - o.heroes[i].hp) / p.member.maxHp, 0) / 3;
    }
    console.log(`${room.kind.padEnd(12)} win ${(100 * wins / n).toFixed(0)}%  hp lost ${(100 * hpLost / n).toFixed(0)}%`);
  }
}
