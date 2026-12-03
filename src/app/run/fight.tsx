import * as Haptics from 'expo-haptics';
import { memo, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState, Image, PanResponder, type LayoutRectangle, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, cancelAnimation, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BronzeFrame } from '@/components/BronzeFrame';
import { Button } from '@/components/Button';
import { FightInspect, type Inspecting } from '@/components/FightInspect';
import { PixelFx } from '@/components/fx/PixelFx';
import { fxOfRound } from '@/components/fx/fightFx';
import { useFxQueue } from '@/components/fx/useFxQueue';
import { SettingsButton } from '@/components/SettingsButton';
import { GameIcon } from '@/components/GameIcon';
import { HpBar } from '@/components/HpBar';
import { IconLabel } from '@/components/IconLabel';
import { Panel } from '@/components/Panel';
import { Text } from '@/components/Text';
import { ThreatSockets } from '@/components/ThreatSockets';
import { fightRules } from '@/content/fight';
import { dungeonFx, fightFx } from '@/content/fx';
import { heroClasses } from '@/content/heroes';
import { locationById } from '@/content/locations';
import { itemById } from '@/content/lookup';
import { portraits } from '@/content/story';
import { specials } from '@/content/specials';
import { enemyLooks, fightArt, fightSpeeds, intentLooks, roomLooks } from '@/content/ui';
import * as rules from '@/game/dungeon/run';
import type { FightEvent, PlayerAction, Row } from '@/game/expeditions/simulate';
import { autoTarget, outcome, replay, specialTarget, step, view as viewOf, type FightState, type FightView } from '@/game/fight/fight';
import { enemyAt, enemyInfo } from '@/game/fight/inspect';
import { dropOnto, formationDrop, plannedFocus, plannedRows, withRowOrders, type DropBox } from '@/game/fight/formation';
import { useRunRoute } from '@/hooks/useRunRoute';
import { useGameStore } from '@/store/gameStore';
import { bronze, ui } from '@/theme';

/** A number floating over a hero or an enemy for a moment. */
type Flash = { text: string; color: string };

/** How long a floating number stays up, at 1x. */
const FLASH_MS = 900;
/** One beat of a wind-up's pulsing rim. */
const PULSE_MS = 300;

/** The round's events, summed per hero and enemy: damage taken, healing, falls. */
function flashesOf(events: FightEvent[]) {
  const sums = new Map<string, { hurt: number; heal: number; down: boolean; mound: boolean; dodge: boolean; stole?: string }>();
  const at = (key: string) => sums.get(key) ?? sums.set(key, { hurt: 0, heal: 0, down: false, mound: false, dodge: false }).get(key)!;
  for (const e of events) {
    if (e.kind === 'hit') at(`e${e.enemy}`).hurt += e.amount;
    else if (e.kind === 'hurt') at(`h${e.hero}`).hurt += e.amount;
    else if (e.kind === 'heal') at(`h${e.hero}`).heal += e.amount;
    else if (e.kind === 'enemyDown') at(`e${e.enemy}`).down = true;
    else if (e.kind === 'undeadDown') at(`e${e.enemy}`).mound = true;
    else if (e.kind === 'heroDown') at(`h${e.hero}`).down = true;
    else if (e.kind === 'dodge') at(`h${e.hero}`).dodge = true;
    else if (e.kind === 'stole') at(`h${e.hero}`).stole = e.itemId ? '+1 item' : `+${e.gold} gold`;
  }
  const flashes: Record<string, Flash> = {};
  for (const [key, s] of sums) {
    if (s.down) flashes[key] = s.mound ? { text: 'mound', color: ui.keyword } : { text: 'down', color: ui.danger };
    // A Steal's haul floats over the thief, ahead of a scratch taken the same moment.
    else if (s.stole) flashes[key] = { text: s.stole, color: ui.gild };
    else if (s.hurt > 0) flashes[key] = { text: `-${Math.round(s.hurt)}`, color: ui.danger };
    else if (s.heal > 0) flashes[key] = { text: `+${Math.round(s.heal)}`, color: ui.goodText };
    else if (s.dodge) flashes[key] = { text: 'dodge', color: ui.gild };
  }
  return flashes;
}

/** Space between the dots of an intent's target line, and a dot's side. */
const DOT_GAP = 6;
const DOT = 2;

/** A thin dotted line from an enemy to the hero its intent aims at, drawn under the tokens. */
function DottedLine({ from, to, color }: { from: { x: number; y: number }; to: { x: number; y: number }; color: string }) {
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  const count = Math.floor(length / DOT_GAP);
  return (
    <>
      {Array.from({ length: count + 1 }, (_, i) => {
        const t = count === 0 ? 0 : i / count;
        return (
          <View
            key={i}
            style={[styles.dot, { left: from.x + (to.x - from.x) * t - DOT / 2, top: from.y + (to.y - from.y) * t - DOT / 2, backgroundColor: color }]}
          />
        );
      })}
    </>
  );
}

/**
 * An enemy's intent over its token: who it aims at and how hard, in a frame coloured by the move. The number is
 * the average hit after the hero's defences, coloured by damage type, red when it would knock the hero out; a
 * sweep or a charge shows its hardest hit.
 */
function IntentBadge({ enemy, heroes }: { enemy: FightView['enemies'][number]; heroes: FightView['heroes'] }) {
  const preview = enemy.preview;
  const target = enemy.intent !== 'all' && enemy.intent && preview?.move !== 'area' ? heroes[enemy.intent.hero] : undefined;
  const hits = preview?.hits ?? [];
  const hardest =
    hits.length > 0
      ? {
          damage: Math.max(...hits.map((hit) => hit.damage)),
          lethal: hits.some((hit) => hit.damage > 0 && hit.damage >= (heroes[hit.hero]?.hp ?? Infinity)),
        }
      : null;
  const move = preview?.move ?? 'hit';
  return (
    <View style={[styles.intentFrame, { borderColor: intentLooks.move[move] }]}>
      {move === 'support' ? (
        <GameIcon emoji="🔔" size={14} />
      ) : target ? (
        <GameIcon emoji={heroClasses[target.classId].emoji} icon={heroClasses[target.classId].icon} size={14} />
      ) : (
        <Text style={styles.intentAll}>all</Text>
      )}
      {hardest && !enemy.staggered ? (
        <Text testID="intent-damage" style={[styles.intentDamage, { color: hardest.lethal ? intentLooks.lethal : intentLooks.damage[preview!.damageType] }]}>
          {String(Math.round(hardest.damage))}
        </Text>
      ) : null}
    </View>
  );
}

