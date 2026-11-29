import { affixes, affixById } from './affixes';
import { monsterParts } from './loot/monsterParts';

describe('the affix catalogue', () => {
  it('has every affix exactly once', () => {
    expect(Object.keys(affixById)).toHaveLength(affixes.length);
    expect(new Set(affixes.map((affix) => affix.id)).size).toBe(affixes.length);
  });

  it('gives every monster part one offensive, one defensive and one helmet affix', () => {
    for (const part of monsterParts) {
      const matches = affixes.filter((affix) => affix.source.kind === 'part' && affix.source.partId === part.id);
      expect(matches.filter((affix) => affix.slot === 'weapon')).toHaveLength(1);
      expect(matches.filter((affix) => affix.slot === 'armourOffhand')).toHaveLength(1);
      expect(matches.filter((affix) => affix.slot === 'helmet')).toHaveLength(1);
    }
  });

  it('scopes the shared affixes once per party or roster', () => {
    expect(affixById.plunderer.scope).toBe('party');
    expect(affixById.commander.scope).toBe('party');
    expect(affixById.haggler.scope).toBe('roster');
    for (const id of ['foragers', 'wanderers', 'pocket']) expect(affixById[id].scope).toBe('roster');
  });
});
