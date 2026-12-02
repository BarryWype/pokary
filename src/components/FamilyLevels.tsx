import { StyleSheet, View } from 'react-native';

import { familyLevelEffects, familyRules, type FamilyId } from '@/content/families';
import { bronze, ui } from '@/theme';

import { Text } from './Text';

type Props = {
  family: FamilyId;
  /** The level reached, to light the bonuses already active; omit to show them all alike. */
  level?: number;
};

/** A family's bonuses, one per level, each with the squad tag count it takes. */
export function FamilyLevels({ family, level }: Props) {
  return (
    <View style={styles.list} testID="family-levels">
      {familyLevelEffects[family].map((effect, i) => {
        const reached = level !== undefined && i < level;
        return (
          <View key={i} style={styles.row}>
            <Text style={[styles.threshold, reached && styles.reached]}>{`${familyRules.levels[i]} tags`}</Text>
            <Text style={[styles.effect, reached && styles.effectReached]}>{effect}</Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 6, marginTop: 8 },
  row: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  threshold: { width: 56, fontSize: 15, color: ui.textMuted },
  reached: { color: bronze.highlight },
  effect: { flex: 1, fontSize: 15, color: ui.textMuted },
  effectReached: { color: ui.text },
});