/** The round's specials and consumables, as ticker lines. */
function linesOf(events: FightEvent[], names: string[], enemyNames: string[]) {
  return events.flatMap((e) =>
    e.kind === 'special'
      ? [`${names[e.hero]}: ${specials[e.specialId].name}`]
      : e.kind === 'specialFailed'
        ? [`${names[e.hero]}: ${specials[e.specialId].name} failed`]
        : e.kind === 'stole'
          ? [`${names[e.hero]} steals ${e.itemId ? `a ${itemById[e.itemId].name}` : `${e.gold} gold`} from ${enemyNames[e.enemy]}`]
        : e.kind === 'consumable'
          ? [`${names[e.hero]} uses ${itemById[e.itemId].name}`]
          : e.kind === 'revive'
            ? [`${names[e.hero]} is back up`]
            : e.kind === 'windUp'
              ? [`${enemyNames[e.enemy]} winds up: ${e.name}`]
              : e.kind === 'roar'
                ? [`${enemyNames[e.enemy]} roars`]
                : e.kind === 'undeadDown'
                  ? [`${enemyNames[e.enemy]} falls — a mound, rising in ${Math.ceil(e.seconds)}`]
                  : e.kind === 'rise'
                    ? [`${enemyNames[e.enemy]} rises again`]
                    : e.kind === 'finished'
                      ? [
                          e.how === 'fire'
                            ? `${enemyNames[e.enemy]} burns out for good`
                            : e.how === 'faith'
                              ? `${enemyNames[e.enemy]} is laid to rest`
                              : `${enemyNames[e.enemy]} is consecrated`,
                        ]
                      : e.kind === 'toll'
                        ? [`${enemyNames[e.enemy]} tolls the bell — the dead rise`]
                        : e.kind === 'selfBlast'
                          ? [`${enemyNames[e.enemy]}'s charge blows up its own line`]
                          : e.kind === 'lightFuses'
                            ? [`${enemyNames[e.enemy]} lights every fuse`]
                            : [],
  );
}

/** Heroes in the front row stand this far right of the back row, towards the enemies. */
const FRONT_OFFSET = 64;
/** Token sizes on a tall phone and on a short one (under COMPACT_HEIGHT dp). */
const TOKEN = { tall: 72, short: 56 };
const ENEMY = { tall: 72, short: 58, crowd: 50, boss: 88, shortBoss: 70 };
const COMPACT_HEIGHT = 740;
/** How long a hero takes to slide to their new lane. */
const LANE_MS = 280;
const SPECIAL_MAX = 88;
const CONSUMABLE_SIZE = 56;
const SIDE = 14;
const DECK_GAP = 14;

type Tinted = { hasted: boolean; slowed: boolean; frozen: boolean };
const tintOf = (a: Tinted) => (a.frozen ? ui.textMuted : a.slowed ? ui.keyword : a.hasted ? ui.goodText : undefined);

/** The emoji for a timed special buff or debuff, in its own element (never mixed with words in a Text). */
const STATUS_EMOJI: Record<string, string> = {
  taunt: '😡',
  vanish: '👻',
  absorb: '🛡️',
  riposte: '🗡️',
  lifesteal: '💉',
  bulwark: '🧱',
  evasion: '🦇',
  shield: '✨',
  hex: '💀',
  slow: '🐌',
};

/** Small status icons with their seconds left, over a token. */
function StatusBadges({ statusFx }: { statusFx: { key: string; seconds: number }[] }) {
  if (statusFx.length === 0) return null;
  return (
    <View style={styles.statusRow}>
      {statusFx.map((s) => (
        <View key={s.key} style={styles.statusBadge}>
          <GameIcon emoji={STATUS_EMOJI[s.key] ?? '✨'} size={13} />
          {s.seconds > 0 ? <Text style={styles.statusSeconds}>{Math.ceil(s.seconds)}</Text> : null}
        </View>
      ))}
    </View>
  );
}

/** An action gauge: fills linearly between ticks on the UI thread, and empties at once when its actor acts. */
const Gauge = memo(function Gauge({ value, tint, stepMs, reduceMotion }: { value: number; tint?: string; stepMs: number; reduceMotion: boolean }) {
  const share = Math.min(1, Math.max(0, value));
  const fill = useSharedValue(share);
  useEffect(() => {
    fill.set(reduceMotion || share < fill.get() ? share : withTiming(share, { duration: stepMs, easing: Easing.linear }));
  }, [share, stepMs, reduceMotion, fill]);
  const width = useAnimatedStyle(() => ({ width: `${fill.value * 100}%` }));
  return (
    <View style={styles.gauge}>
      <Animated.View style={[styles.gaugeFill, tint ? { backgroundColor: tint } : null, width]} />
    </View>
  );
});

/** A thin ring around a restless mound, its fill draining as the seconds to the rise run out. */
function MoundRing({ size, left, total }: { size: number; left: number; total: number }) {
  const share = total > 0 ? Math.min(1, Math.max(0, left / total)) : 1;
  return (
    <View style={[styles.moundRing, { width: size + 6, height: size + 6, borderRadius: (size + 6) / 2 }]}>
      <View style={[styles.moundFill, { height: `${share * 100}%` }]} />
    </View>
  );
}

/** The red rim of an enemy winding up a big hit: it pulses until the blow lands. */
function WindUpRim({ size, reduceMotion }: { size: number; reduceMotion: boolean }) {
  const glow = useSharedValue(1);
  useEffect(() => {
    if (reduceMotion) return;
    glow.set(withRepeat(withSequence(withTiming(0.35, { duration: PULSE_MS }), withTiming(1, { duration: PULSE_MS })), -1));
    return () => cancelAnimation(glow);
  }, [reduceMotion, glow]);
  const pulse = useAnimatedStyle(() => ({ opacity: glow.value }));
  return <Animated.View pointerEvents="none" style={[styles.windUpRim, { width: size + 6, height: size + 6, borderRadius: (size + 6) / 2 }, pulse]} />;
}

/** The lane a hero dragged `dx` from `target` lands in: past halfway is the other lane. */
const landing = (target: number, dx: number): Row => (target + dx > FRONT_OFFSET / 2 ? 'front' : 'back');

/**
 * A hero on the battlefield: the class token, its name and HP under it. Slide it sideways to move it alone
 * to the other lane, or drop it on another hero to swap their lanes.
 */
