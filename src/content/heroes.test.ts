import { heroClasses } from '@/content/heroes';
import { heroNames } from '@/content/roster';

describe('heroClasses', () => {
  test('every class has 6 hero names', () => {
    expect(Object.keys(heroClasses)).toHaveLength(26);
    for (const names of Object.values(heroNames)) {
      expect(names).toHaveLength(6);
      expect(new Set(names).size).toBe(6);
    }
  });
});
