import { useCallback, useEffect, useRef } from 'react';
import { Image, Platform, StyleSheet, View, type ImageStyle, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, cancelAnimation, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { bakedFx, fxFps, type FxName } from '@/content/fx.generated';
import type { BakedFx } from '@/content/fx';

type Props = {
  name: FxName;
  /** Defaults to the effect's own: loops loop, one-shots play once. */
  mode?: 'once' | 'loop';
  /** 2 plays twice as fast. */
  speed?: number;
  /** When a one-shot ends (at once when motion is reduced). */
  onDone?: () => void;
  /** Places the effect: `left`/`top` give the anchor point, where its pivot lands. */
  style?: StyleProp<ViewStyle>;
  /** Holds the current frame. */
  paused?: boolean;
};

/** Nearest-neighbour on web; native gets density sheets drawn at their own size. */
const crisp = Platform.OS === 'web' ? ({ imageRendering: 'pixelated' } as ImageStyle) : null;

/** Where frame `i` sits on its sheet, as the sheet's offset inside the frame window. */
function offsetOf(fx: BakedFx, i: number) {
  'worklet';
  const j = i % fx.perSheet;
  return { x: -(j % fx.columns) * fx.frame[0], y: -Math.floor(j / fx.columns) * fx.frame[1] };
}

/** One sheet: shown, and shifted to the frame, while the frame is on it. */
function Sheet({ fx, index, progress }: { fx: BakedFx; index: number; progress: SharedValue<number> }) {
  const sheet = fx.sheets[index];
  const style = useAnimatedStyle(() => {
    const frame = Math.min(fx.frames - 1, Math.floor(progress.value));
    const { x, y } = offsetOf(fx, frame);
    return { opacity: Math.floor(frame / fx.perSheet) === index ? 1 : 0, transform: [{ translateX: x }, { translateY: y }] };
  });
  return <Animated.Image source={sheet.source} fadeDuration={0} style={[styles.sheet, { width: sheet.size[0], height: sheet.size[1] }, crisp, style]} />;
}

/**
 * A baked pixel effect (src/content/fx.ts) in a clipped window one frame in
 * size, stepped on the UI thread. When motion is reduced, one-shots don't play
 * and loops hold their still frame (or show nothing).
 */
export function PixelFx({ name, mode, speed = 1, onDone, style, paused = false }: Props) {
  const fx: BakedFx = bakedFx[name];
  const loop = (mode ?? (fx.loop ? 'loop' : 'once')) === 'loop';
  const reduceMotion = useReducedMotion();
  const progress = useSharedValue(0);
  const onDoneRef = useRef(onDone);
  useEffect(() => {
    onDoneRef.current = onDone;
  }, [onDone]);
  const done = useCallback(() => onDoneRef.current?.(), []);

  useEffect(() => {
    if (reduceMotion) {
      if (!loop) done();
      return;
    }
    if (paused) return;
    const cycle = ((fx.frames / fxFps) * 1000) / speed;
    if (loop) {
      progress.set(0);
      progress.set(withRepeat(withTiming(fx.frames, { duration: cycle, easing: Easing.linear }), -1, false));
    } else {
      // From the frame it's on, so a pause or a change of speed carries on rather than starting over.
      const left = Math.max(0, fx.frames - progress.get());
      progress.set(
        withTiming(fx.frames, { duration: (cycle * left) / fx.frames, easing: Easing.linear }, (finished) => {
          if (finished) scheduleOnRN(done);
        }),
      );
    }
    return () => cancelAnimation(progress);
  }, [fx, loop, speed, paused, reduceMotion, progress, done]);

  const still = reduceMotion ? (loop ? fx.still : null) : undefined;
  if (still === null) return null;
  const window = [styles.window, { width: fx.frame[0], height: fx.frame[1] }, style, { marginLeft: -fx.pivot[0], marginTop: -fx.pivot[1] }];
  if (still !== undefined) {
    const sheet = fx.sheets[Math.floor(still / fx.perSheet)];
    const { x, y } = offsetOf(fx, still);
    return (
      <View pointerEvents="none" style={window}>
        <Image source={sheet.source} fadeDuration={0} style={[styles.sheet, { width: sheet.size[0], height: sheet.size[1], transform: [{ translateX: x }, { translateY: y }] }, crisp]} />
      </View>
    );
  }
  return (
    <View pointerEvents="none" style={window}>
      {fx.sheets.map((sheet, i) => (
        <Sheet key={i} fx={fx} index={i} progress={progress} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  window: { position: 'absolute', overflow: 'hidden' },
  sheet: { position: 'absolute', left: 0, top: 0 },
});
