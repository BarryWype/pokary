import { useState } from 'react';
import { Image, Pressable, StyleSheet, View, type ImageSourcePropType, type LayoutChangeEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/Text';
import { hallNav } from '@/content/village';
import { nav } from '@/theme';

type Entry = 'inventory' | 'setOut' | 'settings' | 'roster';

type Props = {
  /** The entry whose panel is showing: only Roster has one. */
  active: 'roster' | null;
  canSetOut: boolean;
  /** False until the main menu route (`/menu`) exists on this branch: the entry shows, disabled. */
  settingsReady: boolean;
  onPress: (entry: Entry) => void;
};

/**
 * The hall's bottom nav bar: worn bronze (a repeated pixel-art tile with its
 * chips, dents and rivets), Inventory, Set out in a dark plate, Settings and
 * Roster. It sits on the bottom safe-area inset.
 */
export function BottomNav({ active, canSetOut, settingsReady, onPress }: Props) {
  const insets = useSafeAreaInsets();
  const [width, setWidth] = useState(0);
  // The worn bar art is a tile: render enough copies to span the measured width
  // (resizeMode="repeat" is unreliable with absoluteFill on some densities).
  const tiles = Math.max(1, Math.ceil(width / hallNav.barTilePt));
  const item = (entry: Entry, icon: ImageSourcePropType, disabled = false) => {
    const primary = entry === 'setOut';
    const on = active === entry;
    return (
      <Pressable
        key={entry}
        accessibilityRole="button"
        accessibilityLabel={hallNav.labels[entry]}
        accessibilityState={{ disabled, selected: on }}
        disabled={disabled}
        onPress={() => onPress(entry)}
        style={({ pressed }) => [styles.item, { flex: primary ? hallNav.setOutWidth : 1 }, pressed && styles.pressed]}
      >
        {primary ? <View style={styles.plate} /> : null}
        {on ? <View style={styles.tick} /> : null}
        <Image source={icon} style={[styles.icon, (disabled || (!on && !primary)) && styles.iconDim]} />
        <Text style={[styles.label, primary && styles.labelPrimary, on && styles.labelOn, disabled && styles.labelOff]} numberOfLines={1}>
          {hallNav.labels[entry]}
        </Text>
      </Pressable>
    );
  };
  return (
    <View style={[styles.wrap, { paddingBottom: insets.bottom }]} testID="hall-nav">
      <View style={styles.bar} onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}>
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.tiles]}>
          {Array.from({ length: tiles }, (_, i) => (
            <Image key={i} source={hallNav.art.bar} fadeDuration={0} resizeMode="stretch" style={{ width: hallNav.barTilePt, height: hallNav.heightPt }} />
          ))}
        </View>
        {item('inventory', hallNav.art.inventory)}
        {item('setOut', hallNav.art.setOut, !canSetOut)}
        {item('settings', hallNav.art.settings, !settingsReady)}
        {item('roster', hallNav.art.roster)}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { backgroundColor: nav.under },
  bar: { height: hallNav.heightPt, flexDirection: 'row', overflow: 'hidden', backgroundColor: nav.under },
  tiles: { flexDirection: 'row', overflow: 'hidden' },
  item: { alignItems: 'center', justifyContent: 'center', gap: 2, paddingTop: 4 },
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
  label: { fontSize: 11.5, color: nav.ink },
  labelPrimary: { color: nav.tick },
  labelOn: { color: nav.inkOn },
  labelOff: { opacity: 0.45 },
});
