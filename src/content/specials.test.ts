import { classSpecials } from './classSpecials';
import { specials } from './specials';

describe('the specials catalogue', () => {
  it('pools only hold known specials', () => {
    for (const pool of Object.values(classSpecials)) {
      for (const id of [...pool.common, pool.rare]) expect(specials[id]).toBeDefined();
    }
  });
});
