import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, View, useWindowDimensions, type ImageSourcePropType, type LayoutChangeEvent, type ScrollViewInstance } from 'react-native';
import Animated, { Easing, cancelAnimation, runOnJS, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withSequence, withTiming, withDelay, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { PixelFx } from '@/components/fx/PixelFx';
import { useFxQueue } from '@/components/fx/useFxQueue';
import { useScreenFocused } from '@/components/fx/useScreenFocused';
import { actOneFx, shopFx, villageFx, workshopFx } from '@/content/fx';
import { bakedFx } from '@/content/fx.generated';

import { sitePanel, villageArt, villageAtmosphere as A, villageBoxes, villageDayHours, villageFrieze as F, villageGlows, villageHotspots, villageLabels, innSmokeEmitters, kitchenSmoke, workshopSmokeEmitters, villageNames, type ShopStage, type VillageBuilding } from '@/content/village';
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

/** The west site's workshop: which stage to show, with its progress for the tag. */
export type WorkshopView = { state: 'none' | 'building' | 'built'; done: number; needed: number };

type Props = {
  /** The inn's stage; the sprite swaps in place (same box) with a short cross-fade. */
  tier: InnTier;
  /** The building whose panel is open (its tag stays highlighted), or null on the roster. */
  open: VillageBuilding | null;
  /** Tapping a building: the parent opens its panel, or closes it when it is `open` already. */
  onSelect: (b: VillageBuilding) => void;
  /** The west site's workshop stage and progress. */
  workshop: WorkshopView;
  /** Glide to this building once when it changes (the build tutorial, the workshop's reveal). */
  glideTo?: VillageBuilding | null;
  /** Keep this building's tag lit (the build tutorial). */
  highlight?: VillageBuilding | null;
  /** The shop's tier, so an upgrade can burst over it. */
  shopTier?: number;
  /** The inn is lit (after Odda): before that, no lights layer and no smoke. */
  lit?: boolean;
  /** The shop spot's stage: the empty plot before Marrow's rescue, his cart at shop tier 0, the building from tier 1 up. */
  shopStage?: ShopStage;
  /** The kitchen is open: the inn's chimney gets a second, thicker plume. */
  kitchen?: boolean;
};

const P = F.pointsPerWu;
const H_PT = F.heightWu * P;

/** The player's pan position, kept for the session (not persisted). */
let rememberedX: number | null = null;

/** Whether the one-off nav-glint over Marrow's cart has played this session (not persisted). */
let cartGlinted = false;

const cxOf = (l: ReturnType<typeof computeLayout>, b: VillageBuilding) =>
  b === 'inn' ? l.inn.cx : b === 'shop' ? l.shop.cx : l.sites.find((s) => s.id === b)!.cx;

const clampX = (x: number, l: ReturnType<typeof computeLayout>, frameWidth: number) =>
  Math.max(0, Math.min(x, l.width * P - frameWidth));

/** Day when the device's local hour is in [start, end). */
const isDay = () => {
  const h = new Date().getHours();
  return h >= villageDayHours.start && h < villageDayHours.end;
};

export function VillageFrieze({ tier, open, onSelect, workshop, glideTo, highlight, shopTier, lit = true, shopStage = 'building', kitchen = false }: Props) {
  const reduceMotion = useReducedMotion();
  // The frieze is full-width, so the window width is the frame width; onLayout keeps it honest on rotation.
  const { width: windowWidth } = useWindowDimensions();
  const [frameWidth, setFrameWidth] = useState(windowWidth);
  const [day, setDay] = useState(isDay);
  const focused = useScreenFocused();
  const fx = useFxQueue();
  const playFx = fx.play;
  const scrollRef = useRef<ScrollViewInstance>(null);
  const appliedOffset = useRef(false);
  const layout = useMemo(() => (frameWidth > 0 ? computeLayout(frameWidth / P, tier) : null), [frameWidth, tier]);

  // Day or night follows the device clock, re-checked when the screen gains focus; the sky's life rests while it's away.
  useFocusEffect(useCallback(() => setDay(isDay()), []));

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

  // The workshop's stage swap on the west site: same cross-fade as the inn, with the
  // renovation treatment (dust at the site's foot, a brass burst over it).
  const [shownWs, setShownWs] = useState(workshop.state);
  const [prevWs, setPrevWs] = useState<WorkshopView['state'] | null>(null);
  if (shownWs !== workshop.state) {
    setShownWs(workshop.state);
    setPrevWs(reduceMotion ? null : shownWs);
  }
  const wsFade = useSharedValue(1);
  const clearPrevWs = useCallback(() => setPrevWs(null), []);
  useEffect(() => {
    if (prevWs === null) return;
    wsFade.value = 0;
    wsFade.value = withTiming(1, { duration: 200, easing: Easing.out(Easing.quad) }, (done) => {
      if (done) runOnJS(clearPrevWs)();
    });
    // Grey dust rolling off the west site, a brass burst over it, over the cross-fade.
    playFx('ws-dust', workshopFx.renovate.dust);
    playFx('ws-burst', workshopFx.renovate.burst);
  }, [prevWs, wsFade, clearPrevWs, playFx]);
  const wsFadeStyle = useAnimatedStyle(() => ({ opacity: wsFade.value }));

  // The shop spot's stage swap (plot → cart on Marrow's rescue, cart → building on the tier 1
  // upgrade): same cross-fade as the inn, with dust at the spot's foot. The rescue also gets
  // part 3's one-off nav-glint over the cart; the upgrade's burst is the shopTier effect below.
  const [shownShop, setShownShop] = useState(shopStage);
  const [prevShop, setPrevShop] = useState<ShopStage | null>(null);
  if (shownShop !== shopStage) {
    setShownShop(shopStage);
    setPrevShop(reduceMotion ? null : shownShop);
  }
  const shopFade = useSharedValue(1);
  const clearPrevShop = useCallback(() => setPrevShop(null), []);
  useEffect(() => {
    if (prevShop === null) return;
    shopFade.value = 0;
    shopFade.value = withTiming(1, { duration: 200, easing: Easing.out(Easing.quad) }, (done) => {
      if (done) runOnJS(clearPrevShop)();
    });
    playFx('shop-dust', villageFx.renovate.dust);
    if (shopStage === 'cart' && !cartGlinted) {
      cartGlinted = true;
      playFx('cart-glint', actOneFx.shopOpen);
    }
  }, [prevShop, shopStage, shopFade, clearPrevShop, playFx]);
  const shopFadeStyle = useAnimatedStyle(() => ({ opacity: shopFade.value }));

  // The one-off glint over the cart the first time the hall shows it after Marrow's rescue
  // (when the frieze mounted already at the cart stage, the swap above never ran).
  useEffect(() => {
    if (shopStage === 'cart' && !cartGlinted) {
      cartGlinted = true;
      playFx('cart-glint', actOneFx.shopOpen);
    }
  }, [shopStage, playFx]);

  // Whether the shop spot is on screen, so the cart lantern's loops can rest while it is scrolled away.
  const [cartVisible, setCartVisible] = useState(true);
  const noteScroll = useCallback(
    (x: number, l: ReturnType<typeof computeLayout>, frameW: number) => {
      rememberedX = x;
      const left = (l.shop.cx + villageBoxes.shop.cart.x) * P - x;
      const right = left + villageBoxes.shop.cart.w * P;
      const visible = right > -40 && left < frameW + 40;
      setCartVisible((v) => (v === visible ? v : visible));
    },
    [],
  );

  // While the workshop is under construction, now and then a small brass spark at
  // the frame, as if someone were hammering. Pauses when the hall isn't focused.
  useEffect(() => {
    if (workshop.state !== 'building' || !focused || reduceMotion || !layout) return;
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      playFx('ws-hammer', workshopFx.hammer);
      timer = setTimeout(tick, between(workshopFx.hammerWaitSeconds) * 1000);
    };
    timer = setTimeout(tick, between(workshopFx.hammerWaitSeconds) * 1000);
    return () => clearTimeout(timer);
  }, [workshop.state, focused, reduceMotion, layout, playFx]);

  // The shop's upgrade: a brass burst over the shop building, once per tier change.
  const shownShopTier = useRef(shopTier ?? 0);
  useEffect(() => {
    if (shopTier === undefined || shopTier === shownShopTier.current) return;
    shownShopTier.current = shopTier;
    playFx('shop-burst', shopFx.upgradeBurst);
  }, [shopTier, playFx]);

  // The inn lights up once Odda is rescued: the existing lights cross-fade in and the smoke starts, with the renovation burst once.
  const wasLit = useRef(lit);
  useEffect(() => {
    if (lit && !wasLit.current) {
      playFx('inn-dust', villageFx.renovate.dust);
      playFx('inn-burst', villageFx.renovate.burst);
    }
    wasLit.current = lit;
  }, [lit, playFx]);

  // Glide to a building once when `glideTo` changes (no onSelect: the panel isn't opened).
  const glidedTo = useRef<VillageBuilding | null>(null);
  useEffect(() => {
    if (glideTo && glideTo !== glidedTo.current && layout) {
      glidedTo.current = glideTo;
      scrollRef.current?.scrollTo({ x: clampX(cxOf(layout, glideTo) * P - frameWidth / 2, layout, frameWidth), animated: !reduceMotion });
    }
  }, [glideTo, layout, frameWidth, reduceMotion]);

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

  // The west site's sprite: the rubble until the workshop rises, then its stage (both stages share one box).
  const wsStage = workshop.state === 'built' ? 1 : 0;
  const wsSprite = workshop.state === 'none' ? { base: villageArt.rubble.west, lights: null } : villageArt.workshop[wsStage];
  const wsPrevSprite = prevWs === null ? null : prevWs === 'none' ? { base: villageArt.rubble.west, lights: null } : villageArt.workshop[prevWs === 'built' ? 1 : 0];
  const wsBox = workshop.state === 'none' ? villageBoxes.rubble : villageBoxes.workshop;
  const wsPrevBox = prevWs === null || prevWs === 'none' ? villageBoxes.rubble : villageBoxes.workshop;
  const westTag =
    workshop.state === 'none' ? sitePanel.tags.empty : workshop.state === 'building' ? sitePanel.tags.building(workshop.done, workshop.needed) : sitePanel.tags.built;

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

  // The shop spot's stage: the empty plot has no tap target; the cart and the building do.
  const shopHot = villageHotspots.shop[shopStage];
  const targets: { b: VillageBuilding; cx: number; hot: { x: number; y: number; w: number; h: number } }[] = [
    { b: 'inn', cx: layout.inn.cx, hot: villageHotspots.inn[tier] },
    ...(shopHot ? [{ b: 'shop' as const, cx: layout.shop.cx, hot: shopHot }] : []),
    ...layout.sites.map((s) => ({
      b: s.id,
      cx: s.cx,
      hot: s.id === 'west' && workshop.state !== 'none' ? villageHotspots.workshop[wsStage] : villageHotspots.site,
    }) as const),
  ];

  /** The shop spot's base sprite and box for a stage (the plot and the cart share one box). */
  const shopSprite = (stage: ShopStage) => (stage === 'plot' ? villageArt.shop.plot : stage === 'cart' ? villageArt.shop.cart.base : villageArt.shop.building.base);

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
            if (layout) noteScroll(e.nativeEvent.contentOffset.x, layout, frameWidth);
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
              {/* The shop spot's glow, behind the buildings like the others: the building's, or the cart's pool on its lantern; the plot has none. */}
              {shopStage === 'building' ? glow(layout.shop.cx, villageGlows.shop.building!) : shopStage === 'cart' ? glow(layout.shop.cx, villageGlows.shop.cart!) : null}
              {glow(layout.lamp.cx, villageGlows.lamp)}
              {workshop.state !== 'none' ? glow(layout.sites[0].cx, villageGlows.workshop[wsStage]) : null}
            </Animated.View>
            {/* 3. buildings */}
            {prevWs === null ? (
              building(layout.sites[0].cx, wsBox, wsSprite.base)
            ) : (
              <>
                {building(layout.sites[0].cx, wsPrevBox, wsPrevSprite!.base)}
                <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, wsFadeStyle]}>
                  {building(layout.sites[0].cx, wsBox, wsSprite.base)}
                </Animated.View>
              </>
            )}
            {building(layout.sites[1].cx, villageBoxes.rubble, villageArt.rubble.east)}
            {building(layout.lamp.cx, villageBoxes.lamp, villageArt.lamp.base)}
            {/* The shop spot's stage: plot, cart or building, cross-faded on a swap (the plot and the cart share one box). */}
            {prevShop === null ? (
              building(layout.shop.cx, villageBoxes.shop[shopStage], shopSprite(shopStage))
            ) : (
              <>
                {building(layout.shop.cx, villageBoxes.shop[prevShop], shopSprite(prevShop))}
                <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, shopFadeStyle]}>
                  {building(layout.shop.cx, villageBoxes.shop[shopStage], shopSprite(shopStage))}
                </Animated.View>
              </>
            )}
            {/* Marrow's cart lantern hangs from the cart's pole and swings (it fades with the cart's stage). */}
            {prevShop === 'cart' && shopStage !== 'cart' ? (
              <CartLantern cx={layout.shop.cx} flick={flick} day={day} active={focused && cartVisible} reduceMotion={reduceMotion} />
            ) : null}
            {shopStage === 'cart' ? (
              prevShop === null ? (
                <CartLantern cx={layout.shop.cx} flick={flick} day={day} active={focused && cartVisible} reduceMotion={reduceMotion} />
              ) : (
                <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, shopFadeStyle]}>
                  <CartLantern cx={layout.shop.cx} flick={flick} day={day} active={focused && cartVisible} reduceMotion={reduceMotion} />
                </Animated.View>
              )
            ) : null}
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
            {/* 4. lit windows and lanterns, flickering on their own layer (the inn's only once it is lit) */}
            <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, lightsStyle]}>
              {/* Only the shop building has a lights layer; the cart's lantern lights swing with the lantern. */}
              {shopStage === 'building' || prevShop === 'building' ? (
                <>
                  {prevShop === 'building' ? building(layout.shop.cx, villageBoxes.shop.building, villageArt.shop.building.lights) : null}
                  {shopStage === 'building' ? (
                    prevShop === null ? (
                      building(layout.shop.cx, villageBoxes.shop.building, villageArt.shop.building.lights)
                    ) : (
                      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, shopFadeStyle]}>
                        {building(layout.shop.cx, villageBoxes.shop.building, villageArt.shop.building.lights)}
                      </Animated.View>
                    )
                  ) : null}
                </>
              ) : null}
              {building(layout.lamp.cx, villageBoxes.lamp, villageArt.lamp.lights)}
              {wsSprite.lights
                ? prevWs === null || wsPrevSprite!.lights === null ? (
                    building(layout.sites[0].cx, wsBox, wsSprite.lights)
                  ) : (
                    <>
                      {wsPrevSprite!.lights ? building(layout.sites[0].cx, wsPrevBox, wsPrevSprite!.lights) : null}
                      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, wsFadeStyle]}>
                        {building(layout.sites[0].cx, wsBox, wsSprite.lights)}
                      </Animated.View>
                    </>
                  )
                : null}
              {lit ? (
                prevTier === null ? (
                  building(layout.inn.cx, villageBoxes.inn, inn.lights)
                ) : (
                  <>
                    {building(layout.inn.cx, villageBoxes.inn, innPrev!.lights)}
                    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, innFadeStyle]}>
                      {building(layout.inn.cx, villageBoxes.inn, inn.lights)}
                    </Animated.View>
                  </>
                )
              ) : null}
            </Animated.View>
            {/* 5. chimney smoke (the inn's only once it is lit); the kitchen's thicker plume joins once it opens */}
            {lit
              ? innSmokeEmitters[tier].map(([ex, ey], i) =>
                  Array.from({ length: A.smokePuffs }, (_, j) => (
                    <SmokePuff key={`${i}-${j}`} x={(layout.inn.cx + ex) * P} y={ey * P} delay={j * A.smokeStaggerSeconds * 1000} reduceMotion={reduceMotion} />
                  )),
                )
              : null}
            {lit && kitchen
              ? Array.from({ length: A.smokePuffs }, (_, j) => (
                  <SmokePuff key={`kitchen-${j}`} x={(layout.inn.cx + kitchenSmoke.emitter[0]) * P} y={kitchenSmoke.emitter[1] * P} delay={j * A.smokeStaggerSeconds * 1000} reduceMotion={reduceMotion} size={kitchenSmoke.puffPt} />
                ))
              : null}
            {workshop.state !== 'none'
              ? workshopSmokeEmitters[wsStage].map(([ex, ey], i) =>
                  Array.from({ length: A.smokePuffs }, (_, j) => (
                    <SmokePuff key={`ws-${i}-${j}`} x={(layout.sites[0].cx + ex) * P} y={ey * P} delay={j * A.smokeStaggerSeconds * 1000} reduceMotion={reduceMotion} />
                  )),
                )
              : null}
            {/* 5b. the inn's renovation, the workshop's stage swap and hammering, the shop's upgrade */}
            {fx.fxAt('inn-dust', { style: { left: layout.inn.cx * P, top: F.groundY * P } })}
            {fx.fxAt('inn-burst', { style: { left: layout.inn.cx * P, top: villageFx.renovate.burstWu * P } })}
            {fx.fxAt('ws-dust', { style: { left: layout.sites[0].cx * P, top: F.groundY * P } })}
            {fx.fxAt('ws-burst', { style: { left: layout.sites[0].cx * P, top: workshopFx.renovate.burstWu * P } })}
            {fx.fxAt('ws-hammer', { style: { left: (layout.sites[0].cx + workshopFx.hammerWu[0]) * P, top: workshopFx.hammerWu[1] * P } })}
            {fx.fxAt('shop-burst', { style: { left: layout.shop.cx * P, top: shopFx.upgradeBurstWu * P } })}
            {fx.fxAt('shop-dust', { style: { left: layout.shop.cx * P, top: F.groundY * P } })}
            {fx.fxAt('cart-glint', { style: { left: (layout.shop.cx + villageFx.cartLantern.glintWu[0]) * P, top: villageFx.cartLantern.glintWu[1] * P } })}
            {/* 6. fog at the two ends of the world (scrolls with it) */}
            <Image source={fog.left} fadeDuration={0} resizeMode="stretch" style={{ position: 'absolute', left: layout.fog.left[0] * P, top: 0, width: (layout.fog.left[1] - layout.fog.left[0]) * P, height: H_PT }} />
            <Image source={fog.right} fadeDuration={0} resizeMode="stretch" style={{ position: 'absolute', left: layout.fog.right[0] * P, top: 0, width: (layout.fog.right[1] - layout.fog.right[0]) * P, height: H_PT }} />
            {/* 7. tap targets and name tags */}
            {targets.map(({ b, cx, hot }) => {
              const shown = b === 'inn' || open === b || highlight === b;
              const tagText = b === 'inn' ? villageNames.inn : b === 'shop' ? (shopStage === 'cart' ? villageNames.cart : villageNames.shop) : b === 'west' ? westTag : villageNames.site;
              const label = b === 'shop' ? (shopStage === 'cart' ? villageLabels.shopCart : villageLabels.shop) : b === 'west' ? westTag : villageLabels[b];
              return (
                <Pressable
                  key={b}
                  accessibilityRole="button"
                  accessibilityLabel={label}
                  hitSlop={6}
                  onPress={() => select(b)}
                  style={{ position: 'absolute', left: (cx + hot.x) * P, top: hot.y * P, width: hot.w * P, height: hot.h * P }}
                >
                  {shown ? (
                    <View style={styles.tagAnchor}>
                      <View style={[styles.tag, (open === b || highlight === b) && styles.tagOn]}>
                        <Text style={[styles.tagText, (open === b || highlight === b) && styles.tagTextOn]}>{tagText}</Text>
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
function SmokePuff({ x, y, delay, reduceMotion, size = 12 }: { x: number; y: number; delay: number; reduceMotion: boolean; size?: number }) {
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
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: x - size / 2, top: y - size / 2 }, style]}>
      <Image source={villageArt.smoke} fadeDuration={0} resizeMode="stretch" style={{ width: size, height: size }} />
    </Animated.View>
  );
}

/**
 * Marrow's cart lantern: the lantern sprite swings from its hook — the top centre of its box —
 * with its lit glass and the pixelfx flame moving together (the warm glow pool stays in the
 * frieze's glow layer, behind the cart like the other buildings' glows). The rotation
 * is a translate–rotate–translate around that pivot (transformOrigin isn't reliable on every
 * platform). Hangs straight when the hall isn't focused, the cart is scrolled off screen, or
 * motion is reduced; the flame's loop then holds its still frame, as PixelFx does anyway.
 */
function CartLantern({ cx, flick, day, active, reduceMotion }: { cx: number; flick: SharedValue<number>; day: boolean; active: boolean; reduceMotion: boolean }) {
  const { swingDegrees, swingSeconds, gustDegrees, gustWaitSeconds } = A.cartLantern;
  const box = villageBoxes.shop.lantern;
  const swing = useSharedValue(0);

  // The pendulum — one full swing (there and back) every swingSeconds, eased with a sine — and
  // now and then one stronger gust for a cycle, then back to the pendulum.
  useEffect(() => {
    if (!active || reduceMotion) {
      cancelAnimation(swing);
      swing.value = 0;
      return;
    }
    const half = (swingSeconds * 1000) / 2;
    const ease = Easing.inOut(Easing.sin);
    const pendulum = () => {
      swing.value = withRepeat(withSequence(withTiming(swingDegrees, { duration: half, easing: ease }), withTiming(-swingDegrees, { duration: half, easing: ease })), -1);
    };
    pendulum();
    let timer: ReturnType<typeof setTimeout>;
    const gust = () => {
      cancelAnimation(swing);
      swing.value = withSequence(
        withTiming(gustDegrees, { duration: half, easing: ease }),
        withTiming(-gustDegrees, { duration: half, easing: ease }),
        withTiming(gustDegrees, { duration: half, easing: ease }, (done) => {
          if (done) scheduleOnRN(pendulum);
        }),
      );
      timer = setTimeout(gust, between(gustWaitSeconds) * 1000);
    };
    timer = setTimeout(gust, between(gustWaitSeconds) * 1000);
    return () => {
      clearTimeout(timer);
      cancelAnimation(swing);
    };
  }, [active, reduceMotion, swing, swingDegrees, swingSeconds, gustDegrees, gustWaitSeconds]);

  // Rotate around the hook: the top centre of the lantern's box. RN rotates around the view's
  // centre, so shift up by half the height, rotate, and shift back.
  const halfH = (box.h * P) / 2;
  const swingStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: -halfH }, { rotate: `${swing.value}deg` }, { translateY: halfH }],
  }));
  const lightsStyle = useAnimatedStyle(() => ({ opacity: flick.value * (day ? A.lightsOpacity.day : A.lightsOpacity.night) }));

  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: (cx + box.x) * P, top: box.y * P, width: box.w * P, height: box.h * P }, swingStyle]}>
      {/* The lantern's warm pool stays in the frieze's glow layer, behind the cart like the other buildings' glows. */}
      <Image source={villageArt.shop.cart.lantern} fadeDuration={0} resizeMode="stretch" style={{ width: box.w * P, height: box.h * P }} />
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, lightsStyle]}>
        <Image source={villageArt.shop.cart.lanternLights} fadeDuration={0} resizeMode="stretch" style={{ width: box.w * P, height: box.h * P }} />
      </Animated.View>
      {/* The flame in the 3×5 wu glass, its baked pivot (the wick) landing on the glass's bottom centre (3.5, 8) wu in the lantern's box; PixelFx subtracts the pivot itself. */}
      <PixelFx name={villageFx.cartLantern.flame} mode="loop" paused={!active} style={{ left: 3.5 * P, top: 8 * P }} />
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