function HeroToken({
  hero,
  index,
  size,
  moving,
  reduceMotion,
  stepMs,
  flash,
  fx,
  shake,
  onInspect,
  onDrop,
  onLayout,
}: {
  hero: FightView['heroes'][number];
  index: number;
  size: number;
  /** A row order waits for the next round: the hero will lose their next turn. */
  moving: boolean;
  reduceMotion: boolean;
  /** A tick's length on screen, for the gauge's fill. */
  stepMs: number;
  flash?: Flash;
  /** The effect playing on the token, if any. */
  fx: ReactNode;
  /** Bumped each time the token should shake (hurt, a roar). */
  shake: number;
  /** Held: the hero's read-only panel. */
  onInspect: () => void;
  /** Released after a drag of (`dx`, `dy`) that would land in `lane`: returns the lane the hero ends up in. */
  onDrop: (heroId: string, dx: number, dy: number, lane: Row) => Row;
  /** The token's place in the hero column, for finding which hero a drop lands on. */
  onLayout: (heroId: string, box: LayoutRectangle) => void;
}) {
  // A story ally stands behind the back row, smaller, and never slides lanes.
  const isAlly = hero.ally;
  const target = (hero.row === 'front' ? FRONT_OFFSET : 0) - (isAlly ? 30 : 0);
  const base = useSharedValue(target);
  const drag = useSharedValue(0);
  const dragY = useSharedValue(0);

  useEffect(() => {
    base.set(reduceMotion ? target : withTiming(target, { duration: LANE_MS, easing: Easing.out(Easing.cubic) }));
  }, [target, reduceMotion, base]);

  // The callbacks are stable, so the responder lasts the whole gesture.
  const heroId = hero.heroId;
  const row = hero.row;
  const responder = useMemo(
    () =>
      PanResponder.create({
      // Taken in the capture phase, so a drag wins over the token's tap and hold.
      onMoveShouldSetPanResponderCapture: (_, g) => !isAlly && Math.hypot(g.dx, g.dy) > 12,
      onPanResponderMove: (_, g) => {
        drag.set(Math.max(-target, Math.min(FRONT_OFFSET - target, g.dx)));
        dragY.set(g.dy);
      },
      onPanResponderRelease: (_, g) => {
        const dx = drag.get();
        const to = onDrop(heroId, dx, dragY.get(), landing(target, g.dx));
        base.set(base.get() + dx);
        drag.set(0);
        dragY.set(reduceMotion ? 0 : withTiming(0, { duration: LANE_MS, easing: Easing.out(Easing.cubic) }));
        if (to === row) base.set(reduceMotion ? target : withTiming(target, { duration: LANE_MS, easing: Easing.out(Easing.cubic) }));
      },
      onPanResponderTerminate: () => {
        base.set(target);
        drag.set(0);
        dragY.set(0);
      },
    }),
    [target, row, heroId, reduceMotion, base, drag, dragY, onDrop, isAlly],
  );

  // A short jolt sideways when hit, at the fight's speed.
  const jolt = useSharedValue(0);
  useEffect(() => {
    if (!shake || reduceMotion) return;
    const { px, ms } = fightFx.shake;
    const quarter = (ms / 4) * (stepMs / fightRules.tickMs);
    jolt.set(withSequence(withTiming(px, { duration: quarter }), withTiming(-px, { duration: 2 * quarter }), withTiming(0, { duration: quarter })));
  }, [shake, reduceMotion, stepMs, jolt]);

  const slide = useAnimatedStyle(() => ({
    transform: [{ translateX: base.value + drag.value + jolt.value }, { translateY: dragY.value }],
    // The dragged token passes over the others.
    zIndex: dragY.value !== 0 || drag.value !== 0 ? 1 : 0,
  }));
  const heroClass = heroClasses[hero.classId];
  // The ally's token is smaller, with his portrait instead of a class icon, and no action gauge.
  const tokenSize = isAlly ? Math.round(size * 0.72) : size;
  return (
    <Animated.View
      {...responder.panHandlers}
      onLayout={(e) => onLayout(heroId, e.nativeEvent.layout)}
      style={[styles.heroToken, { width: tokenSize + 8 }, slide]}
    >
      <Pressable
        accessibilityLabel={`${hero.name}, ${isAlly ? 'up a broken tree' : `${hero.row} row`}${moving ? ', moving' : ''}`}
        onLongPress={onInspect}
        style={[styles.heroTokenInner, hero.out && styles.out]}
        testID={`hero-${index}`}
      >
        <BronzeFrame size="small" frameKey={`fight|${hero.heroId}`}>
          <View style={[styles.token, { width: tokenSize, height: tokenSize }]}>
            {isAlly ? (
              <Image source={portraits.tamsin} resizeMode="contain" fadeDuration={0} style={{ width: Math.round(tokenSize * 0.8), height: Math.round(tokenSize * 0.8) }} />
            ) : (
              <GameIcon emoji={heroClass.emoji} icon={heroClass.icon} size={Math.round(size * 0.75)} />
            )}
            {moving ? <Text style={styles.moving}>Moving</Text> : null}
          </View>
        </BronzeFrame>
        <View style={styles.tokenInfo}>
          <Text style={styles.tokenName} numberOfLines={1}>
            {hero.name}
          </Text>
          <HpBar hp={hero.hp} maxHp={hero.maxHp} height={6} />
          {isAlly ? null : <Gauge value={hero.gauge} tint={tintOf(hero)} stepMs={stepMs} reduceMotion={reduceMotion} />}
          <StatusBadges statusFx={hero.statusFx} />
          <Text style={styles.tokenHp}>{`${Math.max(0, Math.round(hero.hp))}/${hero.maxHp}`}</Text>
        </View>
      </Pressable>
      {/* Outside the pressable, so a fallen hero's dimming doesn't dim the effect of the fall; the number floats over it. */}
      <FxLayer anchor={`h${index}`} size={size}>
        {fx}
      </FxLayer>
      {flash ? <Text style={[styles.flash, { color: flash.color }]}>{flash.text}</Text> : null}
    </Animated.View>
  );
}

/** Where a token's effects play: over the token, not dimmed with it, passing no touches. */
function FxLayer({ anchor, size, children }: { anchor: string; size: number; children: ReactNode }) {
  if (!children) return null;
  return (
    <View pointerEvents="none" style={styles.fxLayer} testID={`fx-${anchor}`}>
      <View style={{ width: size, height: size }}>{children}</View>
    </View>
  );
}

/** An effect's anchor on a token: centred, low on it (pixelfx effects stand on their floor line). */
const fxAnchor = (size: number) => ({ left: size / 2, top: Math.round(size * 0.85) });

type DeckProps = {
  hero: FightView['heroes'][number];
  /** The special button's side; the consumable's is CONSUMABLE_SIZE. */
  size: number;
  queuedSpecial: boolean;
  queuedConsumable: boolean;
  onSpecial: (heroId: string) => void;
  onConsumable: (heroId: string) => void;
  onInfo: (text: string) => void;
  /** Held: the button's read-only panel. */
  onInspect: (kind: 'special' | 'consumable', heroId: string) => void;
};

