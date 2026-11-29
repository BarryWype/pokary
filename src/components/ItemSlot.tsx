import { Pressable, StyleSheet, View, type ImageSourcePropType, type StyleProp, type ViewStyle } from 'react-native';

import { ui } from '@/theme';

import { GameIcon } from './GameIcon';
import { Text } from './Text';

export type SlotState = 'selected' | 'ready' | 'empty' | 'locked';

type Props = {
  state: SlotState;
  emoji?: string;
  icon?: ImageSourcePropType;
  count?: number | string;
  size?: number;
  /** A rarity frame around the socket, in this colour. */
  frame?: string;
  onPress?: () => void;
  accessibilityLabel: string;
  style?: StyleProp<ViewStyle>;
};

/** A square item socket (the pocket-quartermaster ItemSlot): filled, selected, empty or locked. */
export function ItemSlot({ state, emoji, icon, count, size, frame, onPress, accessibilityLabel, style }: Props) {
  const filled = state === 'selected' || state === 'ready';
  const shown = state === 'locked' ? '🔒' : state === 'empty' ? undefined : emoji;
  const face = (
    <View
      style={[
        styles.slot,
        size !== undefined ? { width: size, height: size } : styles.fill,
        state === 'selected' && styles.selected,
        frame !== undefined && { borderColor: frame, borderWidth: 3 },
        state === 'empty' && styles.emptyish,
        style,
      ]}
    >
      {filled && <View style={styles.innerShadow} pointerEvents="none" />}
      {filled && <View style={[styles.innerOutline, state === 'selected' ? styles.selectedOutline : styles.readyOutline]} pointerEvents="none" />}
      {shown !== undefined && (
        <View style={styles.icon}>
          <GameIcon emoji={shown} icon={icon} size={size !== undefined ? Math.round(size * 0.6) : 36} />
        </View>
      )}
      {count !== undefined && <Text style={styles.count}>{count}</Text>}
    </View>
  );
  if (!onPress) return <View style={styles.ring}>{face}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} onPress={onPress} style={styles.ring}>
      {face}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  slot: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: ui.woodDeep,
    borderWidth: 2,
    borderColor: ui.outline,
  },
  fill: { aspectRatio: 1, minHeight: 60 },
  selected: { backgroundColor: ui.woodSelected },
  emptyish: { borderStyle: 'dashed', borderColor: ui.woodSeam },
  innerShadow: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderTopWidth: 2,
    borderLeftWidth: 2,
    borderTopColor: '#160C06',
    borderLeftColor: '#160C06',
  },
  innerOutline: { position: 'absolute', top: 4, left: 4, right: 4, bottom: 4, borderWidth: 2 },
  selectedOutline: { borderColor: ui.brassLight },
  readyOutline: { borderColor: ui.brassDim },
  icon: {},
  ring: { borderWidth: 2, borderColor: 'transparent' },
  count: {
    position: 'absolute',
    right: 3,
    bottom: 1,
    fontSize: 13,
    color: ui.onWood,
    textShadowColor: ui.outline,
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 0,
  },
});
