/* eslint-disable react-hooks/immutability -- the wipe's working state (current plate, stroke buffer) lives in one store that only PanResponder handlers and timers touch, never the render. */
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { memo, useMemo, useState } from 'react';
import { PanResponder, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BronzeFrame } from '@/components/BronzeFrame';
import { Button } from '@/components/Button';
import { useFxQueue } from '@/components/fx/useFxQueue';
import { GameIcon } from '@/components/GameIcon';
import { HpBar } from '@/components/HpBar';
import { Panel } from '@/components/Panel';
import { Text } from '@/components/Text';
import { dishesRules, dishesText, grimeColors, plateKinds } from '@/content/dishes';
import { guildFx } from '@/content/fx';
import { heroClasses } from '@/content/heroes';
import { villageNames } from '@/content/village';
import { canWashUp, cleanliness, dealPlates, washUpHeal, isClean, onPlate, wipe, type GridPos, type Plate } from '@/game/taverns/dishes';
import { woundsOf } from '@/game/taverns/heal';
import { heroStats } from '@/game/team/team';
import { useGameStore } from '@/store/gameStore';
import { bronze, ui } from '@/theme';

/** The grime's opacity, quantized to pixel-crisp steps. */
const grimeOpacity = (dirt: number) => (dirt > 0.66 ? 1 : dirt > 0.33 ? 0.66 : 0.33);

/** One grime cell; memoized so a wipe re-renders only the cells it touched. */
const GrimeCell = memo(function GrimeCell({ x, y, size, color, dirt }: { x: number; y: number; size: number; color: string; dirt: number }) {
  const opacity = grimeOpacity(dirt);
  if (opacity <= 0) return null;
  return <View style={{ position: 'absolute', left: x * size, top: y * size, width: size, height: size, backgroundColor: color, opacity }} pointerEvents="none" />;
});

/** The plate's static face: rim, ring and well cells of the inscribed circle, bevelled. */
function plateFace(kind: Plate['kind'], cell: number) {
  const g = dishesRules.grid;
  const c = (g - 1) / 2;
  const colors = plateKinds[kind];
  const cells = [];
  for (let y = 0; y < g; y++) {
    for (let x = 0; x < g; x++) {
      if (!onPlate(x, y)) continue;
      const d = Math.hypot(x - c, y - c);
      const edge = (x - c) + (y - c);
      const color = d > g / 2 - 1.2 ? (edge <= -2 ? colors.light : edge >= 2 ? colors.dark : colors.rim) : d > g / 2 - 3 ? colors.ring : colors.well;
      cells.push(<View key={`${x},${y}`} style={{ position: 'absolute', left: x * cell, top: y * cell, width: cell, height: cell, backgroundColor: color }} pointerEvents="none" />);
    }
  }
  return cells;
}

/** A small disc for the stack / the drying rack. */
function plateDisc(kind: Plate['kind'], size: number) {
  const colors = plateKinds[kind];
  return <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.well, borderWidth: 2, borderColor: colors.rim }} />;
}

