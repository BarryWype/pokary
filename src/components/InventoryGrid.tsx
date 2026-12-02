import { Pressable, StyleSheet, View, type ImageSourcePropType } from 'react-native';

import { inventoryGrid } from '@/content/inventory';
import { sheet, slotGrid, ui } from '@/theme';

import { GameIcon } from './GameIcon';
import { Text } from './Text';

/** More items than the rows hold just add rows below. */
const { columns: COLUMNS, rows: ROWS, gapPt: GAP } = inventoryGrid;

export type GridItem = {
  key: string;
  emoji: string;
  icon?: ImageSourcePropType;
  count?: number;
  /** A gear piece's rarity, as the colour of the cell's inner line. */
  rarity?: string;
  accessibilityLabel: string;
  onPress?: () => void;
  selected?: boolean;
  /** Shown dark and grey: it can't go where it's being offered. */
  greyed?: boolean;
  /** A gear piece's family tags, as small icons in the cell's top-left corner. */
  tags?: { key: string; emoji: string; icon?: ImageSourcePropType }[];
  /** Equipping it would reach a family level (up) or lose one (down). */
  badge?: 'up' | 'down';
};

type CellProps = Omit<GridItem, 'key' | 'emoji'> & { size: number; emoji?: string };

/** One grid cell: a bevelled, softly lit socket, empty or holding an item. */
function Cell({ size, emoji, icon, count, rarity, accessibilityLabel, onPress, selected, greyed, tags, badge }: CellProps) {
  const tagSize = Math.max(10, Math.round(size * 0.24));
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={accessibilityLabel}
      accessibilityState={selected ? { selected } : undefined}
      disabled={!onPress}
      onPress={onPress}
      style={[styles.cell, { width: size, height: size }]}
    >
      <View style={[styles.innerLine, rarity ? { borderColor: rarity } : null, selected ? styles.selected : null]} pointerEvents="none" />
      {emoji ? (
        <View style={greyed ? styles.greyed : null}>
          <GameIcon emoji={emoji} icon={icon} size={Math.round(size * 0.62)} />
        </View>
      ) : null}
      {count !== undefined && count > 1 ? <Text style={[styles.count, greyed ? styles.greyed : null]}>{String(count)}</Text> : null}
      {tags && tags.length > 0 ? (
        <View style={[styles.tags, greyed ? styles.greyed : null]} pointerEvents="none" testID="cell-tags">
          {tags.map((tag) => (
            <GameIcon key={tag.key} emoji={tag.emoji} icon={tag.icon} size={tagSize} />
          ))}
        </View>
      ) : null}
      {badge ? (
        <Text style={[styles.badge, { color: badge === 'up' ? sheet.better : sheet.worse }]} testID={`cell-badge-${badge}`}>
          {badge === 'up' ? '▲' : '▼'}
        </Text>
      ) : null}
    </Pressable>
  );
}

/**
 * The inventory grid: six square cells across `width` with a small fixed gap,
 * padded with empty cells to whole rows (three rows at least). With `height`,
 * the cells shrink so that three rows fit it too; the grid is then centred.
 */
export function InventoryGrid({ items, width, height }: { items: GridItem[]; width: number; height?: number }) {
  // The cells take all the room the gaps leave: as wide as six fit, as tall as three rows fit.
  const byWidth = (width - (COLUMNS - 1) * GAP) / COLUMNS;
  const byHeight = height ? (height - (ROWS - 1) * GAP) / ROWS : Number.POSITIVE_INFINITY;
  const cell = Math.max(0, Math.floor(Math.min(byWidth, byHeight)));
  const gap = GAP;
  const total = Math.max(ROWS, Math.ceil(items.length / COLUMNS)) * COLUMNS;
  const empty = Array.from({ length: total - items.length }, (_, i) => `empty-${items.length + i}`);
  return (
    <View style={[styles.grid, { gap, width: COLUMNS * cell + (COLUMNS - 1) * gap, alignSelf: 'center' }]}>
      {items.map(({ key, ...item }) => (
        <Cell key={key} size={cell} {...item} />
      ))}
      {empty.map((key) => (
        <Cell key={key} size={cell} accessibilityLabel="Empty cell" />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundImage: slotGrid.fill,
    borderWidth: 2,
    borderTopColor: slotGrid.rimTop,
    borderLeftColor: slotGrid.rimLeft,
    borderRightColor: slotGrid.rimRight,
    borderBottomColor: slotGrid.rimBottom,
  },
  innerLine: { position: 'absolute', top: 2, left: 2, right: 2, bottom: 2, borderWidth: 1, borderColor: slotGrid.innerLine },
  selected: { borderWidth: 2, borderColor: sheet.better },
  greyed: { opacity: 0.6, filter: [{ grayscale: 1 }, { brightness: 0.4 }] },
  tags: { position: 'absolute', left: 3, top: 3, flexDirection: 'row', gap: 1 },
  badge: { position: 'absolute', right: 4, top: 1, fontSize: 14, textShadowColor: ui.outline, textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 0 },
  count: {
    position: 'absolute',
    right: 5,
    bottom: 3,
    fontSize: 14,
    color: ui.text,
    textShadowColor: ui.outline,
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 0,
  },
});
