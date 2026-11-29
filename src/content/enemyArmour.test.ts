import { bosses, enemyArmourRules, mobById } from './enemies';

describe('natural armour', () => {
  const all = [...Object.values(mobById), ...bosses];
  const armouredKind = (mob: (typeof all)[number]) =>
    mob.tags.some((tag) => enemyArmourRules.tags.includes(tag)) || enemyArmourRules.names.includes(mob.name);

  test('only the armoured kinds have armour, at their tier’s value', () => {
    for (const mob of all) {
      if (armouredKind(mob)) expect(enemyArmourRules.byTier).toContain(mob.armour);
      else expect(mob.armour).toBeUndefined();
    }
  });

  test('armour grows with the tier', () => {
    expect([...enemyArmourRules.byTier].sort()).toEqual(enemyArmourRules.byTier);
  });

});