/** One hero's controls under the field: the special and the consumable. Hold a button to read what it does. */
const DeckColumn = memo(function DeckColumn({
  hero,
  size,
  queuedSpecial,
  queuedConsumable,
  onSpecial,
  onConsumable,
  onInfo,
  onInspect,
}: DeckProps) {
  const special = hero.special ? specials[hero.special] : null;
  const item = hero.consumable ? itemById[hero.consumable] : null;
  const cooling = special && hero.specialCooldown > 0;
  // One short glint when the special comes back, no sound.
  const wasCooling = useRef(false);
  const [glint, setGlint] = useState(false);
  useEffect(() => {
    if (wasCooling.current && !cooling && special) setGlint(true);
    wasCooling.current = !!cooling;
  }, [cooling, special]);
  const specialSpent = !special || !hero.specialReady || hero.out;
  const consumableSpent = hero.out || (hero.consumableCharges <= 0 && !hero.potionLeft);
  const charges = hero.consumableCharges + (hero.potionLeft ? 1 : 0);
  // A spent button stays tappable, to say why it does nothing.
  const why = (name: string, none: string) => onInfo(hero.out ? `${hero.name} is down` : `${name}: ${none}`);
  // While the special cools, a dark sweep over the icon shrinks as it comes back.
  const sweep = cooling && hero.specialCooldownTotal > 0 ? Math.min(1, hero.specialCooldown / hero.specialCooldownTotal) : 0;
  return (
    <View style={styles.deckColumn}>
      <BronzeFrame size="small" frameKey={`fight|${hero.heroId}|special`} style={specialSpent && !queuedSpecial ? styles.spent : undefined}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={special ? `${special.name}${cooling ? `, ready in ${Math.ceil(hero.specialCooldown)} s` : ''}` : 'No special'}
          accessibilityState={{ disabled: specialSpent }}
          disabled={!special}
          // A queued special stays holdable, but a second tap does nothing.
          onPress={() =>
            queuedSpecial
              ? undefined
              : specialSpent
                ? why(special!.name, hero.specialCooldown > 0 ? `ready in ${Math.ceil(hero.specialCooldown)} s` : 'no uses left')
                : onSpecial(hero.heroId)
          }
          onLongPress={() => onInspect('special', hero.heroId)}
          style={[styles.specialBtn, { width: size, height: size }, queuedSpecial && styles.queued]}
        >
          {special ? <GameIcon emoji="✨" icon={special.icon} size={Math.round(size * 0.48)} /> : null}
          <Text style={[styles.deckLabel, queuedSpecial && styles.queuedText]} numberOfLines={1}>
            {queuedSpecial ? 'Queued' : (special?.name ?? '—')}
          </Text>
          {cooling ? (
            <>
              <View style={[styles.cooldownSweep, { height: `${sweep * 100}%` }]} />
              <Text style={styles.cooldownText}>{Math.ceil(hero.specialCooldown)}</Text>
            </>
          ) : null}
          {glint ? <PixelFx name="nav-glint" mode="once" style={styles.glint} onDone={() => setGlint(false)} /> : null}
        </Pressable>
      </BronzeFrame>
      <BronzeFrame size="small" frameKey={`fight|${hero.heroId}|consumable`} style={consumableSpent && !queuedConsumable ? styles.spent : undefined}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={item ? `${item.name}, ${hero.consumableCharges} left` : hero.potionLeft ? 'Second potion' : 'No consumable'}
          accessibilityState={{ disabled: consumableSpent }}
          onPress={() => (queuedConsumable ? undefined : consumableSpent ? why(item?.name ?? 'Consumable', 'none left') : onConsumable(hero.heroId))}
          onLongPress={item ? () => onInspect('consumable', hero.heroId) : undefined}
          style={[styles.consumableBtn, queuedConsumable && styles.queued]}
        >
          <GameIcon emoji={item?.emoji ?? '🫙'} icon={item?.icon} size={34} />
          {charges >= 2 ? <Text style={styles.consumableText}>{`${charges}×`}</Text> : null}
        </Pressable>
      </BronzeFrame>
    </View>
  );
}, sameDeck);

/** A deck column redraws only when what it shows changes, not on every tick's gauge. */
function sameDeck(a: DeckProps, b: DeckProps) {
  const keys = ['heroId', 'name', 'out', 'special', 'specialReady', 'specialUses', 'specialCooldown', 'specialCooldownTotal', 'consumable', 'consumableCharges', 'potionLeft'] as const;
  return (
    keys.every((k) => a.hero[k] === b.hero[k]) &&
    a.size === b.size &&
    a.queuedSpecial === b.queuedSpecial &&
    a.queuedConsumable === b.queuedConsumable &&
    a.onSpecial === b.onSpecial &&
    a.onConsumable === b.onConsumable &&
    a.onInfo === b.onInfo &&
    a.onInspect === b.onInspect
  );
}

