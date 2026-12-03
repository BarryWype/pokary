// Prints how the Hunting Woods' fights play for a level 1 squad, for tuning
// the forestEdge pool's strength factor (content/enemies.ts): base-class
// trios at level 1 in common tier 1 gear, every fight of every depth band of
// the endless woods plus old one-eye the elite, from full HP, every hero on Auto.
// Whole runs, stretch after stretch: npm run pace:act-one -- --locations=huntingWoods.
// Usage: npm run pace:woods -- [factor ...]
import { baseClasses } from '@/content/roster';
import { classSpecials } from '@/content/classSpecials';
import { mobById } from '@/content/enemies';
import { classAffinities } from '@/content/equipment';
import { locationById } from '@/content/locations';
import { storyRules } from '@/content/story';
import { fightRules } from '@/content/fight';
import { newHero } from '@/content/heroes';
import { items } from '@/content/items';
import { allyMember } from '@/game/fight/ally';
import { createFight, outcome, step, type FightHero } from '@/game/fight/fight';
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

const woods = locationById.huntingWoods;
const endless = woods.endless!;
const rooms: { kind: string; enemies: (MobDef | BossDef)[]; isBoss: boolean }[] = [];
// Each band's fights from full HP (the endless woods, doc/design/endless-woods.md; whole runs: npm run pace:act-one).
endless.bands.forEach((band, i) => {
  for (const e of band) rooms.push({ kind: `band ${i}`, enemies: e.mobs.flatMap((g) => Array(g.count).fill(mobById[g.mobId])), isBoss: false });
});
// The roaming elite: old one-eye and a pup.
rooms.push({ kind: 'elite', enemies: endless.elite.enemies.map((id) => mobById[id]), isBoss: false });

const factors = process.argv.slice(2).map(Number);
const BASE = 4.5; // the factor the pool's mobs are baked at (content/enemies.ts)
for (const factor of factors.length > 0 ? factors : [BASE]) {
  // Re-scale the pool's mobs at this factor (tier 1: TIER_SCALE[0] = 1).
const at = (def: MobDef | BossDef): MobDef | BossDef => ({ ...def, hp: Math.round((def.hp / BASE) * factor), damage: Math.round((def.damage / BASE) * factor) });
  const r = roster(1);
  console.log(`--- forestEdge factor ${factor}: each band's fights and the elite from full HP ---`);
  for (const room of rooms) {
    let wins = 0; let n = 0; let hpLost = 0;
    for (const trio of trios) for (let s = 0; s < 20; s++) {
      const party = trio.map((i) => { const m = partyMember(r, r.heroes[i]); return { member: m, row: 'front' as const, consumableCharges: 1, potionLeft: false }; });
      const enemies = room.enemies.map(at);
      const state = createFight(party, { name: room.kind, enemies, isBoss: false, threats: [], tier: 1 }, `woods${s}`, undefined, fightRules);
      while (!state.done) step(state);
      const o = outcome(state)!;
      n++;
      if (o.result === 'won') wins++;
      hpLost += party.reduce((sum, p, i) => sum + (p.member.maxHp - o.heroes[i].hp) / p.member.maxHp, 0) / 3;
    }
    console.log(`${room.kind.padEnd(8)} win ${(100 * wins / n).toFixed(0)}%  hp lost ${(100 * hpLost / n).toFixed(0)}%`);
  }
  // Tamsin's protect fight (act-one-part-2-fixes §2): the fixed wolves plus the ally; how often is he standing at the end?
  let tWins = 0; let tStanding = 0; let tN = 0;
  // TAM_HP / TAM_WEIGHT override storyRules, for tuning.
  const tamHp = Number(process.env.TAM_HP ?? storyRules.tamsinHp);
  const tamWeight = Number(process.env.TAM_WEIGHT ?? storyRules.tamsinTargetWeight);
  for (const trio of trios) for (let s = 0; s < 20; s++) {
    const party: FightHero[] = trio.map((i) => { const m = partyMember(r, r.heroes[i]); return { member: m, row: 'front' as const, consumableCharges: 1, potionLeft: false }; });
    party.push({ member: allyMember('tamsin', 'Tamsin', tamHp, tamWeight), row: 'back' as const, consumableCharges: 0, potionLeft: false });
    const enemies = storyRules.tamsinEnemies.map((id) => at(mobById[id]));
    const state = createFight(party, { name: 'tamsin', enemies, isBoss: false, threats: [], tier: 1 }, `tamsin${s}`, undefined, fightRules);
    while (!state.done) step(state);
    const o = outcome(state)!;
    tN++;
    if (o.result === 'won') tWins++;
    const ally = o.heroes.find((h) => h.heroId === 'tamsin');
    if (ally && !ally.out && ally.hp > 0) tStanding++;
  }
  console.log(`tamsin   win ${(100 * tWins / tN).toFixed(0)}%  ally standing ${(100 * tStanding / tN).toFixed(0)}%  (tamsinHp ${tamHp}, weight ${tamWeight})`);
}
