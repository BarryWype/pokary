import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { familyById, familyRules } from '@/content/families';
import { threatDefs } from '@/content/threats';
import { familyProgress, partyFamilies, type FamilyProgress } from '@/game/families/families';
import type { Roster } from '@/game/types';
import { bronze, ui } from '@/theme';

import { BronzeFrame } from './BronzeFrame';
import { Dialog } from './Dialog';
import { GameIcon } from './GameIcon';
import { Text } from './Text';

const levelCount = familyRules.levels.length;

/** A family's level as pips: one lit per level reached. */
function Pips({ level }: { level: number }) {
  return (
    <View style={styles.pips}>
      {familyRules.levels.map((threshold, i) => (
        <View key={threshold} style={[styles.pip, i < level && styles.pipLit]} />
      ))}
    </View>
  );
}

/** What a tapped family means for this squad. */
function explain({ family, count, level, toNext }: FamilyProgress): string {
  const def = familyById[family];
  const role = def.kind === 'threat' ? `Answers the ${threatDefs.find((t) => t.id === def.answers)?.name ?? def.answers} threat.` : 'A playstyle family.';
  const reached = level === 0 ? 'no level yet' : `level ${level} of ${levelCount}`;
  const next = toNext > 0 ? ` ${toNext} more for level ${level + 1}.` : '';
  return `${role} Levels come at ${familyRules.levels.join(', ')} tags. The squad carries ${count}: ${reached}.${next}`;
}

/**
 * The squad's family tags, summed over the picked heroes and their gear: per
 * family the count, the level it reaches and the tags missing for the next.
 * Tap a family for what it answers.
 */
export function SquadBonuses({ roster, heroIds }: { roster: Pick<Roster, 'heroes' | 'gear'>; heroIds: string[] }) {
  const [open, setOpen] = useState<FamilyProgress | null>(null);
  const entries = familyProgress(partyFamilies(roster, heroIds));
  return (
    <BronzeFrame size="large" frameKey="squad-bonuses" edges={{ top: true, bottom: true, left: false, right: false }}>
      <View style={styles.panel} testID="squad-bonuses">
        <Text style={styles.caption}>Squad bonuses</Text>
        {entries.length === 0 ? <Text style={styles.muted}>Pick heroes to see the families they carry.</Text> : null}
        <View style={styles.chips}>
          {entries.map((entry) => {
            const def = familyById[entry.family];
            return (
              <Pressable
                key={entry.family}
                accessibilityRole="button"
                accessibilityLabel={`${def.name}: ${entry.count} tags, level ${entry.level}`}
                onPress={() => setOpen(entry)}
                style={[styles.chip, entry.level > 0 && styles.chipActive]}
              >
                <GameIcon emoji={def.emoji} icon={def.icon} size={22} />
                <Text style={[styles.count, entry.level === 0 && styles.muted]}>{String(entry.count)}</Text>
                <Pips level={entry.level} />
                {entry.toNext > 0 ? <Text style={styles.next}>{`+${entry.toNext}`}</Text> : null}
              </Pressable>
            );
          })}
        </View>
      </View>
      <Dialog
        visible={open !== null}
        onClose={() => setOpen(null)}
        title={open ? familyById[open.family].name : ''}
        emoji={open ? familyById[open.family].emoji : undefined}
        icon={open ? familyById[open.family].icon : undefined}
        frameKey={open ? `squad-bonus|${open.family}` : 'squad-bonus|none'}
      >
        {open ? <Text style={styles.body}>{explain(open)}</Text> : null}
      </Dialog>
    </BronzeFrame>
  );
}

const styles = StyleSheet.create({
  panel: { backgroundColor: ui.surface, paddingHorizontal: 16, paddingVertical: 10, gap: 6 },
  caption: { fontSize: 15, color: ui.textMuted },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 6, paddingVertical: 3, borderWidth: 2, borderColor: ui.outline, backgroundColor: ui.surfaceRaised },
  chipActive: { borderColor: bronze.body },
  count: { fontSize: 16, color: ui.text },
  pips: { flexDirection: 'row', gap: 2 },
  pip: { width: 5, height: 5, backgroundColor: ui.outline, borderWidth: 1, borderColor: ui.rim },
  pipLit: { backgroundColor: bronze.highlight, borderColor: bronze.highlight },
  next: { fontSize: 13, color: ui.textMuted },
  muted: { color: ui.textMuted },
  body: { fontSize: 16, color: ui.text },
});
