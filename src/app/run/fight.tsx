import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PanResponder, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { GameIcon } from '@/components/GameIcon';
import { HpBar } from '@/components/HpBar';
import { IconLabel } from '@/components/IconLabel';
import { Panel } from '@/components/Panel';
import { Text } from '@/components/Text';
import { ThreatSockets } from '@/components/ThreatSockets';
import { bossById, mobById } from '@/content/enemies';
import { fightRules } from '@/content/fight';
import { heroClasses } from '@/content/heroes';
import { itemById } from '@/content/lookup';
import { specials } from '@/content/specials';
import { fightSpeeds, roomLooks } from '@/content/ui';
import * as rules from '@/game/dungeon/run';
import type { FightEvent, PlayerAction, Row } from '@/game/expeditions/simulate';
import { outcome, replay, specialTarget, step, view as viewOf, type FightState, type FightView } from '@/game/fight/fight';
import { useRunRoute } from '@/hooks/useRunRoute';
import { useGameStore } from '@/store/gameStore';
import { colors, ui } from '@/theme';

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
    if (s.down) flashes[key] = { text: 'down', color: colors.danger };
    else if (s.hurt > 0) flashes[key] = { text: `-${Math.round(s.hurt)}`, color: colors.danger };
    else if (s.heal > 0) flashes[key] = { text: `+${Math.round(s.heal)}`, color: ui.good };
    else if (s.dodge) flashes[key] = { text: 'dodge', color: ui.brassLight };
  }
  return flashes;
}

/** The round's specials and consumables, as ticker lines. */
function linesOf(events: FightEvent[], names: string[]) {
  return events.flatMap((e) =>
    e.kind === 'special'
      ? [`${names[e.hero]}: ${specials[e.specialId].name}`]
      : e.kind === 'consumable'
        ? [`${names[e.hero]} uses ${itemById[e.itemId].name}`]
        : e.kind === 'revive'
          ? [`${names[e.hero]} is back up`]
          : [],
  );
}

/** A hero on the battlefield: drag them across to change rows (it costs their next attack). */
function HeroFigure({
  hero,
  index,
  flash,
  pickable,
  onPick,
  onDragRow,
}: {
  hero: FightView['heroes'][number];
  index: number;
  flash?: Flash;
  pickable: boolean;
  onPick: () => void;
  onDragRow: (row: Row) => void;
}) {
  const responder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy),
        onPanResponderRelease: (_, g) => {
          if (g.dx > 30) onDragRow('front');
          else if (g.dx < -30) onDragRow('back');
        },
      }),
    [onDragRow],
  );
  const heroClass = heroClasses[hero.classId];
  return (
    <Pressable
      {...responder.panHandlers}
      accessibilityLabel={`${hero.name}, ${hero.row} row`}
      onPress={pickable ? onPick : undefined}
      style={[styles.figure, hero.out && styles.out, pickable && styles.pickable]}
      testID={`hero-${index}`}
    >
      <GameIcon emoji={heroClass.emoji} icon={heroClass.icon} size={34} />
      <Text style={styles.figureName} numberOfLines={1}>
        {hero.name}
      </Text>
      <HpBar hp={hero.hp} maxHp={hero.maxHp} />
      {flash ? <Text style={[styles.flash, { color: flash.color }]}>{flash.text}</Text> : null}
    </Pressable>
  );
}

