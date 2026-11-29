import { bossById, mobById } from './enemies';

import { familyTags } from '@/game/enemies/tags';

describe('enemies', () => {
  it('scales Speed by class and tier', () => {
    expect(mobById['ratSwarm'].speed).toBe(3);
    expect(mobById['cryptGuard'].speed).toBe(9);
  });

  it('makes casters hit with Magic, everyone else with Power', () => {
    expect(mobById['orcShaman'].damageType).toBe('magic');
    expect(mobById['ratSwarm'].damageType).toBe('power');
  });

  it('gives every enemy a family tag', () => {
    [...Object.values(mobById), ...Object.values(bossById)].forEach((enemy) => {
      expect(familyTags(enemy)).not.toHaveLength(0);
    });
  });
});
