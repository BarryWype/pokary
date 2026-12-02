import { StyleSheet, View } from 'react-native';

import { familyById, type FamilyId } from '@/content/families';
import { familyChangeKind, familyMeter, gearFamilyTags, type FamilyChange } from '@/game/families/families';
import type { GearDef } from '@/game/types';
import { sheet, ui } from '@/theme';

import { GameIcon } from './GameIcon';
import { IconLabel } from './IconLabel';
import { Text } from './Text';

/** A list of family tags with their counts: "Bloodrage ×2". */
export function TagList({ tags, size = 18, testID }: { tags: { family: FamilyId; count: number }[]; size?: number; testID?: string }) {
  if (tags.length === 0) return null;
  return (
    <View style={styles.list} testID={testID}>
      {tags.map((tag) => {
        const def = familyById[tag.family];
        return (
          <IconLabel
            key={tag.family}
            emoji={def.emoji}
            icon={def.icon}
            size={size}
            label={tag.count > 1 ? `${def.name} ×${tag.count}` : def.name}
            labelStyle={styles.tagName}
          />
        );
      })}
    </View>
  );
}

/** A gear piece's family tags, for its tooltip. */
export function GearFamilyTags({ item }: { item: Pick<GearDef, 'gearType'> }) {
  return <TagList tags={gearFamilyTags(item)} testID="gear-family-tags" />;
}

/** A gear piece's tags as small grid-cell icons. */
export function gridTagsOf(item: Pick<GearDef, 'gearType'>): { key: string; emoji: string; icon: GearDef['icon'] }[] {
  return gearFamilyTags(item).map(({ family }) => ({ key: family, emoji: familyById[family].emoji, icon: familyById[family].icon }));
}

/** A family's meter: its tags against the next level ("2/4"), with a bar that fills as tags are added. */
export function FamilyMeterBar({ count, width = 44 }: { count: number; width?: number }) {
  const meter = familyMeter(count);
  return (
    <View style={styles.meter}>
      <Text style={[styles.meterText, meter.level === 0 && styles.muted]}>{`${meter.count}/${meter.target}`}</Text>
      <View style={[styles.bar, { width }]}>
        <View style={[styles.barFill, meter.level > 0 && styles.barLit, { width: `${meter.fill * 100}%` }]} />
      </View>
    </View>
  );
}

/** One family change in words, for an accessibility label: "Bloodrage 3 to 4 tags, reaches level 2". */
export function changeLabel(change: FamilyChange): string {
  const name = familyById[change.family].name;
  const kind = familyChangeKind(change);
  const tail = kind === 'unlock' ? `, reaches level ${change.levelAfter}` : kind === 'break' ? `, loses level ${change.levelBefore}` : '';
  return `${name} ${change.before} to ${change.after} tags${tail}`;
}

/**
 * What equipping a piece does to the family levels: each family whose tags
 * move, its count before and after, and the level it reaches or loses.
 */
export function FamilyChanges({ changes, who }: { changes: FamilyChange[]; who: string }) {
  if (changes.length === 0) return null;
  return (
    <View style={styles.changes} testID="family-changes">
      <Text style={styles.who}>{who}</Text>
      {changes.map((change) => {
        const def = familyById[change.family];
        const kind = familyChangeKind(change);
        const color = kind === 'unlock' ? sheet.better : kind === 'break' ? sheet.worse : ui.textMuted;
        const target = familyMeter(change.after).target;
        return (
          <View key={change.family} style={[styles.change, kind !== 'count' && { borderColor: color }]} accessibilityLabel={changeLabel(change)}>
            <GameIcon emoji={def.emoji} icon={def.icon} size={16} />
            <Text style={styles.changeText}>{`${def.name} ${change.before}→${change.after}/${target}`}</Text>
            {kind === 'unlock' ? <Text style={[styles.changeText, { color }]}>{`▲ Lv ${change.levelAfter}`}</Text> : null}
            {kind === 'break' ? <Text style={[styles.changeText, { color }]}>{`▼ Lv ${change.levelBefore} lost`}</Text> : null}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 10, rowGap: 4 },
  tagName: { fontSize: 15 },
  meter: { gap: 1 },
  meterText: { fontSize: 14, color: ui.text },
  muted: { color: ui.textMuted },
  bar: { height: 4, backgroundColor: ui.outline },
  barFill: { height: 4, backgroundColor: ui.textMuted },
  barLit: { backgroundColor: sheet.better },
  changes: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 6, rowGap: 4 },
  who: { fontSize: 12, color: ui.textMuted },
  change: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 4, paddingVertical: 1, borderWidth: 1, borderColor: ui.outline },
  changeText: { fontSize: 12, color: ui.text },
});