export default function Fight() {
  const run = useRunRoute('fight');
  const profile = useGameStore((s) => s.profile);
  const updateProfile = useGameStore((s) => s.updateProfile);
  const recordFight = useGameStore((s) => s.recordFight);
  const finishFight = useGameStore((s) => s.finishFight);
  const insets = useSafeAreaInsets();
  const pending = run?.pending?.kind === 'fight' ? run.pending : null;
  // The fight, rebuilt once from its seed and input log: a fight the app lost comes back paused where it stopped.
  const [boot] = useState(() => {
    if (!run || !profile || !pending) return null;
    const setup = rules.roomFight(run, profile.roster, pending.roomId);
    return { setup, state: replay(setup.party, setup.room, setup.seed, pending.inputs, setup.carry, fightRules, pending.round) };
  });
  const fight = useRef<FightState | null>(boot?.state ?? null);
  const setup = boot?.setup ?? null;
  const queued = useRef<PlayerAction[]>([]);
  const [view, setView] = useState<FightView | null>(() => (boot ? viewOf(boot.state) : null));
  const [paused, setPaused] = useState(() => !!pending && pending.round > 0);
  const [speed, setSpeed] = useState<(typeof fightSpeeds)[number]>(1);
  const [picking, setPicking] = useState<Picking | null>(null);
  const [flashes, setFlashes] = useState<Record<string, Flash>>({});
  const [lines, setLines] = useState<string[]>([]);
  const [pendingCount, setPendingCount] = useState(0);
  // The one-time tutorial on the first fight: nothing fires on its own.
  const [tutorial, setTutorial] = useState(() => !!(profile && !profile.seenTutorial && pending));

  // A fight replayed to its end only needs its outcome.
  useEffect(() => {
    if (boot?.state.done) finishFight(outcome(boot.state)!);
  }, [boot, finishFight]);

  const queue = useCallback((action: PlayerAction) => {
    queued.current.push(action);
    setPendingCount(queued.current.length);
  }, []);

  const tick = useCallback(() => {
    const state = fight.current;
    if (!state || state.done) return;
    const actions = queued.current.splice(0);
    setPendingCount(0);
    const { events } = step(state, actions);
    recordFight(state.inputs, state.round);
    const names = viewOf(state).heroes.map((h) => h.name);
    setFlashes(flashesOf(events));
    setTimeout(() => setFlashes({}), FLASH_MS / speed);
    const said = linesOf(events, names);
    if (said.length > 0) setLines((old) => [...old, ...said].slice(-3));
    setView(viewOf(state));
    if (state.done) setTimeout(() => finishFight(outcome(state)!), 900);
  }, [recordFight, finishFight, speed]);

  const done = view?.done ?? true;
  useEffect(() => {
    if (paused || picking || tutorial || done) return;
    const timer = setInterval(tick, fightRules.roundMs / speed);
    return () => clearInterval(timer);
  }, [paused, picking, tutorial, done, speed, tick]);

  if (!run || !profile || !pending || !setup || !view) return null;
  const room = run.map.rooms[pending.roomId];
  const sockets = rules.threatSockets(run, profile.roster, setup.room.threats);

  const playSpecial = (heroId: string) => {
    const hero = view.heroes.find((h) => h.heroId === heroId)!;
    const target = hero.special ? specialTarget(specials[hero.special]) : null;
    if (target) setPicking({ heroId, kind: 'special', side: target === 'enemy' ? 'enemy' : 'hero' });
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
  const column = (row: Row) =>
    view.heroes.map((hero, i) => ({ hero, i })).filter(({ hero }) => hero.row === row);

  return (
    <View style={[styles.screen, { paddingTop: insets.top + 4, paddingBottom: insets.bottom + 4 }]}>
      <View style={styles.bar}>
        <IconLabel emoji={roomLooks[room.type].emoji} label={`${roomLooks[room.type].name} · round ${view.round}`} labelStyle={styles.barText} />
        <IconLabel emoji="🕯️" label={String(run.torches)} labelStyle={styles.barText} />
        <Button small title={paused ? 'Play' : 'Pause'} onPress={() => setPaused((p) => !p)} />
        <Button small title={`${speed}x`} onPress={() => setSpeed((s) => (s === 1 ? 2 : 1))} />
      </View>
      {sockets.length > 0 ? <ThreatSockets sockets={sockets} /> : null}

      <View style={styles.field}>
        <View style={styles.heroes}>
          {(['back', 'front'] as const).map((row) => (
            <View key={row} style={styles.column}>
              <Text style={styles.rowLabel}>{row}</Text>
              {column(row).map(({ hero, i }) => (
                <HeroFigure
                  key={hero.heroId}
                  hero={hero}
                  index={i}
                  flash={flashes[`h${i}`]}
                  pickable={picking?.side === 'hero' && hero.out}
                  onPick={() => pick('hero', i)}
                  onDragRow={(to) => to !== hero.row && queue({ kind: 'row', heroId: hero.heroId, row: to })}
                />
              ))}
            </View>
          ))}
        </View>
        <View style={styles.enemies}>
          {view.enemies.map((enemy, i) => {
            const def = mobById[enemy.id] ?? bossById[enemy.id];
            const down = enemy.hp <= 0;
            const flash = flashes[`e${i}`];
            return (
              <Pressable
                key={i}
                accessibilityRole="button"
                accessibilityLabel={`${enemy.name}${view.focus === i ? ', focused' : ''}`}
                disabled={down}
                onPress={() => (picking?.side === 'enemy' ? pick('enemy', i) : queue({ kind: 'focus', enemy: view.focus === i ? null : i }))}
                style={[styles.enemy, view.focus === i && styles.focused, down && styles.out, picking?.side === 'enemy' && !down && styles.pickable]}
              >
                <View style={styles.enemyTop}>
                  <Text style={styles.enemyName} numberOfLines={1}>
                    {enemy.name}
                  </Text>
                  {enemy.staggered ? <GameIcon emoji="💫" size={16} /> : null}
                </View>
                <HpBar hp={enemy.hp} maxHp={enemy.maxHp} height={8} />
                <Text style={styles.enemyTags}>{def.tags.join(' · ')}</Text>
                {flash ? <Text style={[styles.flash, { color: flash.color }]}>{flash.text}</Text> : null}
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.ticker}>
        {picking ? (
          <View style={styles.pickRow}>
            <Text style={styles.pickText}>{picking.side === 'enemy' ? 'Tap an enemy' : 'Tap a fallen ally'}</Text>
            <Button small title="Cancel" onPress={() => setPicking(null)} />
          </View>
        ) : (
          lines.map((line, i) => (
            <Text key={`${i}${line}`} style={styles.line}>
              {line}
            </Text>
          ))
        )}
      </View>

      <View style={styles.controls}>
        {view.heroes.map((hero) => {
          const special = hero.special ? specials[hero.special] : null;
          const item = hero.consumable ? itemById[hero.consumable] : null;
          return (
            <View key={hero.heroId} style={styles.control}>
              <View style={styles.controlName}>
                <Text style={styles.controlText} numberOfLines={1}>
                  {hero.name}
                </Text>
                <HpBar hp={hero.hp} maxHp={hero.maxHp} />
              </View>
              {special ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={special.name}
                  disabled={!hero.specialReady || hero.out}
                  onPress={() => playSpecial(hero.heroId)}
                  style={[styles.action, (!hero.specialReady || hero.out) && styles.spent]}
                >
                  <GameIcon emoji="✨" icon={special.icon} size={26} />
                  <Text style={styles.actionText} numberOfLines={1}>
                    {special.name}
                  </Text>
                </Pressable>
              ) : null}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={item ? `${item.name}, ${hero.consumableCharges} left` : hero.potionLeft ? 'Second potion' : 'No consumable'}
                disabled={hero.out || (hero.consumableCharges <= 0 && !hero.potionLeft)}
                onPress={() => playConsumable(hero.heroId)}
                style={[styles.action, styles.consumable, (hero.out || (hero.consumableCharges <= 0 && !hero.potionLeft)) && styles.spent]}
              >
                <GameIcon emoji={item?.emoji ?? '🫙'} icon={item?.icon} size={26} />
                <Text style={styles.actionText}>{hero.consumableCharges > 0 ? String(hero.consumableCharges) : hero.potionLeft ? '+' : '0'}</Text>
              </Pressable>
            </View>
          );
        })}
        {pendingCount > 0 ? <Text style={styles.queued}>{`${pendingCount} order${pendingCount > 1 ? 's' : ''} for the next round`}</Text> : null}
      </View>
      {tutorial ? (
        <View style={styles.tutorial}>
          <Panel>
            <Text style={styles.tutorialTitle}>First fight</Text>
            <Text style={styles.tutorialText}>
              Nothing acts on its own: a hero’s special and consumable fire only when you tap them, at the start of the next round. Tap an enemy to focus attacks on it; drag a hero sideways to change rows.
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
  screen: { flex: 1, backgroundColor: ui.woodDeep, paddingHorizontal: 10, gap: 6 },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  barText: { color: ui.onWood, fontSize: 15 },
  field: { flex: 1, flexDirection: 'row', gap: 8, backgroundColor: ui.woodDark, borderWidth: 2, borderColor: ui.outline, padding: 6 },
  heroes: { flex: 1, flexDirection: 'row', gap: 4 },
  column: { flex: 1, gap: 6, alignItems: 'stretch' },
  rowLabel: { color: ui.onWoodMuted, fontSize: 12, textAlign: 'center' },
  figure: { alignItems: 'center', backgroundColor: ui.woodMid, borderWidth: 2, borderColor: ui.outline, padding: 4, gap: 2 },
  figureName: { color: ui.onWood, fontSize: 13 },
  enemies: { flex: 1.1, gap: 6, justifyContent: 'center' },
  enemy: { backgroundColor: ui.parchment, borderWidth: 2, borderColor: ui.outline, padding: 4, gap: 2 },
  enemyTop: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  enemyName: { flex: 1, fontSize: 14 },
  enemyTags: { fontSize: 11, color: colors.muted },
  focused: { borderStyle: 'dashed', borderColor: ui.ember, borderWidth: 3 },
  pickable: { borderColor: ui.brassLight, borderWidth: 3 },
  out: { opacity: 0.35 },
  flash: { position: 'absolute', top: 0, right: 4, fontSize: 18, fontWeight: 'bold' },
  ticker: { minHeight: 54, justifyContent: 'flex-end' },
  line: { color: ui.onWood, fontSize: 14 },
  pickRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  pickText: { color: ui.brassLight, fontSize: 18, flex: 1 },
  controls: { flex: 1, gap: 6 },
  control: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: ui.woodDark, borderWidth: 2, borderColor: ui.outline, padding: 6 },
  controlName: { width: 80, gap: 2 },
  controlText: { color: ui.onWood, fontSize: 14 },
  action: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: ui.woodMid, borderWidth: 2, borderColor: ui.brassDim, padding: 6, minHeight: 48 },
  consumable: { flex: 0, minWidth: 64, justifyContent: 'center' },
  spent: { opacity: 0.4 },
  actionText: { color: ui.onWood, fontSize: 14, flexShrink: 1 },
  queued: { color: ui.brassLight, fontSize: 13, textAlign: 'center' },
  tutorial: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  tutorialTitle: { fontSize: 24, color: ui.onWood, marginBottom: 8 },
  tutorialText: { color: ui.onWood, fontSize: 16, marginBottom: 12 },
});