export default function Dishes() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const { width } = useWindowDimensions();
  const profile = useGameStore((s) => s.profile);
  const updateProfile = useGameStore((s) => s.updateProfile);
  // The stack is dealt from the guild's seed and run count, so a wipe replays the same plates.
  const plates = useMemo(() => (profile ? dealPlates(`${profile.seed}|${profile.runsPlayed}`) : []), [profile]);
  const [index, setIndex] = useState(0);
  const [plate, setPlate] = useState<Plate | null>(() => (plates.length > 0 ? plates[0] : null));
  const [finished, setFinished] = useState(false);
  const [healed, setHealed] = useState<string[]>([]);
  const [handingOff, setHandingOff] = useState(false);
  const [cloth, setCloth] = useState<{ x: number; y: number } | null>(null);
  const fx = useFxQueue();
  // The plate's pixel size, snapped so a grid cell is a whole number of points.
  const cell = Math.max(2, Math.floor((width * 0.6) / dishesRules.grid));
  const platePx = cell * dishesRules.grid;

  // Working state in one memoized store, read only from event handlers and timers.
  const store = useMemo(
    () => ({
      plate: plates.length > 0 ? plates[0] : (null as Plate | null),
      index: 0,
      handingOff: false,
      finished: false,
      last: null as GridPos | null,
      pending: [] as { from: GridPos; to: GridPos }[],
      frame: null as number | null,
    }),
    [plates],
  );
  const applyPlate = (next: Plate) => {
    store.plate = next;
    setPlate(next);
  };
  const toGrid = (locationX: number, locationY: number): GridPos => ({ x: (locationX / platePx) * dishesRules.grid, y: (locationY / platePx) * dishesRules.grid });

  /** A plate at the target is done: a little shine, a haptic, then the next one (or the patch-up). */
  const handOff = () => {
    if (store.handingOff || store.finished) return;
    store.handingOff = true;
    setHandingOff(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    // A splash of rinse water over the clean plate.
    fx.play('plate', guildFx.plateDone);
    setTimeout(() => {
      store.handingOff = false;
      setHandingOff(false);
      const i = store.index;
      if (i + 1 >= plates.length) {
        store.finished = true;
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        const healedIds = profile ? profile.roster.heroes.filter((h) => woundsOf(profile, h.id) > 0).map((h) => h.id) : [];
        updateProfile(washUpHeal);
        setHealed(healedIds);
        setFinished(true);
      } else {
        store.index = i + 1;
        setIndex(i + 1);
        applyPlate(plates[i + 1]);
      }
    }, reduceMotion ? 0 : 450);
  };

  // Wiping: stroke segments are applied at most once per frame.
  const flush = () => {
    store.frame = null;
    const segments = store.pending;
    store.pending = [];
    if (segments.length === 0 || !store.plate) return;
    const next = segments.reduce((acc, s) => wipe(acc, s.from, s.to), store.plate);
    applyPlate(next);
    if (isClean(next)) handOff();
  };
  const schedule = () => {
    if (store.frame === null) store.frame = requestAnimationFrame(flush);
  };
  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: (e) => {
          const p = toGrid(e.nativeEvent.locationX, e.nativeEvent.locationY);
          if (!onPlate(p.x, p.y) || store.handingOff) return false;
          store.last = p;
          setCloth({ x: e.nativeEvent.locationX, y: e.nativeEvent.locationY });
          return true;
        },
        onMoveShouldSetPanResponder: () => store.last !== null && !store.handingOff,
        onPanResponderMove: (e) => {
          const from = store.last;
          if (!from) return;
          const to = toGrid(e.nativeEvent.locationX, e.nativeEvent.locationY);
          store.last = to;
          setCloth({ x: e.nativeEvent.locationX, y: e.nativeEvent.locationY });
          store.pending.push({ from, to });
          schedule();
        },
        onPanResponderRelease: () => {
          store.last = null;
          setCloth(null);
          if (store.frame !== null) {
            cancelAnimationFrame(store.frame);
            flush();
          }
        },
        onPanResponderTerminate: () => {
          store.last = null;
          setCloth(null);
        },
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [platePx, store],
  );

  /** A screen reader's scrub: a fixed zig-zag down the whole plate. */
  const scrubOnce = () => {
    const g = dishesRules.grid;
    if (!store.plate || store.handingOff) return;
    let q = store.plate;
    for (let k = 0; k < 7; k++) {
      const y = 1 + k * 3;
      q = k % 2 === 0 ? wipe(q, { x: 0, y }, { x: g - 1, y }) : wipe(q, { x: g - 1, y }, { x: 0, y });
    }
    applyPlate(q);
    if (isClean(q)) handOff();
  };

  const face = useMemo(() => (plate ? plateFace(plate.kind, cell) : []), [plate, cell]);

  if (!profile || plates.length === 0 || !plate || (!finished && !canWashUp(profile))) return null;
  const pct = Math.floor(cleanliness(plate) * 100);
  const healedHeroes = healed.flatMap((id) => profile.roster.heroes.filter((h) => h.id === id));

  return (
    <View style={[styles.screen, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 12 }]}>
      <View style={styles.header}>
        <View style={styles.titleBlock}>
          <Text style={styles.title}>{dishesText.title}</Text>
          <Text style={styles.muted}>{villageNames.inn}</Text>
        </View>
        <Button small title="✕" accessibilityLabel="Leave the kitchen" onPress={() => router.back()} />
      </View>
      <Text style={styles.muted}>{dishesText.flavour}</Text>
      {finished ? (
        <Panel style={styles.result}>
          <Text style={styles.resultTitle}>{dishesText.resultTitle}</Text>
          {healedHeroes.map((h) => {
            const stats = heroStats(profile.roster, h);
            return (
              <View key={h.id} style={styles.healedRow}>
                <View style={styles.healedHead}>
                  <GameIcon emoji={heroClasses[h.classId].emoji} icon={heroClasses[h.classId].icon} size={28} />
                  <Text style={styles.healedName}>{h.name}</Text>
                </View>
                <HpBar hp={stats.hp} maxHp={stats.hp} height={14} />
              </View>
            );
          })}
          <Button title={dishesText.resultBack} onPress={() => router.back()} />
        </Panel>
      ) : (
        <>
          <BronzeFrame size="large" frameKey="dishes" style={styles.boardFrame}>
            <View style={styles.board}>
              <View style={styles.stack}>
                {plates.slice(index + 1).map((p, i) => (
                  <View key={i} style={[styles.disc, { marginTop: i === 0 ? 0 : -18 }]}>{plateDisc(p.kind, 26)}</View>
                ))}
              </View>
              <View
                style={[styles.plate, { width: platePx, height: platePx }]}
                pointerEvents={handingOff ? 'none' : 'auto'}
                {...pan.panHandlers}
                accessibilityRole="adjustable"
                accessibilityLabel={dishesText.plateLabel(index + 1, plates.length, pct)}
                accessibilityActions={[{ name: dishesText.scrubAction, label: dishesText.scrubAction }]}
                onAccessibilityAction={(e) => {
                  if (e.nativeEvent.actionName === dishesText.scrubAction) scrubOnce();
                }}
              >
                {face}
                {plate.dirt.map((d, i) =>
                  d > 0 ? <GrimeCell key={i} x={i % dishesRules.grid} y={Math.floor(i / dishesRules.grid)} size={cell} color={grimeColors[plate.grime[i]]} dirt={d} /> : null,
                )}
                {cloth ? <View style={[styles.cloth, { left: cloth.x - 9, top: cloth.y - 9 }]} pointerEvents="none" /> : null}
              </View>
              {/* Over the plate, which clips its own contents. */}
              <View pointerEvents="none" style={[styles.plateFx, { left: 14 + 34 + 12, width: platePx, height: platePx }]}>
                {fx.fxAt('plate', { style: { left: platePx / 2, top: platePx * 0.7 } })}
              </View>
              <View style={styles.rack}>
                {plates.slice(0, index).map((p, i) => (
                  <View key={i} style={[styles.disc, { marginTop: i === 0 ? 0 : -18 }]}>{plateDisc(p.kind, 26)}</View>
                ))}
              </View>
            </View>
          </BronzeFrame>
          <Text style={styles.plateOf}>{dishesText.plateOf(index + 1, plates.length)}</Text>
          <View style={styles.barTrack}>
            <View style={[styles.barFill, { width: `${pct}%` }]} />
            <View style={styles.barTick} />
          </View>
          <Text style={styles.muted}>{`${pct}%`}</Text>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: ui.background, paddingHorizontal: 16, gap: 10 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  titleBlock: { flex: 1 },
  title: { fontSize: 26 },
  muted: { color: ui.textMuted, fontSize: 15 },
  boardFrame: { alignSelf: 'center', marginTop: 4 },
  board: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    backgroundColor: '#241A12',
    borderWidth: 2,
    borderColor: ui.outline,
  },
  stack: { alignItems: 'center', width: 34 },
  rack: { alignItems: 'center', width: 34 },
  disc: { alignItems: 'center' },
  plateFx: { position: 'absolute', top: 14 },
  plate: { backgroundColor: '#140D0D', borderWidth: 2, borderColor: ui.outline, overflow: 'hidden' },
  cloth: { position: 'absolute', width: 18, height: 18, backgroundColor: 'rgba(189,178,165,0.35)', borderWidth: 1, borderColor: 'rgba(189,178,165,0.5)' },
  plateOf: { fontSize: 18, textAlign: 'center' },
  barTrack: { height: 10, backgroundColor: 'rgba(0,0,0,0.35)', borderWidth: 1, borderColor: ui.outline },
  barFill: { height: '100%', backgroundColor: bronze.body },
  barTick: { position: 'absolute', top: -2, bottom: -2, left: `${dishesRules.cleanTarget * 100}%`, width: 2, backgroundColor: bronze.highlight },
  result: { gap: 10, padding: 14, marginTop: 8 },
  resultTitle: { fontSize: 20 },
  healedRow: { gap: 6 },
  healedHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  healedName: { flexShrink: 1, fontSize: 17 },
});