export default function Fight() {
  const run = useRunRoute('fight');
  const profile = useGameStore((s) => s.profile);
  const updateProfile = useGameStore((s) => s.updateProfile);
  const recordFight = useGameStore((s) => s.recordFight);
  const finishFight = useGameStore((s) => s.finishFight);
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const specialSize = Math.min(SPECIAL_MAX, Math.round(((width - 2 * SIDE - 2 * DECK_GAP) / 3) * 0.8));
  const compact = height < COMPACT_HEIGHT;
  const pending = run?.pending?.kind === 'fight' ? run.pending : null;
  // The fight, rebuilt once from its seed and input log: a fight the app lost comes back paused where it stopped.
  const [boot] = useState(() => {
    if (!run || !profile || !pending) return null;
    const setup = rules.roomFight(run, profile.roster, pending.roomId);
    return { setup, state: replay(setup.party, setup.room, setup.seed, pending.inputs, setup.carry, fightRules, pending.tick) };
  });
  const fight = useRef<FightState | null>(boot?.state ?? null);
  const setup = boot?.setup ?? null;
  const queued = useRef<PlayerAction[]>([]);
  const [view, setView] = useState<FightView | null>(() => (boot ? viewOf(boot.state) : null));
  const [paused, setPaused] = useState(() => !!pending && pending.tick > 0);
  const [speed, setSpeed] = useState<(typeof fightSpeeds)[number]>(1);
  const [flashes, setFlashes] = useState<Record<string, Flash & { id: number }>>({});
  const fx = useFxQueue();
  const playFx = fx.play;
  /** Per hero, how many times their token has shaken. */
  const [shakes, setShakes] = useState<Record<number, number>>({});
  const flashId = useRef(0);
  const [lines, setLines] = useState<string[]>([]);
  /** The orders waiting for the next round, shown on their buttons. */
  const [orders, setOrders] = useState<PlayerAction[]>([]);
  /** Why a tapped button does nothing, shown in the ticker until the next tap. */
  const [info, setInfo] = useState<string | null>(null);
  /** The read-only panel a long press opened: the clock stops while it is up, and runs on as it was when it closes. */
  const [inspecting, setInspecting] = useState<Inspecting | null>(null);
  const inspect = useCallback((what: Inspecting) => {
    setInspecting(what);
    Haptics.selectionAsync().catch(() => {});
  }, []);
  const inspectDeck = useCallback((kind: 'special' | 'consumable', heroId: string) => inspect({ kind, heroId }), [inspect]);
  const reduceMotion = useReducedMotion();
  // The one-time tutorial on the first fight: nothing fires on its own.
  const [tutorial, setTutorial] = useState(() => !!(profile && !profile.seenTutorial && pending));

  // A fight replayed to its end only needs its outcome.
  useEffect(() => {
    if (boot?.state.done) finishFight(outcome(boot.state)!);
  }, [boot, finishFight]);

  const setQueue = useCallback((actions: PlayerAction[]) => {
    queued.current = actions;
    setOrders([...actions]);
    setInfo(null);
  }, []);
  const queue = useCallback((action: PlayerAction) => setQueue([...queued.current, action]), [setQueue]);
  /** Where each hero token sits in the hero column, before its lane's offset. */
  const tokenBoxes = useRef<Record<string, LayoutRectangle>>({});
  /** Where the field's columns, hero tokens and enemy slots sit, for the intents' target lines. */
  const [boxes, setBoxes] = useState<Record<string, LayoutRectangle>>({});
  const layoutBox = useCallback((key: string, box: LayoutRectangle) => setBoxes((old) => ({ ...old, [key]: box })), []);
  const layoutToken = useCallback(
    (heroId: string, box: LayoutRectangle) => {
      tokenBoxes.current[heroId] = box;
      layoutBox(`h:${heroId}`, box);
    },
    [layoutBox],
  );
  /** A dropped hero: onto another hero swaps their lanes; anywhere else moves the hero alone into `lane`. */
  const dropHero = useCallback(
    (heroId: string, dx: number, dy: number, lane: Row): Row => {
      if (!fight.current) return lane;
      const heroes = viewOf(fight.current).heroes;
      const planned = plannedRows(heroes, queued.current);
      // The story ally never changes lanes, so nobody swaps with him.
      const boxes = planned.flatMap((h): DropBox[] => {
        const box = tokenBoxes.current[h.heroId];
        return box && !h.ally ? [{ heroId: h.heroId, x: box.x + (h.row === 'front' ? FRONT_OFFSET : 0), y: box.y, width: box.width, height: box.height }] : [];
      });
      const orders = formationDrop(planned, heroId, { onto: dropOnto(boxes, heroId, dx, dy), lane });
      if (orders.length > 0) setQueue(withRowOrders(heroes, queued.current, orders));
      return plannedRows(planned, orders).find((h) => h.heroId === heroId)?.row ?? lane;
    },
    [setQueue],
  );

  const tick = useCallback(() => {
    const state = fight.current;
    if (!state || state.done) return;
    const actions = queued.current.splice(0);
    setOrders([]);
    const { events } = step(state, actions);
    // The save changes only with the input log; the ticks in between replay from it.
    if (actions.length > 0) recordFight(state.inputs, state.tick);
    const fresh = viewOf(state);
    const names = fresh.heroes.map((h) => h.name);
    // Each floating number stays up for its own while, whatever the ticks do meanwhile.
    const risen = flashesOf(events);
    if (Object.keys(risen).length > 0) {
      const id = ++flashId.current;
      setFlashes((old) => ({ ...old, ...Object.fromEntries(Object.entries(risen).map(([key, f]) => [key, { ...f, id }])) }));
      setTimeout(() => setFlashes((old) => Object.fromEntries(Object.entries(old).filter(([, f]) => f.id !== id))), FLASH_MS / speed);
    }
    // Effects from the events the round returned: cosmetic, nothing here touches the fight.
    const round = fxOfRound(events, {
      elementOf: (h) => setup?.party[h]?.member.weaponElement,
      isBoss: (e) => fresh.enemies[e]?.isBoss ?? false,
      isBlast: (e) => !!fresh.enemies[e]?.blast,
      isAlly: (h) => !!fresh.heroes[h]?.ally,
      enemyCount: fresh.enemies.length,
      heroCount: fresh.heroes.length,
    });
    for (const [anchor, name] of round.plays) playFx(anchor, name);
    if (round.shakes.length > 0) setShakes((old) => ({ ...old, ...Object.fromEntries(round.shakes.map((h) => [h, (old[h] ?? 0) + 1])) }));
    const said = linesOf(events, names, fresh.enemies.map((e) => e.name));
    if (said.length > 0) setLines((old) => [...old, ...said].slice(-2));
    setView(viewOf(state));
    if (state.done) setTimeout(() => finishFight(outcome(state)!), 900);
  }, [recordFight, finishFight, speed, setup, playFx]);

  // Leaving the app saves where the fight got to, so it comes back paused there.
  useEffect(() => {
    const save = () => fight.current && !fight.current.done && recordFight(fight.current.inputs, fight.current.tick);
    const sub = AppState.addEventListener('change', (next) => next !== 'active' && save());
    return () => {
      sub.remove();
      save();
    };
  }, [recordFight]);

  // The Old Engine's enrage (below half HP it hastes) vents steam once.
  const steamed = useRef(false);
  useEffect(() => {
    if (steamed.current || !view) return;
    const i = view.enemies.findIndex((e) => e.isBoss && e.id === 'oldEngine' && e.hasted);
    if (i >= 0) {
      steamed.current = true;
      playFx(`e${i}`, dungeonFx.engineSteam);
    }
  }, [view, playFx]);

  /**
   * Plays a hero's special or consumable at once: one aimed at an enemy goes to
   * the enemy the party is hitting (the focus, else the front-most standing), a
   * revive to a fallen hero. Tapping an enemy first sets the focus, so it picks the target.
   */
  const play = useCallback(
    (heroId: string, kind: 'special' | 'consumable') => {
      if (!fight.current) return;
      const now = viewOf(fight.current);
      const hero = now.heroes.find((h) => h.heroId === heroId)!;
      const item = hero.consumable ? itemById[hero.consumable] : null;
      const name = kind === 'special' ? (hero.special ? specials[hero.special].name : '') : (item?.name ?? '');
      const aim =
        kind === 'special'
          ? hero.special
            ? specialTarget(specials[hero.special])
            : null
          : item?.slot === 'consumable' && item.elixir?.kind === 'revive'
            ? 'fallenAlly'
            : null;
      if (!aim) return queue({ kind, heroId });
      const target = autoTarget(aim, now.enemies, now.heroes, plannedFocus(now.focus, queued.current));
      if (!target) return setInfo(`${name}: ${aim === 'enemy' ? 'no enemy standing' : 'no one is down'}`);
      queue({ kind, heroId, target });
      const who = target.side === 'enemy' ? now.enemies[target.index].name : now.heroes[target.index].name;
      setLines((old) => [...old, `${name} → ${who}`].slice(-2));
    },
    [queue],
  );
  const playSpecial = useCallback((heroId: string) => play(heroId, 'special'), [play]);
  const playConsumable = useCallback((heroId: string) => play(heroId, 'consumable'), [play]);

  const done = view?.done ?? true;
  useEffect(() => {
    // A held panel stops the clock without touching the pause and speed buttons, so closing it resumes as before.
    if (paused || tutorial || inspecting || done) return;
    const timer = setInterval(tick, fightRules.tickMs / speed);
    return () => clearInterval(timer);
  }, [paused, tutorial, inspecting, done, speed, tick]);

  if (!run || !profile || !pending || !setup || !view) return null;
  const room = run.map.rooms[pending.roomId];
  const sockets = rules.threatSockets(run, profile.roster, setup.room.threats);
  // A restless mound counts down in seconds on this screen (the fight always runs on the clock).
  const moundTotal = locationById[run.map.locationId].restless?.delaySeconds ?? 1;

  const ordered = (kind: 'special' | 'consumable', heroId: string) => orders.some((o) => o.kind === kind && o.heroId === heroId);
  // Orders show at once, before the round plays them: heroes in their new lane, the focus on its new enemy.
  const lanes = plannedRows(view.heroes, orders);
  const focus = plannedFocus(view.focus, orders);

  const crowd = view.enemies.length > 4;
  const stepMs = fightRules.tickMs / speed;
  const heroSize = compact ? TOKEN.short : TOKEN.tall;
  const enemySize = (enemy: FightView['enemies'][number]) =>
    enemy.isBoss ? (compact ? ENEMY.shortBoss : ENEMY.boss) : crowd ? ENEMY.crowd : compact ? ENEMY.short : ENEMY.tall;
  // Each single-target intent's line: from the enemy token's left edge to its hero token's right edge, in the field's overlay.
  const targetLines = view.enemies.flatMap((enemy, i) => {
    const hit = enemy.preview?.hits.length === 1 && enemy.preview.move !== 'area' ? enemy.preview.hits[0] : null;
    const hero = hit ? lanes[hit.hero] : undefined;
    const [overlay, heroCol, enemyCol, slot] = [boxes.overlay, boxes.heroes, boxes.enemies, boxes[`e${i}`]];
    const token = hero ? boxes[`h:${hero.heroId}`] : undefined;
    if (enemy.hp <= 0 || !hero || hero.out || !overlay || !heroCol || !enemyCol || !slot || !token) return [];
    const tokenSize = hero.ally ? Math.round(heroSize * 0.72) : heroSize;
    const offset = (hero.row === 'front' ? FRONT_OFFSET : 0) - (hero.ally ? 30 : 0);
    const size = enemySize(enemy);
    return [
      {
        key: i,
        color: intentLooks.damage[enemy.preview!.damageType],
        from: { x: enemyCol.x + slot.x + (slot.width - size) / 2 - 4 - overlay.x, y: enemyCol.y + slot.y + size / 2 - overlay.y },
        to: { x: heroCol.x + token.x + offset + (token.width + tokenSize) / 2 + 4 - overlay.x, y: heroCol.y + token.y + tokenSize / 2 + 4 - overlay.y },
      },
    ];
  });

  const clockButton = (label: string, emoji: string, on: boolean, press: () => void) => (
    <BronzeFrame size="small" frameKey={`fight|clock|${label}`}>
      <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={on} onPress={press} style={[styles.clockBtn, on && styles.clockOn]}>
        <GameIcon emoji={emoji} size={20} />
      </Pressable>
    </BronzeFrame>
  );
  const rail = (side: string) => (
    <View style={styles.railSide}>
      <BronzeFrame size="small" frameKey={`fight|rail|${side}`} edges={{ top: true, bottom: true, left: false, right: false }} style={styles.railLines} />
    </View>
  );

  return (
    <View style={[styles.screen, { paddingTop: insets.top + 2, paddingBottom: insets.bottom + 4 }]}>
      <View style={styles.bar}>
        <IconLabel emoji={roomLooks[room.type].emoji} label={`${roomLooks[room.type].name} · ${Math.floor(view.seconds / 60)}:${String(Math.floor(view.seconds % 60)).padStart(2, '0')}`} labelStyle={styles.barText} />
        <IconLabel emoji="🕯️" label={String(run.torches)} labelStyle={styles.barText} />
        <View style={styles.barEnd}>
          {/* The fight waits while the menu is open. */}
          <SettingsButton onOpen={() => setPaused(true)} />
        </View>
      </View>
      {sockets.length > 0 ? <ThreatSockets sockets={sockets} /> : null}

      <BronzeFrame size="large" frameKey="fight|field" style={styles.fieldFrame}>
        <View style={[styles.field, { paddingVertical: compact ? 14 : 28 }]}>
          {/* Under the tokens: each enemy's dotted line to the hero it aims at, in its damage type's colour. */}
          <View style={styles.lines} pointerEvents="none" onLayout={(e) => layoutBox('overlay', e.nativeEvent.layout)}>
            {targetLines.map((line) => (
              <DottedLine key={line.key} from={line.from} to={line.to} color={line.color} />
            ))}
          </View>
          <View style={[styles.heroes, { gap: compact ? 6 : 12 }]} onLayout={(e) => layoutBox('heroes', e.nativeEvent.layout)}>
            {lanes.map((hero, i) => (
              <HeroToken
                key={hero.heroId}
                hero={hero}
                index={i}
                size={compact ? TOKEN.short : TOKEN.tall}
                moving={orders.some((o) => o.kind === 'row' && o.heroId === hero.heroId)}
                reduceMotion={reduceMotion}
                stepMs={stepMs}
                flash={flashes[`h${i}`]}
                fx={fx.fxAt(`h${i}`, { style: fxAnchor(compact ? TOKEN.short : TOKEN.tall), speed })}
                shake={shakes[i] ?? 0}
                onInspect={() => inspect({ kind: 'hero', index: i })}
                onDrop={dropHero}
                onLayout={layoutToken}
              />
            ))}
          </View>
          <View style={styles.enemies} onLayout={(e) => layoutBox('enemies', e.nativeEvent.layout)}>
            {view.enemies.map((enemy, i) => {
              const down = enemy.hp <= 0;
              // A downed restless enemy lies as a mound and will rise: shown as the mound, not dimmed away.
              const mounding = down && enemy.mound !== null;
              const flash = flashes[`e${i}`];
              const look = enemyLooks[enemy.tags[0]] ?? enemyLooks.default;
              const size = enemySize(enemy);
              return (
                <View key={i} style={styles.enemySlot} onLayout={(e) => layoutBox(`e${i}`, e.nativeEvent.layout)}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${enemy.name}${mounding ? `, a mound rising in ${Math.ceil(enemy.mound!)}` : ''}${focus === i ? ', focused' : ''}`}
                    // A mound can still be held, to read when it rises.
                    disabled={down && !mounding}
                    testID={`enemy-${i}`}
                    onPress={() => (down ? undefined : queue({ kind: 'focus', enemy: focus === i ? null : i }))}
                    onLongPress={() => inspect({ kind: 'enemy', index: i })}
                    style={[styles.enemy, down && !mounding && styles.out]}
                  >
                    <View
                      style={[
                        styles.enemyToken,
                        { width: size, height: size, borderRadius: size / 2 },
                        enemy.isBoss && styles.boss,
                        focus === i && styles.focused,
                      ]}
                    >
                      {enemy.windUp !== null && !down ? <WindUpRim size={size} reduceMotion={reduceMotion} /> : null}
                      {mounding ? <MoundRing size={size} left={enemy.mound!} total={moundTotal} /> : null}
                      {mounding ? (
                        <Image source={fightArt.mound} resizeMode="contain" style={{ width: Math.round(size * 0.72), height: Math.round(size * 0.72) }} />
                      ) : (
                        <GameIcon emoji={look.emoji} icon={look.icon} size={Math.round(size * 0.66)} />
                      )}
                      {/* A wisp over a waiting mound; a sapper's lit charge burns as it winds up. */}
                      {mounding ? <PixelFx name={dungeonFx.graveWisp} mode="loop" style={{ left: size / 2, top: Math.round(size * 0.8) }} /> : null}
                      {enemy.windUp !== null && enemy.blast && !down ? <PixelFx name={dungeonFx.fuse} mode="loop" style={{ left: size / 2, top: Math.round(size * 0.5) }} /> : null}
                      {focus === i ? (
                        <View style={styles.focusBadge}>
                          <GameIcon emoji="🎯" size={18} />
                        </View>
                      ) : null}
                      {enemy.staggered ? (
                        <View style={styles.badge}>
                          <GameIcon emoji="💫" size={16} />
                        </View>
                      ) : null}
                      {enemy.statusFx.length > 0 && !down ? (
                        <View style={styles.enemyStatus}>
                          <StatusBadges statusFx={enemy.statusFx} />
                        </View>
                      ) : null}
                      {enemy.intent && !down ? (
                        <View style={styles.intentBadge}>
                          <IntentBadge enemy={enemy} heroes={view.heroes} />
                        </View>
                      ) : null}
                      {enemy.windUp !== null && !down ? (
                        <View style={styles.windUpBadge}>
                          <Text style={styles.windUpText}>{enemy.windUp.toFixed(1)}</Text>
                        </View>
                      ) : null}
                      {mounding ? (
                        <View style={styles.windUpBadge}>
                          <Text style={[styles.windUpText, styles.moundText]}>{Math.ceil(enemy.mound!)}</Text>
                        </View>
                      ) : null}
                    </View>
                    <View style={styles.enemyInfo}>
                      <Text style={styles.enemyName} numberOfLines={1}>
                        {enemy.name}
                      </Text>
                      <HpBar hp={enemy.hp} maxHp={enemy.maxHp} height={5} />
                      <Gauge value={enemy.gauge} tint={tintOf(enemy)} stepMs={stepMs} reduceMotion={reduceMotion} />
                    </View>
                  </Pressable>
                  {/* Outside the pressable, so a fallen enemy's dimming doesn't dim its fall. */}
                  <FxLayer anchor={`e${i}`} size={size}>
                    {fx.fxAt(`e${i}`, { style: fxAnchor(size), speed })}
                  </FxLayer>
                  {flash ? <Text style={[styles.flash, { color: flash.color }]}>{flash.text}</Text> : null}
                </View>
              );
            })}
          </View>
        </View>
      </BronzeFrame>

      <View style={styles.ticker}>
        {info ? (
          <Pressable onPress={() => setInfo(null)}>
            <Text style={styles.info}>{info}</Text>
          </Pressable>
        ) : (
          lines.map((line, i) => (
            <Text key={`${i}${line}`} style={styles.line} numberOfLines={1}>
              {line}
            </Text>
          ))
        )}
      </View>

      <View style={styles.rail}>
        {rail('left')}
        <View style={styles.clockRow}>
          {clockButton('Pause', '⏸️', paused, () => setPaused(true))}
          {clockButton('Play', '▶️', !paused && speed === 1, () => {
            setPaused(false);
            setSpeed(1);
          })}
          {clockButton('Double speed', '⏩', !paused && speed === 2, () => {
            setPaused(false);
            setSpeed(2);
          })}
        </View>
        {rail('right')}
      </View>

      <View style={styles.deckZone}>
        <View style={styles.deck}>
          {/* The ally has no deck: he never acts and carries nothing. */}
          {view.heroes.filter((h) => !h.ally).map((hero) => (
            <DeckColumn
              key={hero.heroId}
              hero={hero}
              size={specialSize}
              queuedSpecial={ordered('special', hero.heroId)}
              queuedConsumable={ordered('consumable', hero.heroId)}
              onSpecial={playSpecial}
              onConsumable={playConsumable}
              onInfo={setInfo}
              onInspect={inspectDeck}
            />
          ))}
        </View>
      </View>

      <FightInspect
        inspecting={inspecting}
        view={view}
        members={setup.party.map((p) => p.member)}
        roster={profile.roster}
        enemyInfoAt={(index) => {
          const enemy = fight.current ? enemyAt(fight.current.world, index) : null;
          return enemy ? enemyInfo(enemy.def, { isBoss: view.enemies[index]?.isBoss ?? false, armourLeft: enemy.armour, restless: setup.room.restless }) : null;
        }}
        queued={ordered}
        onClose={() => setInspecting(null)}
      />

      {tutorial ? (
        <View style={styles.tutorial}>
          <Panel>
            <Text style={styles.tutorialTitle}>First fight</Text>
            <Text style={styles.tutorialText}>
              Nothing acts on its own: a hero’s special and consumable (the buttons along the bottom) fire only when you tap them, at the start of the next round, aimed at the enemy your party is attacking. Hold a button, a hero or an enemy to read about it; the fight waits while you read. Tap an enemy to focus attacks and specials on it; drag a hero sideways to change rows, or onto another hero to swap their rows.
            </Text>
            <Button
              title="Got it"
              onPress={() => {
                setTutorial(false);
                updateProfile((p) => ({ ...p, seenTutorial: true }));
              }}
            />
          </Panel>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: ui.background, paddingHorizontal: SIDE, gap: 6 },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  barText: { color: ui.text, fontSize: 15 },
  barEnd: { flex: 1, alignItems: 'flex-end' },
  fieldFrame: { flexShrink: 1, marginTop: 4 },
  field: { flexShrink: 1, flexDirection: 'row', backgroundColor: ui.surface, borderWidth: 2, borderColor: ui.outline, padding: 8 },
  heroes: { flex: 1, justifyContent: 'center' },
  heroToken: { alignSelf: 'flex-start' },
  heroTokenInner: { alignItems: 'center', gap: 4 },
  moving: { position: 'absolute', bottom: 0, left: 0, right: 0, textAlign: 'center', fontSize: 10, color: bronze.highlight, backgroundColor: 'rgba(7,5,5,0.75)' },
  token: { alignItems: 'center', justifyContent: 'center', backgroundColor: ui.surfaceSelected },
  tokenInfo: { alignSelf: 'stretch', gap: 2, alignItems: 'center' },
  tokenHp: { fontSize: 10, color: ui.textMuted },
  tokenName: { color: ui.text, fontSize: 12 },
  enemies: { width: 112, gap: 12, justifyContent: 'center', alignItems: 'center' },
  enemySlot: { alignItems: 'center' },
  enemy: { alignItems: 'center', gap: 3 },
  fxLayer: { position: 'absolute', top: 0, left: 0, right: 0, alignItems: 'center' },
  enemyToken: { alignItems: 'center', justifyContent: 'center', backgroundColor: ui.outline, borderWidth: 2, borderColor: bronze.shadow },
  boss: { borderColor: bronze.body, borderWidth: 3 },
  enemyInfo: { width: 90, gap: 2, alignItems: 'center' },
  enemyName: { fontSize: 12, color: ui.text },
  badge: { position: 'absolute', top: -6, right: -6 },
  statusRow: { flexDirection: 'row', gap: 2, marginTop: 2, minHeight: 16 },
  statusBadge: { flexDirection: 'row', alignItems: 'center', backgroundColor: ui.surfaceRaised, borderWidth: 1, borderColor: ui.outline, borderRadius: 4, paddingHorizontal: 2, gap: 1 },
  statusSeconds: { fontSize: 10, color: ui.text },
  enemyStatus: { position: 'absolute', bottom: -14, left: 0, right: 0, alignItems: 'center' },
  focused: { borderStyle: 'dashed', borderColor: ui.danger, borderWidth: 3, boxShadow: '0 0 12px rgba(156,74,60,0.5)' },
  focusBadge: { position: 'absolute', top: -6, left: -6 },
  windUpRim: { position: 'absolute', borderColor: ui.danger, borderWidth: 3, boxShadow: '0 0 14px rgba(156,74,60,0.85)' },
  moundRing: { position: 'absolute', borderColor: ui.keyword, borderWidth: 2, overflow: 'hidden' },
  moundFill: { position: 'absolute', bottom: 0, left: 0, right: 0, backgroundColor: 'rgba(214,190,140,0.4)' },
  moundText: { color: ui.keyword },
  intentBadge: { position: 'absolute', top: -18, left: -12, right: -12, alignItems: 'center' },
  intentFrame: { flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: ui.background, borderWidth: 2, borderRadius: 4, paddingHorizontal: 3, minHeight: 20 },
  intentAll: { fontSize: 10, color: ui.text },
  intentDamage: { fontSize: 12 },
  lines: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  dot: { position: 'absolute', width: DOT, height: DOT, opacity: 0.85 },
  windUpBadge: { position: 'absolute', bottom: -8, left: 0, right: 0, alignItems: 'center' },
  windUpText: { fontSize: 10, color: ui.danger, backgroundColor: ui.background, paddingHorizontal: 2 },
  out: { opacity: 0.35, filter: [{ grayscale: 1 }] },
  gauge: { alignSelf: 'stretch', height: 5, backgroundColor: ui.background, borderWidth: 1, borderColor: ui.outline },
  gaugeFill: { height: '100%', backgroundColor: ui.gild },
  flash: { position: 'absolute', top: -4, right: 0, fontSize: 18, fontWeight: 'bold' },
  ticker: { minHeight: 30, justifyContent: 'center' },
  line: { color: ui.textMuted, fontSize: 13, textAlign: 'center' },
  info: { color: ui.text, fontSize: 13, textAlign: 'center' },
  rail: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  railSide: { flex: 1, justifyContent: 'center' },
  railLines: { height: 8 },
  clockRow: { flexDirection: 'row', gap: 10 },
  clockBtn: { width: 46, height: 40, alignItems: 'center', justifyContent: 'center', backgroundColor: ui.surfaceRaised, borderWidth: 2, borderColor: ui.outline },
  clockOn: { backgroundColor: ui.surfaceSelected, borderColor: bronze.highlight },
  deckZone: { flexGrow: 1, flexShrink: 0, justifyContent: 'center' },
  deck: { flexDirection: 'row', gap: DECK_GAP, marginVertical: 6 },
  deckColumn: { flex: 1, gap: 20, alignItems: 'center' },
  specialBtn: { alignItems: 'center', justifyContent: 'center', gap: 4, backgroundColor: ui.surfaceRaised, borderWidth: 2, borderColor: ui.outline, paddingHorizontal: 4 },
  deckLabel: { fontSize: 13, color: ui.text },
  queued: { backgroundColor: ui.surfaceSelected, borderColor: bronze.highlight, boxShadow: '0 0 14px rgba(181,143,90,0.35)' },
  queuedText: { color: bronze.highlight },
  spent: { opacity: 0.35, filter: [{ grayscale: 1 }] },
  uses: { position: 'absolute', top: 2, right: 4, fontSize: 12, color: ui.text },
  cooldownSweep: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(10,8,6,0.72)', borderTopLeftRadius: 6, borderTopRightRadius: 6, pointerEvents: 'none' },
  cooldownText: { position: 'absolute', top: 2, right: 4, fontSize: 12, color: ui.text },
  glint: { position: 'absolute', left: 0, top: 0, pointerEvents: 'none' },
  consumableBtn: { width: CONSUMABLE_SIZE, height: CONSUMABLE_SIZE, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: ui.surfaceRaised, borderWidth: 2, borderColor: ui.outline },
  consumableText: { position: 'absolute', right: 4, bottom: 1, color: ui.text, fontSize: 14, textShadowColor: ui.outline, textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 0 },
  tutorial: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  tutorialTitle: { fontSize: 24, marginBottom: 8 },
  tutorialText: { fontSize: 16, marginBottom: 12 },
});
