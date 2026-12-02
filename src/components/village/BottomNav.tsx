import { useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, View, type ImageSourcePropType } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PixelFx } from '@/components/fx/PixelFx';
import { Text } from '@/components/Text';
import { guildFx } from '@/content/fx';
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
  /** An entry pointed at by a tutorial hint: a brass glint runs its slot on a loop until the hint goes. */
  pointAt?: Entry | null;
};

/**
 * The hall's bottom nav bar: worn bronze (one wide pixel-art strip with its
 * chips, dents and rivets) with Roster, Inventory, Dungeons and Settings in
 * equal slots. The active entry is rubbed bright, with a gold bar along its
 * top edge; the others are a little dimmer. It sits on the bottom safe-area inset.
 */
/** The rubbed-bright panel and gold bar behind the selected slot, fading in and out. */
function Polish({ on, reduceMotion }: { on: boolean; reduceMotion: boolean }) {
  const shown = useSharedValue(on ? 1 : 0);
  useEffect(() => {
    shown.set(reduceMotion ? (on ? 1 : 0) : withTiming(on ? 1 : 0, { duration: hallNav.polishMs }));
  }, [on, reduceMotion, shown]);
  const fade = useAnimatedStyle(() => ({ opacity: shown.value }));
  // A brass glint runs the gold bar as the slot becomes selected (caught during render, as the slot changes).
  const [wasOn, setWasOn] = useState(on);
  const [glint, setGlint] = useState<number | null>(null);
  if (on !== wasOn) {
    setWasOn(on);
    if (on && !reduceMotion) setGlint((glint ?? 0) + 1);
  }
  return (
    <>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, fade]}>
        <View style={styles.polish} />
        <View style={styles.tickRow}>
          <View style={styles.tick} />
        </View>
      </Animated.View>
      {glint !== null ? (
        <View pointerEvents="none" style={styles.glintRow}>
          <PixelFx key={glint} name={guildFx.navGlint} mode="once" style={styles.glint} onDone={() => setGlint(null)} />
        </View>
      ) : null}
    </>
  );
}

export function BottomNav({ active, canSetOut, settingsReady, onPress, pointAt = null }: Props) {
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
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
        <Polish on={on} reduceMotion={reduceMotion} />
        {pointAt === entry && !reduceMotion ? (
          <View pointerEvents="none" style={styles.glintRow} testID={`nav-point-${entry}`}>
            <PixelFx name={guildFx.navGlint} mode="loop" style={styles.glint} />
          </View>
        ) : null}
        <Image source={icon} style={[styles.icon, !on && styles.iconDim, disabled && styles.off]} />
        <Text style={[styles.label, on ? styles.labelOn : styles.labelDim, disabled && styles.off]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.9}>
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
  item: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 4 },
  pressed: { opacity: 0.75, transform: [{ translateY: 1 }] },
  polish: {
    position: 'absolute',
    top: 4,
    bottom: 4,
    left: 4,
    right: 4,
    backgroundColor: nav.polish,
    borderTopWidth: 1,
    borderTopColor: nav.polishTop,
    borderBottomWidth: 1,
    borderBottomColor: nav.polishBottom,
  },
  tickRow: { position: 'absolute', top: 0, left: 0, right: 0, alignItems: 'center' },
  glintRow: { position: 'absolute', top: 0, left: 0, right: 0, height: 0 },
  glint: { left: '50%', top: 1 },
  tick: { width: '60%', height: 3, backgroundColor: nav.tick, borderBottomWidth: 1, borderBottomColor: nav.tickShadow, boxSizing: 'content-box' },
  icon: { width: hallNav.iconPt, height: hallNav.iconPt },
  iconDim: { opacity: 0.8 },
  label: { fontSize: hallNav.labelPt, color: nav.ink, textShadowColor: nav.inkShadow, textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 0 },
  labelOn: { color: nav.inkOn },
  labelDim: { opacity: 0.75 },
  off: { opacity: 0.4 },
});
