import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { familyById, familyRules } from '@/content/families';
import { threatDefs } from '@/content/threats';
import { familyProgress, partyFamilies, type FamilyProgress } from '@/game/families/families';
import type { Roster } from '@/game/types';
import { bronze, ui } from '@/theme';

import { BronzeFrame } from './BronzeFrame';
import { Dialog } from './Dialog';
import { FamilyLevels } from './FamilyLevels';
import { FamilyMeterBar } from './FamilyTags';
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

/** What a tapped family means for the heroes counted. */
function explain({ family, count, level, toNext }: FamilyProgress, who: string): string {
  const def = familyById[family];
  const role = def.kind === 'threat' ? `Answers the ${threatDefs.find((t) => t.id === def.answers)?.name ?? def.answers} threat.` : 'A playstyle family.';
  const reached = level === 0 ? 'no level yet' : `level ${level} of ${levelCount}`;
  const next = toNext > 0 ? ` ${toNext} more for level ${level + 1}.` : '';
  return `${role} Levels come at ${familyRules.levels.join(', ')} tags. ${who} carries ${count}: ${reached}.${next}`;
}

type Props = {
  roster: Pick<Roster, 'heroes' | 'gear'>;
  /** The heroes whose tags are summed: the squad, or one hero. */
  heroIds: string[];
  title: string;
  /** Who carries the tags, in the tap explanation: "The squad", "This hero". */
  who: string;
  frameKey: string;
  /** Full-width strips drop the side edges. */
  edges?: Partial<Record<'top' | 'right' | 'bottom' | 'left', boolean>>;
  emptyText?: string;
  testID?: string;
  /** Shown under the chips. */
  children?: ReactNode;
  /** Icon-only chips, for tight screens: the name is in the tap dialog. */
  compact?: boolean;
};

/**
 * Family tags summed over some heroes and their gear: per family the count,
 * the level it reaches and the tags missing for the next. Tap a family for
 * what it answers.
 */
export function FamilyBonuses({ roster, heroIds, title, who, frameKey, edges, emptyText, testID, children, compact }: Props) {
  const [open, setOpen] = useState<FamilyProgress | null>(null);
  const entries = familyProgress(partyFamilies(roster, heroIds));
  return (
    <BronzeFrame size="large" frameKey={frameKey} edges={edges}>
      <View style={styles.panel} testID={testID}>
        <Text style={styles.caption}>{title}</Text>
        {entries.length === 0 && emptyText ? <Text style={styles.muted}>{emptyText}</Text> : null}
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
                <View style={styles.chipBody}>
                  <View style={styles.chipTop}>
                    {compact ? null : <Text style={[styles.name, entry.level === 0 && styles.muted]}>{def.name}</Text>}
                    <Pips level={entry.level} />
                  </View>
                  <FamilyMeterBar count={entry.count} />
                </View>
              </Pressable>
            );
          })}
        </View>
        {children}
      </View>
      <Dialog
        visible={open !== null}
        onClose={() => setOpen(null)}
        title={open ? familyById[open.family].name : ''}
        emoji={open ? familyById[open.family].emoji : undefined}
        icon={open ? familyById[open.family].icon : undefined}
        frameKey={open ? `${frameKey}|${open.family}` : `${frameKey}|none`}
      >
        {open ? (
          <>
            <Text style={styles.body}>{explain(open, who)}</Text>
            <FamilyLevels family={open.family} level={open.level} />
          </>
        ) : null}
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
  chipBody: { gap: 1 },
  chipTop: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  name: { fontSize: 14, color: ui.text },
  pips: { flexDirection: 'row', gap: 2 },
  pip: { width: 5, height: 5, backgroundColor: ui.outline, borderWidth: 1, borderColor: ui.rim },
  pipLit: { backgroundColor: bronze.highlight, borderColor: bronze.highlight },
  muted: { color: ui.textMuted },
  body: { fontSize: 16, color: ui.text },
});
