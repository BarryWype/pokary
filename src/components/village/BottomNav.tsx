import { Image, Pressable, StyleSheet, View, type ImageSourcePropType } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/Text';
import { hallNav } from '@/content/village';
import { nav } from '@/theme';

export type Entry = 'inventory' | 'setOut' | 'settings' | 'roster';

type Props = {
  /** The entry of the screen being shown: it wears the selected look. */
  active: Entry | null;
  canSetOut: boolean;
  /** False until the main menu route (`/menu`) exists on this branch: the entry shows, disabled. */
  settingsReady: boolean;
  onPress: (entry: Entry) => void;
};

/**
 * The hall's bottom nav bar: worn bronze (one wide pixel-art strip with its
 * chips, dents and rivets) with Roster, Inventory, Dungeons and Settings in
 * equal slots. The active entry sits in a dark plate pressed into the bar,
 * with a gold tick and label. It sits on the bottom safe-area inset.
 */
export function BottomNav({ active, canSetOut, settingsReady, onPress }: Props) {
  const insets = useSafeAreaInsets();
  const item = (entry: Entry, icon: ImageSourcePropType, disabled = false) => {
    const on = active === entry;
    return (
      <Pressable
        key={entry}
        accessibilityRole="button"
        accessibilityLabel={hallNav.labels[entry]}
        accessibilityState={{ disabled, selected: on }}
        disabled={disabled}
        onPress={() => onPress(entry)}
        style={({ pressed }) => [styles.item, pressed && styles.pressed]}
      >
        {on ? <View style={styles.plate} /> : null}
        {on ? <View style={styles.tick} /> : null}
        <Image source={icon} style={[styles.icon, !on && styles.iconDim, disabled && styles.iconOff]} />
        <Text style={[styles.label, on && styles.labelOn, disabled && styles.labelOff]} numberOfLines={1}>
          {hallNav.labels[entry]}
        </Text>
      </Pressable>
    );
  };
  return (
    <View style={[styles.wrap, { paddingBottom: insets.bottom }]} testID="hall-nav">
      <View style={styles.bar}>
        {/* One wide strip at its exact size, centred and clipped by the bar; wider screens show dark bronze at the sides. */}
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.stripHolder]}>
          <Image source={hallNav.art.bar} fadeDuration={0} resizeMode="stretch" style={styles.strip} />
        </View>
        {item('roster', hallNav.art.roster)}
        {item('inventory', hallNav.art.inventory)}
        {item('setOut', hallNav.art.setOut, !canSetOut)}
        {item('settings', hallNav.art.settings, !settingsReady)}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { backgroundColor: nav.under },
  bar: { height: hallNav.heightPt, flexDirection: 'row', overflow: 'hidden', backgroundColor: nav.under },
  stripHolder: { alignItems: 'center', overflow: 'hidden' },
  strip: { width: hallNav.stripWidthPt, height: hallNav.heightPt },
  item: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2, paddingTop: 4 },
  pressed: { opacity: 0.75, transform: [{ translateY: 1 }] },
  plate: {
    position: 'absolute',
    top: 10,
    bottom: 10,
    left: 4,
    right: 4,
    backgroundColor: nav.plate,
    borderWidth: 2,
    borderTopColor: nav.plateBevelDark,
    borderLeftColor: nav.plateBevelDark,
    borderBottomColor: nav.plateBevelLight,
    borderRightColor: nav.plateBevelLight,
    borderRadius: 3,
  },
  tick: { position: 'absolute', top: 0, left: 14, right: 14, height: 3, backgroundColor: nav.tick },
  icon: { width: 24, height: 24 },
  iconDim: { opacity: 0.8 },
  iconOff: { opacity: 0.45 },
  label: { fontSize: 11.5, color: nav.ink },
  labelOn: { color: nav.tick },
  labelOff: { opacity: 0.45 },
});
