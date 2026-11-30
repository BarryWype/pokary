import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PanResponder, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BronzeFrame } from '@/components/BronzeFrame';
import { Button } from '@/components/Button';
import { GameIcon } from '@/components/GameIcon';
import { HpBar } from '@/components/HpBar';
import { IconLabel } from '@/components/IconLabel';
import { Panel } from '@/components/Panel';
import { Text } from '@/components/Text';
import { ThreatSockets } from '@/components/ThreatSockets';
import { fightRules } from '@/content/fight';
import { heroClasses } from '@/content/heroes';
import { itemById } from '@/content/lookup';
import { specials } from '@/content/specials';
import { enemyLooks, fightSpeeds, roomLooks } from '@/content/ui';
import * as rules from '@/game/dungeon/run';
import type { FightEvent, PlayerAction, Row } from '@/game/expeditions/simulate';
import { focusTarget, outcome, replay, specialTarget, step, view as viewOf, type FightState, type FightView } from '@/game/fight/fight';
import { formationSwap, plannedFocus, plannedRows, withRowOrders } from '@/game/fight/formation';
import { useRunRoute } from '@/hooks/useRunRoute';
import { useGameStore } from '@/store/gameStore';
import { bronze, ui } from '@/theme';

/** A choice waiting on a target the player taps. */
type Picking = { heroId: string; kind: 'special' | 'consumable'; side: 'enemy' | 'hero' };
/** A number floating over a hero or an enemy for a moment. */
type Flash = { text: string; color: string };

const FLASH_MS = 700;

/** The round's events, summed per hero and enemy: damage taken, healing, falls. */
function flashesOf(events: FightEvent[]) {
  const sums = new Map<string, { hurt: number; heal: number; down: boolean; dodge: boolean }>();
  const at = (key: string) => sums.get(key) ?? sums.set(key, { hurt: 0, heal: 0, down: false, dodge: false }).get(key)!;
  for (const e of events) {
    if (e.kind === 'hit') at(`e${e.enemy}`).hurt += e.amount;
    else if (e.kind === 'hurt') at(`h${e.hero}`).hurt += e.amount;
    else if (e.kind === 'heal') at(`h${e.hero}`).heal += e.amount;
    else if (e.kind === 'enemyDown') at(`e${e.enemy}`).down = true;
    else if (e.kind === 'heroDown') at(`h${e.hero}`).down = true;
    else if (e.kind === 'dodge') at(`h${e.hero}`).dodge = true;
  }
  const flashes: Record<string, Flash> = {};
  for (const [key, s] of sums) {
    if (s.down) flashes[key] = { text: 'down', color: ui.danger };
    else if (s.hurt > 0) flashes[key] = { text: `-${Math.round(s.hurt)}`, color: ui.danger };
    else if (s.heal > 0) flashes[key] = { text: `+${Math.round(s.heal)}`, color: ui.goodText };
    else if (s.dodge) flashes[key] = { text: 'dodge', color: ui.gild };
  }
  return flashes;
}

