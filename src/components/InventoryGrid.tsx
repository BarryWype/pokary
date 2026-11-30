import { Pressable, StyleSheet, View, type ImageSourcePropType } from 'react-native';

import { sheet, slotGrid, ui } from '@/theme';

import { GameIcon } from './GameIcon';
import { Text } from './Text';

const COLUMNS = 6;
/** The grid always shows three rows of cells; more items just add rows below. */
const ROWS = 3;
/** The gap between cells, as a share of a cell's width. */
const GAP_SHARE = 0.17;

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
};

type CellProps = Omit<GridItem, 'key' | 'emoji'> & { size: number; emoji?: string };

/** One grid cell: a bevelled, softly lit socket, empty or holding an item. */
function Cell({ size, emoji, icon, count, rarity, accessibilityLabel, onPress, selected, greyed }: CellProps) {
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
    </Pressable>
  );
}

/**
 * The inventory grid: six columns across `width`, padded with empty cells to
 * whole rows (three rows at least). With `height`, the cells also shrink so
 * that exactly three rows fit the height: the grid is always 6 × 3, scaled
 * to the area it is given, centred when the height limits the cell size.
 */
export function InventoryGrid({ items, width, height }: { items: GridItem[]; width: number; height?: number }) {
  // Six columns stretched across the width, the gaps a fixed share of a cell; the height caps the cell so three rows fit.
  const byWidth = width / (COLUMNS + (COLUMNS - 1) * GAP_SHARE);
  const byHeight = height ? height / (ROWS + (ROWS - 1) * GAP_SHARE) : Number.POSITIVE_INFINITY;
  const cell = Math.floor(Math.min(byWidth, byHeight));
  const gap = Math.floor((width - COLUMNS * cell) / (COLUMNS - 1));
  const total = Math.max(ROWS, Math.ceil(items.length / COLUMNS)) * COLUMNS;
  const empty = Array.from({ length: total - items.length }, (_, i) => `empty-${items.length + i}`);
  return (
    <View style={[styles.grid, { gap, alignSelf: 'center' }]}>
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
