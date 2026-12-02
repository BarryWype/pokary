import { expeditionRules } from '@/content/dungeons';
import { elementRules } from '@/content/elements';
import { blastRules, bossById, bossClockRules, mobById } from '@/content/enemies';
import { fightRules } from '@/content/fight';
import type { RestlessRules } from '@/content/locations';

import { member } from '../expeditions/familyTestHelpers';
import type { MobDef } from '../types';
import { createFight } from './fight';
import { enemyAt, enemyInfo, isRestless } from './inspect';

const mob = (overrides: Partial<MobDef> = {}): MobDef => ({
  id: 'm',
  name: 'm',
  hp: 60,
  damage: 6,
  damageType: 'power',
  speed: 5,
  tags: ['beast'],
  ...overrides,
});
const restless: RestlessRules = { tag: 'undead', except: ['spirit'], delaySeconds: 3, hpShare: 0.7, times: 1 };

describe('enemyInfo', () => {
  it('shows a plain mob as one strike, unarmoured, melee, with no element', () => {
    const info = enemyInfo(mob({ tags: ['vermin', 'beast'] }), { isBoss: false });
    expect(info.moves).toEqual([{ kind: 'strike', damage: 6 }]);
    expect(info.armour).toBeNull();
    expect(info.reachesBack).toBe(false);
    expect(info.element).toBeNull();
    expect(info.families).toEqual(['vermin', 'beast']);
  });

  it('telegraphs a brute or caster hit as a wind-up', () => {
    const info = enemyInfo(mob({ tags: ['brute'] }), { isBoss: false });
    expect(info.moves[0]).toEqual({ kind: 'windUp', name: 'Crushing blow', damage: 6, seconds: fightRules.clock.windUpSeconds });
  });

  it('reads a sapper as a blast charge', () => {
    const info = enemyInfo(mobById.koboldSapper, { isBoss: false });
    expect(info.moves[0]).toMatchObject({ kind: 'blast', name: 'Lit charge', share: blastRules.sapper.share, ownShare: blastRules.sapper.ownShare });
  });

  it('lists a boss sweep, enrage, roar, its event and its aura', () => {
    expect(enemyInfo(bossById.ogreChieftain, { isBoss: true }).moves.map((m) => m.kind)).toEqual(['sweep', 'aura']);
    expect(enemyInfo(bossById.banditCaptain, { isBoss: true }).moves).toContainEqual({
      kind: 'enrage',
      multiplier: expeditionRules.enrageMultiplier,
      haste: bossClockRules.enrageHaste,
    });
    expect(enemyInfo(bossById.ratKing, { isBoss: true }).moves.map((m) => m.kind)).toEqual(['strike', 'roar', 'aura']);
    expect(enemyInfo(bossById.hollowSexton, { isBoss: true }).moves.map((m) => m.kind)).toContain('toll');
    expect(enemyInfo(bossById.koboldBlastmaster, { isBoss: true }).moves.map((m) => m.kind)).toContain('lightFuses');
  });

  it('gives the elemental matchup', () => {
    const info = enemyInfo(mob({ element: 'fire', damageType: 'magic' }), { isBoss: false });
    expect(info.weakTo).toEqual({ element: 'water', multiplier: elementRules.strongMultiplier });
    expect(info.resists).toEqual({ element: 'grass', multiplier: elementRules.weakMultiplier });
    expect(info.unprotectedMultiplier).toBe(elementRules.unprotectedMultiplier);
  });

  it('shows the armour still standing after a shred', () => {
    const info = enemyInfo(mob({ armour: 0.2 }), { isBoss: false, armourLeft: 0.5 });
    expect(info.armour?.power).toBeCloseTo(0.1);
    expect(info.armour?.magic).toBeCloseTo(0.1 * expeditionRules.magicArmourShare);
  });

  it('marks the enemies the room raises again', () => {
    expect(isRestless(mob({ tags: ['undead'] }), restless)).toBe(true);
    expect(isRestless(mob({ tags: ['spirit', 'undead'] }), restless)).toBe(false);
    expect(isRestless(mob({ tags: ['undead'] }))).toBe(false);
    expect(enemyInfo(mob({ tags: ['undead'] }), { isBoss: false, restless }).moves).toContainEqual({ kind: 'restless', seconds: 3, hpShare: 0.7, times: 1 });
  });
});

describe('enemyAt', () => {
  it('finds the live enemy with its scaled def', () => {
    const state = createFight(
      [{ member: member('h'), row: 'front', consumableCharges: 0, potionLeft: false }],
      { name: 'r', enemies: [mob()], isBoss: false, threats: [], tier: 1 },
      'seed',
    );
    expect(enemyAt(state.world, 0)?.def.id).toBe('m');
    expect(enemyAt(state.world, 3)).toBeNull();
  });
});
