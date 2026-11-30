import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, View, useWindowDimensions, type ImageSourcePropType, type LayoutChangeEvent, type ScrollViewInstance } from 'react-native';
import Animated, { Easing, cancelAnimation, runOnJS, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withSequence, withTiming, withDelay } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { PixelFx } from '@/components/fx/PixelFx';
import { useFxQueue } from '@/components/fx/useFxQueue';
import { villageFx } from '@/content/fx';
import { bakedFx } from '@/content/fx.generated';

import { villageArt, villageAtmosphere as A, villageBoxes, villageDayHours, villageFrieze as F, villageGlows, villageHotspots, villageLabels, innSmokeEmitters, villageNames, type VillageBuilding } from '@/content/village';
import { villageLayout as computeLayout } from '@/game/village/layout';
import type { InnTier } from '@/game/types';
import { bronze, ui } from '@/theme';

import { BronzeFrame } from '../BronzeFrame';
import { Text } from '../Text';

// The guild hall's village frieze: a long pixel-art strip the player pans
// freely. All art is in world units (1 wu = 2 pt) and rendered at exactly
// box × 2 pt, so the density PNGs land with no resampling. Layers, back to
// front: backdrop tiles, glows, buildings, their lit windows, chimney smoke,
// fog, then the tap targets with their name tags.

type Props = {
  /** The inn's stage; the sprite swaps in place (same box) with a short cross-fade. */
  tier: InnTier;
  /** The building whose panel is open (its tag stays highlighted), or null on the roster. */
  open: VillageBuilding | null;
  /** Tapping a building: the parent opens its panel, or closes it when it is `open` already. */
  onSelect: (b: VillageBuilding) => void;
};

const P = F.pointsPerWu;
const H_PT = F.heightWu * P;

/** The player's pan position, kept for the session (not persisted). */
let rememberedX: number | null = null;

const cxOf = (l: ReturnType<typeof computeLayout>, b: VillageBuilding) =>
  b === 'inn' ? l.inn.cx : b === 'shop' ? l.shop.cx : l.sites.find((s) => s.id === b)!.cx;

const clampX = (x: number, l: ReturnType<typeof computeLayout>, frameWidth: number) =>
  Math.max(0, Math.min(x, l.width * P - frameWidth));

/** Day when the device's local hour is in [start, end). */
const isDay = () => {
  const h = new Date().getHours();
  return h >= villageDayHours.start && h < villageDayHours.end;
};