/** The round's specials and consumables, as ticker lines. */
function linesOf(events: FightEvent[], names: string[], enemyNames: string[]) {
  return events.flatMap((e) =>
    e.kind === 'special'
      ? [`${names[e.hero]}: ${specials[e.specialId].name}`]
      : e.kind === 'specialFailed'
        ? [`${names[e.hero]}: ${specials[e.specialId].name} failed`]
        : e.kind === 'consumable'
          ? [`${names[e.hero]} uses ${itemById[e.itemId].name}`]
          : e.kind === 'revive'
            ? [`${names[e.hero]} is back up`]
            : e.kind === 'windUp'
              ? [`${enemyNames[e.enemy]} winds up: ${e.name}`]
              : e.kind === 'roar'
                ? [`${enemyNames[e.enemy]} roars`]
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

/** The lane a hero dragged `dx` from `target` lands in: past halfway is the other lane. */
const landing = (target: number, dx: number): Row => (target + dx > FRONT_OFFSET / 2 ? 'front' : 'back');

/** A hero on the battlefield: the class token, its name and HP under it; slide it sideways to change lanes. */
function HeroToken({
  hero,
  index,
  size,
  moving,
  reduceMotion,
  flash,
  pickable,
  unpickable,
  onPick,
  onDragRow,
}: {
  hero: FightView['heroes'][number];
  index: number;
  size: number;
  /** A row order waits for the next round: the hero will lose their next turn. */
  moving: boolean;
  reduceMotion: boolean;
  flash?: Flash;
  pickable: boolean;
  /** Another hero is being picked: this one can't be. */
  unpickable: boolean;
  onPick: () => void;
  onDragRow: (heroId: string, row: Row) => void;
}) {
  const target = hero.row === 'front' ? FRONT_OFFSET : 0;
  const base = useSharedValue(target);
  const drag = useSharedValue(0);

  useEffect(() => {
    base.set(reduceMotion ? target : withTiming(target, { duration: LANE_MS, easing: Easing.out(Easing.cubic) }));
  }, [target, reduceMotion, base]);

  // The callbacks are stable, so the responder lasts the whole gesture.
  const heroId = hero.heroId;
  const row = hero.row;
  const responder = useMemo(
    () =>
      PanResponder.create({
      // Taken in the capture phase, so a sideways slide wins over the token's tap.
      onMoveShouldSetPanResponderCapture: (_, g) => Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy),
      onPanResponderMove: (_, g) => {
        drag.set(Math.max(-target, Math.min(FRONT_OFFSET - target, g.dx)));
      },
      onPanResponderRelease: (_, g) => {
        const to = landing(target, g.dx);
        base.set(base.get() + drag.get());
        drag.set(0);
        if (to !== row) onDragRow(heroId, to);
        else base.set(reduceMotion ? target : withTiming(target, { duration: LANE_MS, easing: Easing.out(Easing.cubic) }));
      },
      onPanResponderTerminate: () => {
        base.set(target);
        drag.set(0);
      },
    }),
    [target, row, heroId, reduceMotion, base, drag, onDragRow],
  );

  const slide = useAnimatedStyle(() => ({ transform: [{ translateX: base.value + drag.value }] }));
  const heroClass = heroClasses[hero.classId];
  return (
    <Animated.View {...responder.panHandlers} style={[styles.heroToken, { width: size + 8 }, slide]}>
      <Pressable
        accessibilityLabel={`${hero.name}, ${hero.row} row${moving ? ', moving' : ''}`}
        onPress={pickable ? onPick : undefined}
        style={[styles.heroTokenInner, (hero.out || unpickable) && styles.out]}
        testID={`hero-${index}`}
      >
        <BronzeFrame size="small" frameKey={`fight|${hero.heroId}`}>
          <View style={[styles.token, { width: size, height: size }, pickable && styles.pickable]}>
            <GameIcon emoji={heroClass.emoji} icon={heroClass.icon} size={Math.round(size * 0.75)} />
            {moving ? <Text style={styles.moving}>Moving</Text> : null}
          </View>
        </BronzeFrame>
        <View style={styles.tokenInfo}>
          <Text style={styles.tokenName} numberOfLines={1}>
            {hero.name}
          </Text>
          <HpBar hp={hero.hp} maxHp={hero.maxHp} height={6} />
          <View style={styles.gauge}>
            <View
              style={[
                styles.gaugeFill,
                { width: `${Math.min(100, Math.max(0, hero.gauge)) * 100}%` },
                hero.hasted && { backgroundColor: ui.goodText },
                hero.slowed && { backgroundColor: ui.keyword },
                hero.frozen && { backgroundColor: ui.textMuted },
              ]}
            />
          </View>
          <Text style={styles.tokenHp}>{`${Math.max(0, Math.round(hero.hp))}/${hero.maxHp}`}</Text>
        </View>
        {flash ? <Text style={[styles.flash, { color: flash.color }]}>{flash.text}</Text> : null}
      </Pressable>
    </Animated.View>
  );
}

/** One hero's controls under the field: the special and the consumable. Long-press a button to read what it does. */
function DeckColumn({
  hero,
  size,
  queuedSpecial,
  queuedConsumable,
  onSpecial,
  onConsumable,
  onInfo,
}: {
  hero: FightView['heroes'][number];
  /** The special button's side; the consumable's is CONSUMABLE_SIZE. */
  size: number;
  queuedSpecial: boolean;
  queuedConsumable: boolean;
  onSpecial: () => void;
  onConsumable: () => void;
  onInfo: (text: string) => void;
}) {
  const special = hero.special ? specials[hero.special] : null;
  const item = hero.consumable ? itemById[hero.consumable] : null;
  const specialSpent = !special || !hero.specialReady || hero.out;
  const consumableSpent = hero.out || (hero.consumableCharges <= 0 && !hero.potionLeft);
  // Counts show only when there's more than one use: one use left needs no number, none shows as greyed.
  const uses = special && Number.isFinite(hero.specialUses) && hero.specialUses >= 2 ? `${hero.specialUses}×` : null;
  const charges = hero.consumableCharges + (hero.potionLeft ? 1 : 0);
  // A spent button stays tappable, to say why it does nothing.
  const why = (name: string, none: string) => onInfo(hero.out ? `${hero.name} is down` : `${name}: ${none}`);
  return (
    <View style={styles.deckColumn}>
      <BronzeFrame size="small" frameKey={`fight|${hero.heroId}|special`} style={specialSpent && !queuedSpecial ? styles.spent : undefined}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={special ? `${special.name}${uses ? `, ${uses}` : ''}` : 'No special'}
          accessibilityState={{ disabled: specialSpent }}
          disabled={!special || queuedSpecial}
          onPress={() => (specialSpent ? why(special!.name, 'no uses left') : onSpecial())}
          onLongPress={special ? () => onInfo(`${special.name}: ${special.description}`) : undefined}
          style={[styles.specialBtn, { width: size, height: size }, queuedSpecial && styles.queued]}
        >
          {special ? <GameIcon emoji="✨" icon={special.icon} size={Math.round(size * 0.48)} /> : null}
          <Text style={[styles.deckLabel, queuedSpecial && styles.queuedText]} numberOfLines={1}>
            {queuedSpecial ? 'Queued' : (special?.name ?? '—')}
          </Text>
          {uses ? <Text style={styles.uses}>{uses}</Text> : null}
        </Pressable>
      </BronzeFrame>
      <BronzeFrame size="small" frameKey={`fight|${hero.heroId}|consumable`} style={consumableSpent && !queuedConsumable ? styles.spent : undefined}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={item ? `${item.name}, ${hero.consumableCharges} left` : hero.potionLeft ? 'Second potion' : 'No consumable'}
          accessibilityState={{ disabled: consumableSpent }}
          disabled={queuedConsumable}
          onPress={() => (consumableSpent ? why(item?.name ?? 'Consumable', 'none left') : onConsumable())}
          onLongPress={item ? () => onInfo(`${item.name}: ${item.description ?? ''}`) : undefined}
          style={[styles.consumableBtn, queuedConsumable && styles.queued]}
        >
          <GameIcon emoji={item?.emoji ?? '🫙'} icon={item?.icon} size={34} />
          {charges >= 2 ? <Text style={styles.consumableText}>{`${charges}×`}</Text> : null}
        </Pressable>
      </BronzeFrame>
    </View>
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
  const [picking, setPicking] = useState<Picking | null>(null);
  const [flashes, setFlashes] = useState<Record<string, Flash>>({});
  const [lines, setLines] = useState<string[]>([]);
  /** The orders waiting for the next round, shown on their buttons. */
  const [orders, setOrders] = useState<PlayerAction[]>([]);
  /** What a long-pressed button does, shown in the ticker until the next tap. */
  const [info, setInfo] = useState<string | null>(null);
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
  /** Slides a hero into a lane, swapping whoever stands there into the other one. */
  const moveTo = useCallback(
    (heroId: string, to: Row) => {
      if (!fight.current) return;
      const heroes = viewOf(fight.current).heroes;
      setQueue(withRowOrders(heroes, queued.current, formationSwap(plannedRows(heroes, queued.current), heroId, to)));
    },
    [setQueue],
  );

  const tick = useCallback(() => {
    const state = fight.current;
    if (!state || state.done) return;
    const actions = queued.current.splice(0);
    setOrders([]);
    const { events } = step(state, actions);
    recordFight(state.inputs, state.tick);
    const fresh = viewOf(state);
    const names = fresh.heroes.map((h) => h.name);
    setFlashes(flashesOf(events));
    setTimeout(() => setFlashes({}), FLASH_MS / speed);
    const said = linesOf(events, names, fresh.enemies.map((e) => e.name));
    if (said.length > 0) setLines((old) => [...old, ...said].slice(-2));
    setView(viewOf(state));
    if (state.done) setTimeout(() => finishFight(outcome(state)!), 900);
  }, [recordFight, finishFight, speed]);

  const done = view?.done ?? true;
  useEffect(() => {
    if (paused || picking || tutorial || done) return;
    const timer = setInterval(tick, fightRules.tickMs / speed);
    return () => clearInterval(timer);
  }, [paused, picking, tutorial, done, speed, tick]);

  if (!run || !profile || !pending || !setup || !view) return null;
  const room = run.map.rooms[pending.roomId];
  const sockets = rules.threatSockets(run, profile.roster, setup.room.threats);

  const playSpecial = (heroId: string) => {
    const hero = view.heroes.find((h) => h.heroId === heroId)!;
    const target = hero.special ? specialTarget(specials[hero.special]) : null;
    const aimed = hero.special ? focusTarget(specials[hero.special], view.enemies, plannedFocus(view.focus, queued.current)) : null;
    if (aimed) {
      queue({ kind: 'special', heroId, target: aimed });
      setLines((old) => [...old, `${specials[hero.special!].name} → ${view.enemies[aimed.index].name}`].slice(-2));
    } else if (target) setPicking({ heroId, kind: 'special', side: target === 'enemy' ? 'enemy' : 'hero' });
    else queue({ kind: 'special', heroId });
  };
  const playConsumable = (heroId: string) => {
    const hero = view.heroes.find((h) => h.heroId === heroId)!;
    const item = hero.consumable ? itemById[hero.consumable] : null;
    if (item?.slot === 'consumable' && item.elixir?.kind === 'revive') setPicking({ heroId, kind: 'consumable', side: 'hero' });
    else queue({ kind: 'consumable', heroId });
  };
  const pick = (side: 'enemy' | 'hero', index: number) => {
    if (!picking || picking.side !== side) return;
    queue({ kind: picking.kind, heroId: picking.heroId, target: { side, index } });
    setPicking(null);
  };
  const ordered = (kind: 'special' | 'consumable', heroId: string) => orders.some((o) => o.kind === kind && o.heroId === heroId);
  // Orders show at once, before the round plays them: heroes in their new lane, the focus on its new enemy.
  const lanes = plannedRows(view.heroes, orders);
  const focus = plannedFocus(view.focus, orders);

  const crowd = view.enemies.length > 4;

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
      </View>
      {sockets.length > 0 ? <ThreatSockets sockets={sockets} /> : null}

      <BronzeFrame size="large" frameKey="fight|field" style={styles.fieldFrame}>
        <View style={[styles.field, { paddingVertical: compact ? 14 : 28 }]}>
          <View style={[styles.heroes, { gap: compact ? 6 : 12 }]}>
            {lanes.map((hero, i) => (
              <HeroToken
                key={hero.heroId}
                hero={hero}
                index={i}
                size={compact ? TOKEN.short : TOKEN.tall}
                moving={orders.some((o) => o.kind === 'row' && o.heroId === hero.heroId)}
                reduceMotion={reduceMotion}
                flash={flashes[`h${i}`]}
                pickable={picking?.side === 'hero' && hero.out}
                unpickable={picking?.side === 'hero' && !hero.out}
                onPick={() => pick('hero', i)}
                onDragRow={moveTo}
              />
            ))}
          </View>
          <View style={styles.enemies}>
            {view.enemies.map((enemy, i) => {
              const down = enemy.hp <= 0;
              const flash = flashes[`e${i}`];
              const look = enemyLooks[enemy.tags[0]] ?? enemyLooks.default;
              const size = enemy.isBoss ? (compact ? ENEMY.shortBoss : ENEMY.boss) : crowd ? ENEMY.crowd : compact ? ENEMY.short : ENEMY.tall;
              return (
                <Pressable
                  key={i}
                  accessibilityRole="button"
                  accessibilityLabel={`${enemy.name}${focus === i ? ', focused' : ''}`}
                  disabled={down}
                  testID={`enemy-${i}`}
                  onPress={() => (picking?.side === 'enemy' ? pick('enemy', i) : queue({ kind: 'focus', enemy: focus === i ? null : i }))}
                  style={[styles.enemy, down && styles.out]}
                >
                  <View
                    style={[
                      styles.enemyToken,
                      { width: size, height: size, borderRadius: size / 2 },
                      enemy.isBoss && styles.boss,
                      focus === i && styles.focused,
                      enemy.windUp !== null && !down && styles.windUp,
                      picking?.side === 'enemy' && !down && styles.pickable,
                    ]}
                  >
                    <GameIcon emoji={look.emoji} icon={look.icon} size={Math.round(size * 0.66)} />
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
                    {enemy.intent && !down ? (
                      <View style={styles.intentBadge}>
                        {enemy.intent === 'all' ? (
                          <Text style={styles.intentAll}>all</Text>
                        ) : (
                          <GameIcon
                            emoji={heroClasses[view.heroes[enemy.intent.hero]?.classId ?? 'warrior'].emoji}
                            icon={heroClasses[view.heroes[enemy.intent.hero]?.classId ?? 'warrior'].icon}
                            size={16}
                          />
                        )}
                      </View>
                    ) : null}
                    {enemy.windUp !== null && !down ? (
                      <View style={styles.windUpBadge}>
                        <Text style={styles.windUpText}>{enemy.windUp.toFixed(1)}</Text>
                      </View>
                    ) : null}
                  </View>
                  <View style={styles.enemyInfo}>
                    <Text style={styles.enemyName} numberOfLines={1}>
                      {enemy.name}
                    </Text>
                    <HpBar hp={enemy.hp} maxHp={enemy.maxHp} height={5} />
                    <View style={styles.gauge}>
                      <View
                        style={[
                          styles.gaugeFill,
                          { width: `${Math.min(100, Math.max(0, enemy.gauge)) * 100}%` },
                          enemy.hasted && { backgroundColor: ui.goodText },
                          enemy.slowed && { backgroundColor: ui.keyword },
                          enemy.frozen && { backgroundColor: ui.textMuted },
                        ]}
                      />
                    </View>
                  </View>
                  {flash ? <Text style={[styles.flash, { color: flash.color }]}>{flash.text}</Text> : null}
                </Pressable>
              );
            })}
          </View>
        </View>
      </BronzeFrame>

      <View style={styles.ticker}>
        {picking ? (
          <View style={styles.pickRow}>
            <Text style={styles.pickText}>{picking.side === 'enemy' ? 'Tap an enemy' : 'Tap a fallen ally'}</Text>
            <Button small title="Cancel" onPress={() => setPicking(null)} />
          </View>
        ) : info ? (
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
          {view.heroes.map((hero) => (
            <DeckColumn
              key={hero.heroId}
              hero={hero}
              size={specialSize}
              queuedSpecial={ordered('special', hero.heroId)}
              queuedConsumable={ordered('consumable', hero.heroId)}
              onSpecial={() => playSpecial(hero.heroId)}
              onConsumable={() => playConsumable(hero.heroId)}
              onInfo={setInfo}
            />
          ))}
        </View>
      </View>

      {tutorial ? (
        <View style={styles.tutorial}>
          <Panel>
            <Text style={styles.tutorialTitle}>First fight</Text>
            <Text style={styles.tutorialText}>
              Nothing acts on its own: a hero’s special and consumable (the buttons along the bottom) fire only when you tap them, at the start of the next round. Hold a button to read what it does. Tap an enemy to focus attacks on it; drag a hero sideways to change rows.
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
  enemy: { alignItems: 'center', gap: 3 },
  enemyToken: { alignItems: 'center', justifyContent: 'center', backgroundColor: ui.outline, borderWidth: 2, borderColor: bronze.shadow },
  boss: { borderColor: bronze.body, borderWidth: 3 },
  enemyInfo: { width: 90, gap: 2, alignItems: 'center' },
  enemyName: { fontSize: 12, color: ui.text },
  badge: { position: 'absolute', top: -6, right: -6 },
  focused: { borderStyle: 'dashed', borderColor: ui.danger, borderWidth: 3, boxShadow: '0 0 12px rgba(156,74,60,0.5)' },
  focusBadge: { position: 'absolute', top: -6, left: -6 },
  windUp: { borderColor: ui.danger, borderWidth: 3, boxShadow: '0 0 14px rgba(156,74,60,0.85)' },
  intentBadge: { position: 'absolute', top: -14, left: 0, right: 0, alignItems: 'center' },
  intentAll: { fontSize: 9, color: ui.danger, backgroundColor: ui.background, paddingHorizontal: 3 },
  windUpBadge: { position: 'absolute', bottom: -8, left: 0, right: 0, alignItems: 'center' },
  windUpText: { fontSize: 10, color: ui.danger, backgroundColor: ui.background, paddingHorizontal: 2 },
  pickable: { borderColor: bronze.highlight, borderWidth: 3, boxShadow: '0 0 12px rgba(181,143,90,0.45)' },
  out: { opacity: 0.35, filter: [{ grayscale: 1 }] },
  gauge: { alignSelf: 'stretch', height: 5, backgroundColor: ui.background, borderWidth: 1, borderColor: ui.outline },
  gaugeFill: { height: '100%', backgroundColor: ui.gild },
  flash: { position: 'absolute', top: -4, right: 0, fontSize: 18, fontWeight: 'bold' },
  ticker: { minHeight: 30, justifyContent: 'center' },
  line: { color: ui.textMuted, fontSize: 13, textAlign: 'center' },
  info: { color: ui.text, fontSize: 13, textAlign: 'center' },
  pickRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  pickText: { color: bronze.highlight, fontSize: 18, flex: 1 },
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
  consumableBtn: { width: CONSUMABLE_SIZE, height: CONSUMABLE_SIZE, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: ui.surfaceRaised, borderWidth: 2, borderColor: ui.outline },
  consumableText: { position: 'absolute', right: 4, bottom: 1, color: ui.text, fontSize: 14, textShadowColor: ui.outline, textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 0 },
  tutorial: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  tutorialTitle: { fontSize: 24, marginBottom: 8 },
  tutorialText: { fontSize: 16, marginBottom: 12 },
});