export function VillageFrieze({ tier, open, onSelect }: Props) {
  const reduceMotion = useReducedMotion();
  // The frieze is full-width, so the window width is the frame width; onLayout keeps it honest on rotation.
  const { width: windowWidth } = useWindowDimensions();
  const [frameWidth, setFrameWidth] = useState(windowWidth);
  const [day, setDay] = useState(isDay);
  const [focused, setFocused] = useState(true);
  const fx = useFxQueue();
  const playFx = fx.play;
  const scrollRef = useRef<ScrollViewInstance>(null);
  const appliedOffset = useRef(false);
  const layout = useMemo(() => (frameWidth > 0 ? computeLayout(frameWidth / P, tier) : null), [frameWidth, tier]);

  // Day or night follows the device clock, re-checked when the screen gains focus; the sky's life rests while it's away.
  useFocusEffect(
    useCallback(() => {
      setDay(isDay());
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );

  // The starting offset, without animation or a visible jump: contentOffset on iOS, a scrollTo once the
  // content is laid out on Android. The player's pan position from earlier in the session wins.
  const initialX = layout ? clampX((rememberedX ?? cxOf(layout, 'inn') * P - frameWidth / 2), layout, frameWidth) : 0;

  // The candlelight flicker: one shared value steps between full and dim over the loop, like CSS steps(3).
  const flick = useSharedValue(1);
  useEffect(() => {
    if (reduceMotion) {
      flick.value = 1;
      return;
    }
    const step = (A.flickerSeconds * 1000) / A.flickerSteps;
    flick.value = withRepeat(
      withSequence(withTiming(A.flickerMinOpacity, { duration: step }), withTiming(1, { duration: step }), withTiming(A.flickerMinOpacity, { duration: step })),
      -1,
    );
  }, [reduceMotion, flick]);
  const glowStyle = useAnimatedStyle(() => ({ opacity: flick.value * (day ? A.glowOpacity.day : A.glowOpacity.night) }));
  const lightsStyle = useAnimatedStyle(() => ({ opacity: flick.value * (day ? A.lightsOpacity.day : A.lightsOpacity.night) }));

  // The inn's stage swap: cross-fade the old sprite out over 200 ms. The tier change is caught during
  // render (the documented adjust-state-while-rendering pattern); the effect only animates the shared value.
  const [shownTier, setShownTier] = useState(tier);
  const [prevTier, setPrevTier] = useState<InnTier | null>(null);
  if (shownTier !== tier) {
    setShownTier(tier);
    setPrevTier(reduceMotion ? null : shownTier);
  }
  const innFade = useSharedValue(1);
  const clearPrev = useCallback(() => setPrevTier(null), []);
  useEffect(() => {
    if (prevTier === null) return;
    innFade.value = 0;
    innFade.value = withTiming(1, { duration: 200, easing: Easing.out(Easing.quad) }, (done) => {
      if (done) runOnJS(clearPrev)();
    });
    // Dust at the inn's foot and a brass burst over it, over the cross-fade.
    playFx('inn-dust', villageFx.renovate.dust);
    playFx('inn-burst', villageFx.renovate.burst);
  }, [prevTier, innFade, clearPrev, playFx]);
  const innFadeStyle = useAnimatedStyle(() => ({ opacity: innFade.value }));

  const select = (b: VillageBuilding) => {
    if (!layout) return;
    if (open !== b) scrollRef.current?.scrollTo({ x: clampX(cxOf(layout, b) * P - frameWidth / 2, layout, frameWidth), animated: !reduceMotion });
    onSelect(b);
  };

  if (!layout) return null;

  const tiles = Math.ceil(layout.width / F.backdropTileWu);
  const backdrop = day ? villageArt.backdrop.day : villageArt.backdrop.night;
  const fog = day ? villageArt.fog.day : villageArt.fog.night;
  const inn = villageArt.inn[tier];
  const innPrev = prevTier !== null ? villageArt.inn[prevTier] : null;

  const building = (cx: number, box: { x: number; y: number; w: number; h: number }, source: ImageSourcePropType) => (
    <Image source={source} fadeDuration={0} resizeMode="stretch" style={{ position: 'absolute', left: (cx + box.x) * P, top: box.y * P, width: box.w * P, height: box.h * P }} />
  );
  const glow = (cx: number, g: { x: number; y: number; rx: number; ry: number }) => (
    <Image
      source={villageArt.glow}
      fadeDuration={0}
      resizeMode="stretch"
      style={{ position: 'absolute', left: (cx + g.x - g.rx) * P, top: (g.y - g.ry) * P, width: g.rx * 2 * P, height: g.ry * 2 * P }}
    />
  );

  const targets: { b: VillageBuilding; cx: number; hot: { x: number; y: number; w: number; h: number } }[] = [
    { b: 'inn', cx: layout.inn.cx, hot: villageHotspots.inn[tier] },
    { b: 'shop', cx: layout.shop.cx, hot: villageHotspots.shop },
    ...layout.sites.map((s) => ({ b: s.id, cx: s.cx, hot: villageHotspots.site }) as const),
  ];

  return (
    <BronzeFrame size="large" frameKey="village-frieze" edges={{ top: true, bottom: true, left: false, right: false }} style={styles.frame}>
      <View style={styles.frieze} onLayout={(e: LayoutChangeEvent) => setFrameWidth(e.nativeEvent.layout.width)}>
        <ScrollView
          ref={scrollRef}
          horizontal
          showsHorizontalScrollIndicator={false}
          bounces
          contentOffset={{ x: initialX, y: 0 }}
          scrollEventThrottle={16}
          onScroll={(e) => {
            rememberedX = e.nativeEvent.contentOffset.x;
          }}
          onContentSizeChange={() => {
            // Android ignores contentOffset: apply the starting offset once, without animation.
            if (!appliedOffset.current) {
              appliedOffset.current = true;
              scrollRef.current?.scrollTo({ x: initialX, y: 0, animated: false });
            }
          }}
        >
          <View style={{ width: layout.width * P, height: H_PT }}>
            {/* 1. backdrop tiles, clipped at the world's right edge */}
            {Array.from({ length: tiles }, (_, i) => (
              <Image
                key={i}
                source={backdrop[i % backdrop.length]}
                fadeDuration={0}
                resizeMode="stretch"
                style={{ position: 'absolute', left: i * F.backdropTileWu * P, top: 0, width: Math.min(F.backdropTileWu, layout.width - i * F.backdropTileWu) * P, height: H_PT }}
              />
            ))}
            {/* 1b. now and then a bird (day) or a bat (night) crosses the sky, behind the buildings */}
            <SkyCritter day={day} widthPt={layout.width * P} active={focused && !reduceMotion} />
            {/* 2. warm glows (the only scaled sprite) */}
            <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, glowStyle]}>
              {glow(layout.inn.cx, villageGlows.inn[tier])}
              {glow(layout.shop.cx, villageGlows.shop)}
              {glow(layout.lamp.cx, villageGlows.lamp)}
            </Animated.View>
            {/* 3. buildings */}
            {building(layout.sites[0].cx, villageBoxes.rubble, villageArt.rubble.west)}
            {building(layout.sites[1].cx, villageBoxes.rubble, villageArt.rubble.east)}
            {building(layout.lamp.cx, villageBoxes.lamp, villageArt.lamp.base)}
            {building(layout.shop.cx, villageBoxes.shop, villageArt.shop.base)}
            {prevTier === null ? (
              building(layout.inn.cx, villageBoxes.inn, inn.base)
            ) : (
              <>
                {building(layout.inn.cx, villageBoxes.inn, innPrev!.base)}
                <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, innFadeStyle]}>
                  {building(layout.inn.cx, villageBoxes.inn, inn.base)}
                </Animated.View>
              </>
            )}
            {/* 4. lit windows and lanterns, flickering on their own layer */}
            <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, lightsStyle]}>
              {building(layout.shop.cx, villageBoxes.shop, villageArt.shop.lights)}
              {building(layout.lamp.cx, villageBoxes.lamp, villageArt.lamp.lights)}
              {prevTier === null ? (
                building(layout.inn.cx, villageBoxes.inn, inn.lights)
              ) : (
                <>
                  {building(layout.inn.cx, villageBoxes.inn, innPrev!.lights)}
                  <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, innFadeStyle]}>
                    {building(layout.inn.cx, villageBoxes.inn, inn.lights)}
                  </Animated.View>
                </>
              )}
            </Animated.View>
            {/* 5. chimney smoke */}
            {innSmokeEmitters[tier].map(([ex, ey], i) =>
              Array.from({ length: A.smokePuffs }, (_, j) => (
                <SmokePuff key={`${i}-${j}`} x={(layout.inn.cx + ex) * P} y={ey * P} delay={j * A.smokeStaggerSeconds * 1000} reduceMotion={reduceMotion} />
              )),
            )}
            {/* 5b. the inn's renovation */}
            {fx.fxAt('inn-dust', { style: { left: layout.inn.cx * P, top: F.groundY * P } })}
            {fx.fxAt('inn-burst', { style: { left: layout.inn.cx * P, top: villageFx.renovate.burstWu * P } })}
            {/* 6. fog at the two ends of the world (scrolls with it) */}
            <Image source={fog.left} fadeDuration={0} resizeMode="stretch" style={{ position: 'absolute', left: layout.fog.left[0] * P, top: 0, width: (layout.fog.left[1] - layout.fog.left[0]) * P, height: H_PT }} />
            <Image source={fog.right} fadeDuration={0} resizeMode="stretch" style={{ position: 'absolute', left: layout.fog.right[0] * P, top: 0, width: (layout.fog.right[1] - layout.fog.right[0]) * P, height: H_PT }} />
            {/* 7. tap targets and name tags */}
            {targets.map(({ b, cx, hot }) => {
              const shown = b === 'inn' || open === b;
              return (
                <Pressable
                  key={b}
                  accessibilityRole="button"
                  accessibilityLabel={villageLabels[b]}
                  hitSlop={6}
                  onPress={() => select(b)}
                  style={{ position: 'absolute', left: (cx + hot.x) * P, top: hot.y * P, width: hot.w * P, height: hot.h * P }}
                >
                  {shown ? (
                    <View style={styles.tagAnchor}>
                      <View style={[styles.tag, open === b && styles.tagOn]}>
                        <Text style={[styles.tagText, open === b && styles.tagTextOn]}>{b === 'inn' ? villageNames.inn : b === 'shop' ? villageNames.shop : villageNames.site}</Text>
                      </View>
                    </View>
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        </ScrollView>
      </View>
    </BronzeFrame>
  );
}

const between = ([lo, hi]: [number, number]) => lo + Math.random() * (hi - lo);

/**
 * Now and then a bird (by day) or a bat (by night) flies across the whole
 * world, at a random height in the sky band, then a random while passes
 * before the next. Cosmetic randomness only. Mounted only while it flies.
 */
function SkyCritter({ day, widthPt, active }: { day: boolean; widthPt: number; active: boolean }) {
  const [flight, setFlight] = useState<{ top: number } | null>(null);
  const first = useRef(true);
  const x = useSharedValue(0);
  const name = day ? villageFx.sky.day : villageFx.sky.night;
  const frameW = bakedFx[name].frame[0];
  const land = useCallback(() => setFlight(null), []);

  // Between flights: wait, then take off.
  useEffect(() => {
    if (!active || flight) return;
    const wait = between(first.current ? villageFx.firstWaitSeconds : villageFx.waitSeconds);
    first.current = false;
    const timer = setTimeout(() => setFlight({ top: between(villageFx.skyWu) * P }), wait * 1000);
    return () => clearTimeout(timer);
  }, [active, flight]);

  // A flight: from off the world's left edge to off its right edge.
  useEffect(() => {
    if (!flight) return;
    x.set(-frameW);
    x.set(
      withTiming(widthPt + frameW, { duration: villageFx.flightSeconds * 1000, easing: Easing.linear }, (done) => {
        if (done) scheduleOnRN(land);
      }),
    );
    return () => cancelAnimation(x);
  }, [flight, widthPt, frameW, x, land]);

  const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  if (!flight || !active) return null;
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, top: flight.top }, style]}>
      <PixelFx name={name} mode="loop" style={{ left: 0, top: 0 }} />
    </Animated.View>
  );
}

/** One smoke puff: a 4 s loop rising from its emitter, started `delay` ms in. */
function SmokePuff({ x, y, delay, reduceMotion }: { x: number; y: number; delay: number; reduceMotion: boolean }) {
  const opacity = useSharedValue(0);
  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  useEffect(() => {
    if (reduceMotion) {
      opacity.value = A.smokeStillOpacity;
      return;
    }
    const loop = A.smokeLoopSeconds * 1000;
    opacity.value = withDelay(delay, withRepeat(withSequence(withTiming(A.smokePeakOpacity, { duration: loop * 0.2 }), withTiming(0, { duration: loop * 0.8 })), -1));
    tx.value = withDelay(delay, withRepeat(withTiming(A.smokeRisePt.x, { duration: loop, easing: Easing.linear }), -1));
    ty.value = withDelay(delay, withRepeat(withTiming(A.smokeRisePt.y, { duration: loop, easing: Easing.linear }), -1));
  }, [delay, reduceMotion, opacity, tx, ty]);
  const style = useAnimatedStyle(() => ({ opacity: opacity.value, transform: [{ translateX: tx.value }, { translateY: ty.value }] }));
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: x - 6, top: y - 6 }, style]}>
      <Image source={villageArt.smoke} fadeDuration={0} resizeMode="stretch" style={{ width: 12, height: 12 }} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  frame: { height: H_PT },
  frieze: { height: H_PT, overflow: 'hidden' },
  tagAnchor: { position: 'absolute', left: 0, right: 0, bottom: '100%', marginBottom: 4, alignItems: 'center' },
  tag: {
    backgroundColor: ui.outline,
    borderWidth: 1,
    borderColor: bronze.body,
    paddingHorizontal: 7,
    paddingVertical: 1,
  },
  tagOn: { backgroundColor: '#2A1F12' },
  tagText: { fontSize: 11.5, color: bronze.highlight },
  tagTextOn: { color: '#FFD27A' },
});
