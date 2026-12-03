import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Image, Modal, PanResponder, Pressable, ScrollView, StyleSheet, View, useWindowDimensions, type ImageSourcePropType, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BronzeFrame } from '@/components/BronzeFrame';
import { Button } from '@/components/Button';
import { PixelFx } from '@/components/fx/PixelFx';
import { useFxQueue } from '@/components/fx/useFxQueue';
import { useScreenFocused } from '@/components/fx/useScreenFocused';
import { GameIcon } from '@/components/GameIcon';
import { HpBar } from '@/components/HpBar';
import { Text } from '@/components/Text';
import { TiledImage } from '@/components/TiledImage';
import { actOneFx, dungeonFx, mapFx } from '@/content/fx';
import { bakedFx, type FxName } from '@/content/fx.generated';
import { bossById, mobById } from '@/content/enemies';
import { heroClasses } from '@/content/heroes';
import { locationById, runRules } from '@/content/locations';
import { threatById } from '@/content/lookup';
import { familyRules } from '@/content/families';
import { portraits, ravineText, storyCards, storyRules, storySequences, tamsinText, woodsText, type StoryCardDef } from '@/content/story';
import { markCardSeen } from '@/game/story';
import { enemyLooks, mapArt, roomMarkHints, roomMarks } from '@/content/ui';
import { StoryCard } from '@/components/StoryCard';
import { doorId } from '@/game/dungeon/generate';
import { elbowLegs, knownBounds, legRect, offscreen, scrollTarget } from '@/game/dungeon/mapView';
import { roomMark } from '@/game/dungeon/marks';
import * as rules from '@/game/dungeon/run';
import type { RunHero, RunState } from '@/game/dungeon/types';
import type { PartyMember } from '@/game/expeditions/simulate';
import type { Profile } from '@/game/profile';
import { useRunRoute } from '@/hooks/useRunRoute';
import { useGameStore } from '@/store/gameStore';
import { bronze, ui } from '@/theme';

/** Torches at or under this many show the Darkness warning. */
const LOW_TORCHES = 2;
/** A key's glint stands this far below the corridor's middle, so the key itself sits on it. */
const KEY_RISE = 20;
/** The chips' icon side. */
const CHIP_ICON = 22;
/** A room's tile fills this share of its map cell; the rest is corridor. */
const TILE_SHARE = 0.74;
/** The legend's width: this share of the screen, at most LEGEND_MAX dp. */
const LEGEND_SHARE = 0.88;
const LEGEND_MAX = 360;

/** What a frontier room shows: only whether the way in is open or locked, and how to open it. */
/** The card under the map for a selected room that can't be walked into: its locked door's ways open. */
function RoomSheet({ run, profile, id, onClose }: { run: RunState; profile: Profile; id: string; onClose: () => void }) {
  const openDoor = useGameStore((s) => s.openDoor);
  const digThrough = useGameStore((s) => s.digThrough);
  const door = rules.lockedDoor(run, id);
  const ways = door ? rules.openings(run, profile.roster, door, profile.lockpicks) : null;
  const location = locationById[run.map.locationId];
  // A rubble door is dug through with torches (fewer with a standing Breaker).
  const rubble = door?.lock === 'rubble' ? door : null;
  const cost = rubble ? rules.rubbleCost(run, profile.roster, rubble) : 0;
  const breakerDeal = !!(location.caveIns && cost === location.caveIns.rubbleTorchesBreaker && location.caveIns.rubbleTorchesBreaker < location.caveIns.rubbleTorches);
  const digLabel = `${cost} torch${cost === 1 ? '' : 'es'}${breakerDeal ? ': Breaker' : ''}`;
  const shortBy = cost - run.torches;
  return (
    <BronzeFrame size="small" frameKey="map|sheet">
      <View style={styles.card}>
        <Text style={styles.sheetTitle}>{rubble ? 'A way blocked by rubble' : 'A locked door'}</Text>
        <View style={styles.row}>
          {rubble ? (
            <Button small title={`Dig through · ${digLabel}`} onPress={() => digThrough(rubble)} />
          ) : door && ways ? (
            door.lock === 'boss' ? (
              <Text style={styles.muted}>{`The boss door needs ${runRules.keysForBoss} keys.`}</Text>
            ) : (
              <>
                <Button small title="Open: Cunning" disabled={!ways.cunning} onPress={() => openDoor(door, 'cunning')} />
                <Button small title={`Lockpick (${profile.lockpicks})`} disabled={!ways.lockpick} onPress={() => openDoor(door, 'lockpick')} />
              </>
            )
          ) : null}
          <Button small title="Close" onPress={onClose} />
        </View>
        {rubble && shortBy > 0 ? <Text style={styles.warnText}>{`The dark will deepen by ${shortBy}.`}</Text> : null}
      </View>
    </BronzeFrame>
  );
}

/** A small bronze-framed count in the header: an icon, a value, and whatever else it needs. */
function Chip({
  frameKey,
  icon,
  fx,
  label,
  accessibilityLabel,
  warn,
  children,
}: {
  frameKey: string;
  icon: ImageSourcePropType;
  /** A looping effect in place of the icon, its foot on the icon's bottom edge. */
  fx?: FxName;
  label: string;
  accessibilityLabel: string;
  warn?: boolean;
  children?: ReactNode;
}) {
  return (
    <BronzeFrame size="small" frameKey={frameKey}>
      <View accessible accessibilityLabel={accessibilityLabel} style={styles.chip}>
        {fx ? (
          <View style={styles.chipIcon}>
            <PixelFx name={fx} mode="loop" style={{ left: CHIP_ICON / 2, top: CHIP_ICON + bakedFx[fx].pivot[1] - bakedFx[fx].frame[1] }} />
          </View>
        ) : (
          <Image source={icon} style={styles.chipIcon} />
        )}
        <View style={styles.chipBody}>
          <Text style={[styles.chipText, warn && styles.warnText]}>{label}</Text>
          {children}
        </View>
      </View>
    </BronzeFrame>
  );
}

/** One hero card in the party strip: class icon, HP with its numbers, name and row; tap for the sheet, drag sideways to reorder. */
function PartyCell({ member, runHero, cellWidth, onPick, onMove }: { member: PartyMember; runHero: RunHero; cellWidth: number; onPick: () => void; onMove: (dir: 1 | -1) => void }) {
  const responder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy),
        onPanResponderRelease: (_, g) => {
          if (g.dx > cellWidth / 2) onMove(1);
          else if (g.dx < -cellWidth / 2) onMove(-1);
        },
      }),
    [cellWidth, onMove],
  );
  const heroClass = heroClasses[member.classId];
  const hp = runHero.out ? 0 : Math.round(runHero.hp);
  return (
    <BronzeFrame size="small" frameKey={`map|${runHero.heroId}`}>
      <Pressable
        {...responder.panHandlers}
        accessibilityRole="button"
        accessibilityLabel={`Sheet: ${member.name}`}
        onPress={onPick}
        style={[styles.partyCell, { width: cellWidth }, runHero.out && styles.down]}
      >
        <GameIcon emoji={heroClass.emoji} icon={heroClass.icon} size={60} />
        <View style={styles.partyHp}>
          <HpBar hp={hp} maxHp={member.maxHp} height={7} />
          <Text style={styles.partyHpText}>{`${hp}/${member.maxHp}`}</Text>
        </View>
        <Text style={styles.partyName} numberOfLines={1}>
          {member.name}
        </Text>
        <Text style={styles.partyRow}>{runHero.out ? 'down' : runHero.row}</Text>
      </Pressable>
    </BronzeFrame>
  );
}

/** The map's legend: what the rooms, the torches and the exhaust threat mean. A modal over the whole screen; tap outside or "Got it" to close. */
function Legend({ onClose, exhaustName }: { onClose: () => void; exhaustName: string }) {
  const { width, height } = useWindowDimensions();
  const line = (icon: ImageSourcePropType | null, mark: string | null, text: string) => (
    <View style={styles.legendLine}>
      <View style={styles.legendMark}>
        {icon ? <Image source={icon} style={styles.legendIcon} /> : <Text style={styles.legendQ}>{mark}</Text>}
      </View>
      <Text style={styles.legendText}>{text}</Text>
    </View>
  );
  return (
    <Modal transparent visible animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay} testID="map-legend">
        <Pressable accessibilityLabel="Close the legend" style={StyleSheet.absoluteFill} onPress={onClose} />
        <BronzeFrame size="large" frameKey="map|legend" style={{ width: Math.min(width * LEGEND_SHARE, LEGEND_MAX) }}>
          <View style={[styles.legend, { maxHeight: height * 0.8 }]}>
            <Text style={styles.sheetTitle}>Reading the map</Text>
            <ScrollView style={styles.legendList} contentContainerStyle={styles.legendEntries}>
              {line(null, '?', 'An unexplored room: only its way in is known. Tap it to go in, or to see how to open its door.')}
              {/* Every mark a cleared room can show, straight from the content, so the legend can't drift from the map. */}
              {(Object.keys(roomMarks) as (keyof typeof roomMarks)[]).map((mark) =>
                line(roomMarks[mark].icon, null, `${roomMarks[mark].name}: ${roomMarkHints[mark]}`),
              )}
              {line(mapArt.padlock, null, 'A locked door: Cunning or a lockpick opens a side door.')}
              {line(mapArt.rubble, null, 'A way blocked by rubble: dig through it with torches (fewer with a Breaker in the squad).')}
              {line(mapArt.torch, null, `Each new room burns a torch. With none left, the ${exhaustName} threat rises by ${runRules.darknessPerRoom} for every new room.`)}
            </ScrollView>
            <Button title="Got it" onPress={onClose} />
          </View>
        </BronzeFrame>
      </View>
    </Modal>
  );
}

export default function RunMap() {
  const router = useRouter();
  const run = useRunRoute('map');
  const profile = useGameStore((s) => s.profile);
  const updateRun = useGameStore((s) => s.updateRun);
  const updateProfile = useGameStore((s) => s.updateProfile);
  const enterRoom = useGameStore((s) => s.enterRoom);
  const freeMarrow = useGameStore((s) => s.freeMarrow);
  const lureAlly = useGameStore((s) => s.lureAlly);
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [selected, setSelected] = useState<string | null>(null);
  const [legend, setLegend] = useState(() => !!profile && !profile.seenMapLegend);
  const [leaving, setLeaving] = useState(false);
  // The cries' marker asks its own leave-early confirm (act-one-part-3 §2).
  const [followCries, setFollowCries] = useState(false);
  // Marrow's cards play right after he's freed, in the room view (act-one-part-3 §4).
  const [marrowCards, setMarrowCards] = useState(false);
  // Tamsin's cards (seen once each, kept by story.seenCards): his cry after the first room explored,
  // then the captain spotting him the first time his room comes into view.
  const [tamsinCards, setTamsinCards] = useState<StoryCardDef[] | null>(null);
  // The map scrolls natively both ways (a vertical scroller around a horizontal one), so a drag
  // pans and a tap still opens a room. It recentres on the party's room when the party moves.
  const vScroll = useRef<ScrollViewInstance>(null);
  const hScroll = useRef<ScrollViewInstance>(null);
  const [scrolled, setScrolled] = useState({ x: 0, y: 0 });
  const viewportW = width - 32;
  const cell = Math.floor(viewportW / 3);
  const known = run ? rules.knowledge(run) : {};
  const bounds = run ? knownBounds(run.map.rooms, known) : { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  // The scrollable area: the rooms the party knows of, half a cell of stone around them.
  const margin = Math.round(cell / 2);
  const contentW = (bounds.maxX - bounds.minX + 1) * cell + 2 * margin;
  const contentH = (bounds.maxY - bounds.minY + 1) * cell + 2 * margin;
  // No taller than what is known: a short map leaves no dead space under it.
  const viewportH = Math.min(Math.floor(height * 0.55), contentH);
  const innerW = Math.max(contentW, viewportW);
  const innerH = Math.max(contentH, viewportH);
  // Map cells to pixels; a known area narrower or shorter than the panel sits in its middle.
  const originX = margin - bounds.minX * cell + (innerW - contentW) / 2;
  const originY = margin - bounds.minY * cell + (innerH - contentH) / 2;
  const recentre = useCallback(
    (animated: boolean) => {
      if (!run) return;
      const here = run.map.rooms[run.at];
      const to = scrollTarget({ x: originX + here.x * cell + cell / 2, y: originY + here.y * cell + cell / 2 }, { w: innerW, h: innerH }, { w: viewportW, h: viewportH });
      hScroll.current?.scrollTo({ x: to.x, animated });
      vScroll.current?.scrollTo({ y: to.y, animated });
    },
    [run, originX, originY, cell, innerW, innerH, viewportW, viewportH],
  );
  // Only when the party moves to another room: a re-render must not pull the player's scroll back.
  const centredOn = useRef<string | null>(null);
  const at = run?.at;
  useEffect(() => {
    if (!at || centredOn.current === at) return;
    centredOn.current = at;
    recentre(false);
  }, [at, recentre]);

  const fx = useFxQueue();
  const playFx = fx.play;
  const focused = useScreenFocused();
  // Dust rises on a room as the party walks into it.
  const enteredAt = useRef(at);
  useEffect(() => {
    if (!at || enteredAt.current === at) return;
    enteredAt.current = at;
    playFx(`r${at}`, mapFx.enter);
    // A felled tree chops: a small blunt hit in ash on the room, then the timber's pickup.
    if (run?.map.rooms[at]?.type === 'felledTree') playFx(`felled-${at}`, actOneFx.felledTree);
    // A rockfall shifts: the same small blunt hit in ash, then the stone's pickup (act-one-part-3 §8).
    if (run?.map.rooms[at]?.type === 'rockfall') playFx(`felled-${at}`, actOneFx.rockfall);
  }, [at, playFx, run]);
  // A key glints where a padlock was, when its door opens (a lockpick, the boss keys). Rubble doors get their own burst.
  const lockedKey = run ? run.map.doors.filter((door) => door.lock !== 'rubble' && !rules.passable(run, door)).map(doorId).join(' ') : '';
  const wasLocked = useRef<string[] | null>(null);
  useEffect(() => {
    const now = lockedKey ? lockedKey.split(' ') : [];
    if (wasLocked.current) for (const id of wasLocked.current) if (!now.includes(id)) playFx(`d${id}`, mapFx.doorOpens);
    wasLocked.current = now;
  }, [lockedKey, playFx]);
  // Rubble dug through: a dirt burst where the heap was.
  const rubbleKey = run ? run.map.doors.filter((door) => door.lock === 'rubble' && !rules.passable(run, door)).map(doorId).join(' ') : '';
  const wasRubble = useRef<string[] | null>(null);
  useEffect(() => {
    const now = rubbleKey ? rubbleKey.split(' ') : [];
    if (wasRubble.current) for (const id of wasRubble.current) if (!now.includes(id)) playFx(`d${id}`, dungeonFx.digThrough);
    wasRubble.current = now;
  }, [rubbleKey, playFx]);
  // A sprung cave-in shakes the room the party walked into.
  const caveInAt = run?.lastCaveIn;
  const seenCaveIn = useRef<string | null>(null);
  useEffect(() => {
    if (!caveInAt || seenCaveIn.current === caveInAt) return;
    seenCaveIn.current = caveInAt;
    playFx(`r${caveInAt}`, dungeonFx.caveIn);
  }, [caveInAt, playFx]);
  // The mine drips and the ravine sheds pebbles: one at a random visited room every 4–8 s, while the map is shown.
  const runRef = useRef(run);
  useEffect(() => {
    runRef.current = run;
  }, [run]);
  const tamsinRoom = run ? Object.values(run.map.rooms).find((room) => room.ally) : undefined;
  const seenCards = profile?.story.seenCards ?? [];
  // Tamsin is found by sight: his cards play at the run's start, not when his room comes into view (flow fixes §4).
  const tamsinFoundDue = !!run && !!tamsinRoom && run.visited.length <= 1 && !seenCards.includes('tamsin-found-1');
  // The endless woods' family tips (doc/design/endless-woods.md), once each: from the second woods run on (flow fixes §6),
  // then Wild's first level the first time the squad brings enough Wild tags for it.
  const endlessRun = !!run && !!locationById[run.map.locationId].endless;
  const woodsFamiliesDue = endlessRun && !run.firstWoods && !seenCards.includes('woods-families-1');
  const woodsWildDue = endlessRun && !!profile && !seenCards.includes('woods-wild-1') && rules.squadFamilyCount(run, profile.roster, 'wild') >= familyRules.levels[0];
  // The first time the way deeper shows (from the second woods run): one captain card, then the way-deeper card (flow fixes §6).
  const woodsDeeperDue = !!run && rules.atWayDeeper(run) && !run.firstWoods && !seenCards.includes('woods-deeper-1');
  // The first time old one-eye's tracks show on the map, one captain line under it, once (flow fixes §9).
  const oneEyeRoom = run ? Object.values(run.map.rooms).find((room) => room.elite && room.enemies.includes('oldOneEye')) : undefined;
  const oneEyeDue = !!oneEyeRoom && known[oneEyeRoom.id] !== 'dark' && !seenCards.includes('one-eye-1');
  // Every card due now plays as one sequence: a story card's modal opening as another closes can't be tapped or closed.
  if (focused && !tamsinCards && (tamsinFoundDue || woodsFamiliesDue || woodsWildDue || woodsDeeperDue || oneEyeDue)) {
    setTamsinCards(
      [
        ...(tamsinFoundDue ? storySequences.tamsinFound : []),
        ...(woodsFamiliesDue ? storySequences.woodsFamilies : []),
        ...(woodsWildDue ? storySequences.woodsWild : []),
        ...(woodsDeeperDue ? storySequences.woodsDeeper : []),
        ...(oneEyeDue ? storySequences.oneEye : []),
      ].map((id) => storyCards[id]),
    );
  }
  const ambienceId = run?.map.locationId;
  useEffect(() => {
    if (!focused || (ambienceId !== 'mine' && ambienceId !== 'ravine')) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    const wait = () => {
      timer = setTimeout(() => {
        if (!alive) return;
        const current = runRef.current;
        if (current && current.visited.length > 0) {
          const name = ambienceId === 'ravine' ? dungeonFx.ravinePebble : dungeonFx.mineDrip;
          playFx(`r${current.visited[Math.floor(Math.random() * current.visited.length)]}`, name);
        }
        wait();
      }, 4000 + Math.random() * 4000);
    };
    wait();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [focused, ambienceId, playFx]);
  // The cries (act-one-part-3 §2) sound on this run: the line under the map, and the marker on the map's edge, glinting once.
  const cries = run?.cries === true;
  const wasCries = useRef(false);
  useEffect(() => {
    if (cries && !wasCries.current) playFx('cries-marker', actOneFx.criesMarker);
    wasCries.current = cries;
  }, [cries, playFx]);
  // Marrow's hot-and-cold hint (act-one-part-3 §4): the line under the map by distance to his room, glinting as it turns "very close".
  const hint = run ? rules.marrowHint(run) : null;
  const wasHint = useRef<string | null>(null);
  useEffect(() => {
    if (hint && hint !== wasHint.current && hint === ravineText.marrowHints[1]) playFx('marrow-hint', actOneFx.marrowClose);
    wasHint.current = hint;
  }, [hint, playFx]);
  if (!run || !profile) return null;
  const members = rules.runParty(run, profile.roster);
  const location = locationById[run.map.locationId];
  // The run's starting torches (the location's own when it sets them) and the threat that rises when they run out.
  const startTorches = location.torches ?? runRules.torches;
  const exhaustThreat = threatById[location.exhaustThreat ?? 'darkness'];
  // The party strip: back row on the left, the frontline on the right.
  const party = run.heroes.map((h, i) => ({ h, m: members[i] })).sort((a, b) => (a.h.row === 'front' ? 1 : 0) - (b.h.row === 'front' ? 1 : 0));
  const cellWidth = Math.floor((width - 32 - 2 * 10) / 3);
  /** Drag a card one place sideways; the rightmost card becomes the frontline. */
  const reorder = (heroId: string, dir: 1 | -1) => updateRun((r) => ({ ...r, heroes: rules.reorderParty(r.heroes, heroId, dir) }));
  const leader = members.find((m, i) => run.heroes[i].row === 'front' && !run.heroes[i].out) ?? members[0];
  // Daylight maps never burn a torch; the chip and the warning stay hidden.
  const daylight = location.daylight === true;
  const lowTorches = !daylight && run.torches <= LOW_TORCHES;
  // Maps with no locked doors (the small story maps) hide the keys chip.
  const hasLocks = run.map.doors.some((d) => d.lock);
  const tile = Math.round(cell * TILE_SHARE);
  const pad = (cell - tile) / 2;
  const corridor = Math.max(6, Math.round(cell * 0.14));
  // The rooms the party can walk into now, as points: the edge hints show which way the off-screen ones lie.
  const reachable = Object.values(run.map.rooms)
    .filter((room) => known[room.id] === 'frontier' && rules.canEnter(run, room.id))
    .map((room) => ({ x: originX + room.x * cell + cell / 2, y: originY + room.y * cell + cell / 2 }));
  const hints = offscreen(reachable, scrolled, { w: viewportW, h: viewportH });
  /** The boss room burns with a cold flame once it's known, while the map is shown. */
  const bossFlame = (type: string) => (type === 'boss' && focused ? <PixelFx name={mapFx.boss} mode="loop" style={{ left: tile / 2, top: tile * 0.85 }} /> : null);
  const closeLegend = () => {
    setLegend(false);
    if (!profile.seenMapLegend) updateProfile((p) => ({ ...p, seenMapLegend: true }));
  };
  // The party's room, for the cries' marker beside it on the map's edge.
  const here = run.map.rooms[run.at];
  // Marrow's room, when the party stands in it and he's still pinned (act-one-part-3 §4).
  const marrow = here.marrow ? here : null;
  // The endless woods' campfire at the way deeper: its cost, its heal, and whether it can be lit now (free before the kitchen).
  const fire = rules.campfireState(run, profile.story.flags.kitchenOpen);
  // The selected room, when it's Tamsin's: the card offers a fight or a lure (flow fixes §4).
  const selectedAlly = selected && run.map.rooms[selected]?.ally ? run.map.rooms[selected] : null;

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={[styles.page, { paddingTop: insets.top + 8 }]}>
        <View style={styles.header}>
          <View style={styles.titleBlock}>
            <Text style={styles.title} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
              {location.name}
            </Text>
            <Text style={styles.subtitle}>{location.endless ? woodsText.stretch(run.stretch ?? 1, rules.deepest(run)) : `Tier ${location.tier} dungeon`}</Text>
          </View>
          <BronzeFrame size="small" frameKey="map|help">
            <Pressable accessibilityRole="button" accessibilityLabel="Map legend" onPress={() => setLegend(true)} style={styles.helpBtn}>
              <Text style={styles.helpText}>?</Text>
            </Pressable>
          </BronzeFrame>
          <BronzeFrame size="small" frameKey="map|inventory">
            <Button small title="Inventory" emoji="🎒" onPress={() => router.push('/inventory')} />
          </BronzeFrame>
        </View>

        <View style={styles.chips}>
          {daylight ? null : (
            <Chip frameKey="map|torches" icon={mapArt.torch} fx={focused ? (lowTorches ? mapFx.torchLow : mapFx.torch) : undefined} label={`${run.torches}/${startTorches}`} accessibilityLabel={`Torches: ${run.torches} of ${startTorches}`} warn={lowTorches}>
              <View style={styles.meter}>
                <View style={[styles.meterFill, { width: `${(Math.min(run.torches, startTorches) / startTorches) * 100}%` }, lowTorches && styles.meterLow]} />
              </View>
            </Chip>
          )}
          <Chip frameKey="map|gold" icon={mapArt.gold} label={String(run.loot.gold)} accessibilityLabel={`Gold: ${run.loot.gold}`} />
          {hasLocks ? (
            <Chip frameKey="map|keys" icon={mapArt.key} label={`${run.keys.length}/${runRules.keysForBoss}`} accessibilityLabel={`Boss keys: ${run.keys.length} of ${runRules.keysForBoss}`} />
          ) : null}
          <Chip frameKey="map|picks" icon={mapArt.lockpicks} label={`×${profile.lockpicks}`} accessibilityLabel={`Lockpicks: ${profile.lockpicks}`} />
        </View>

        <BronzeFrame size="large" frameKey="map|panel" style={styles.panelFrame}>
          <View style={[styles.viewport, { height: viewportH }]} testID="map-viewport">
            <TiledImage source={location.art.floor} />
            {/* The cemetery's fog banks along the panel's lower edge, behind the rooms. */}
            {focused && location.id === 'cemetery' ? <PixelFx name={dungeonFx.graveFog} mode="loop" style={styles.graveFog} /> : null}
            <ScrollView
              ref={vScroll}
              nestedScrollEnabled
              showsVerticalScrollIndicator={false}
              scrollEventThrottle={32}
              onScroll={(e) => setScrolled((p) => ({ ...p, y: e.nativeEvent.contentOffset.y }))}
            >
              <ScrollView
                ref={hScroll}
                horizontal
                nestedScrollEnabled
                showsHorizontalScrollIndicator={false}
                scrollEventThrottle={32}
                onScroll={(e) => setScrolled((p) => ({ ...p, x: e.nativeEvent.contentOffset.x }))}
              >
                <View style={{ width: innerW, height: innerH }}>
                  {run.map.doors.map((door) => {
                    if (known[door.a] === 'dark' || known[door.b] === 'dark') return null;
                    const [ax, ay] = door.a.split(',').map(Number);
                    const [bx, by] = door.b.split(',').map(Number);
                    const across = ay === by;
                    const down = ax === bx;
                    const locked = !rules.passable(run, door);
                    // A diagonal door (the trail's fork, the woods' branches) draws an elbow: across from a, then into b, bending on an empty cell.
                    if (!across && !down) {
                      const legs = elbowLegs([ax, ay], [bx, by], ([x, y]) => !!run.map.rooms[`${x},${y}`]);
                      const bend = legs[0].to;
                      return (
                        <View key={doorId(door)}>
                          {legs.map((leg, i) => {
                            const r = legRect(leg, cell, pad, corridor);
                            return <View key={i} style={[styles.corridor, r.across ? styles.corridorAcross : styles.corridorDown, { left: originX + r.left, top: originY + r.top, width: r.width, height: r.height }]} />;
                          })}
                          {locked ? (
                            <Image source={mapArt.padlock} style={[styles.padlock, { left: originX + bend[0] * cell + (cell - corridor * 1.8) / 2, top: originY + bend[1] * cell + (cell - corridor * 1.8) / 2, width: corridor * 1.8, height: corridor * 1.8 }]} />
                          ) : null}
                        </View>
                      );
                    }
                    const x = originX + (across ? (Math.min(ax, bx) + 1) * cell - pad - 2 : ax * cell + (cell - corridor) / 2);
                    const y = originY + (across ? ay * cell + (cell - corridor) / 2 : (Math.min(ay, by) + 1) * cell - pad - 2);
                    const w = across ? 2 * pad + 4 : corridor;
                    const h = across ? corridor : 2 * pad + 4;
                    return (
                      <View key={doorId(door)} style={[styles.corridor, { left: x, top: y, width: w, height: h }, across ? styles.corridorAcross : styles.corridorDown]}>
                        {locked ? (
                          <Image source={door.lock === 'rubble' ? mapArt.rubble : mapArt.padlock} style={[styles.padlock, { width: corridor * 1.8, height: corridor * 1.8 }]} />
                        ) : null}
                      </View>
                    );
                  })}
                  {Object.values(run.map.rooms).map((room) => {
                    const state = known[room.id];
                    // The dungeon is blind: unlit rooms and their doors are not drawn at all — except Tamsin's room,
                    // whose door preview (the wolves and his portrait) shows from anywhere on the map (flow fixes §4).
                    if (state === 'dark') {
                      if (!room.ally) return null;
                      const place = { left: originX + room.x * cell + pad, top: originY + room.y * cell + pad, width: tile, height: tile };
                      return (
                        <View key={room.id} accessibilityLabel="A figure up a broken tree" style={[styles.tileAt, styles.unknownTile, place]}>
                          <View style={styles.previewRow}>
                            {[...new Set(room.enemies)].slice(0, 3).map((id) => {
                              const def = mobById[id] ?? bossById[id];
                              const look = enemyLooks[def.tags[0]] ?? enemyLooks.default;
                              return <GameIcon key={id} emoji={look.emoji} icon={look.icon} size={Math.max(14, Math.round(tile * 0.22))} />;
                            })}
                            <View style={styles.allyBadge}>
                              <Image source={portraits.tamsin} style={styles.allyPortrait} resizeMode="contain" fadeDuration={0} />
                            </View>
                          </View>
                          <Text style={styles.allyCaption}>{tamsinText.treeCaption}</Text>
                        </View>
                      );
                    }
                    const here = run.at === room.id;
                    const mark = roomMarks[roomMark(room)];
                    const place = { left: originX + room.x * cell + pad, top: originY + room.y * cell + pad, width: tile, height: tile };
                    if (state === 'visited') {
                      return (
                        <View key={room.id} accessibilityLabel={here ? `${mark.name}, the party is here` : mark.name} style={[styles.tileAt, place]}>
                          <BronzeFrame size="small" frameKey={`map|${run.seed}|${room.id}`}>
                            <View style={[styles.tile, { width: tile, height: tile }, here && styles.here]}>
                              <Image source={mark.icon} style={[{ width: tile * 0.55, height: tile * 0.55 }, !here && styles.cleared]} />
                            </View>
                          </BronzeFrame>
                          {bossFlame(room.type)}
                          {fx.fxAt(`r${room.id}`, { style: { left: tile / 2, top: tile * 0.9 } })}
                          {room.type === 'felledTree' ? fx.fxAt(`felled-${room.id}`, { style: { left: tile / 2, top: tile * 0.9 } }) : null}
                        </View>
                      );
                    }
                    const open = rules.canEnter(run, room.id);
                    const door = rules.lockedDoor(run, room.id);
                    // A frontier room with enemies shows their preview (the trail's fork: a first choice).
                    const preview = [...new Set(room.enemies)].slice(0, 3);
                    return (
                      <Pressable
                        key={room.id}
                        accessibilityRole="button"
                        accessibilityLabel={`Unexplored room ${room.id}`}
                        accessibilityState={{ selected: selected === room.id }}
                        onPress={() => {
                          // First tap selects the room; a second tap on it walks in.
                          if (selected === room.id && rules.canEnter(run, room.id)) enterRoom(room.id);
                          else setSelected(room.id);
                        }}
                        style={({ pressed }) => [styles.tileAt, styles.unknownTile, place, open && styles.open, selected === room.id && styles.selectedTile, pressed && styles.pressed]}
                      >
                        <Text style={[styles.unknown, { fontSize: tile * 0.42 }, open && styles.unknownOpen]}>?</Text>
                        {preview.length > 0 || room.ally ? (
                          <View style={styles.previewRow}>
                            {preview.map((id) => {
                              const def = mobById[id] ?? bossById[id];
                              const look = enemyLooks[def.tags[0]] ?? enemyLooks.default;
                              return <GameIcon key={id} emoji={look.emoji} icon={look.icon} size={Math.max(14, Math.round(tile * 0.22))} />;
                            })}
                            {/* A story ally cornered in the room shows in the preview, so the player knows someone's there. */}
                            {room.ally ? (
                              <View style={styles.allyBadge}>
                                <Image source={portraits.tamsin} style={styles.allyPortrait} resizeMode="contain" fadeDuration={0} />
                              </View>
                            ) : null}
                          </View>
                        ) : null}
                        {room.ally ? <Text style={styles.allyCaption}>{tamsinText.treeCaption}</Text> : null}
                        {/* The endless woods' roaming elite leaves its tracks at the door: the player picks the fight. */}
                        {room.elite ? <Text style={styles.allyCaption}>{woodsText.eliteCaption}</Text> : null}
                        {/* The way deeper shows as such before the party gets there: the stretch's goal. */}
                        {room.type === 'deeper' ? <Text style={styles.allyCaption}>{woodsText.deeperCaption}</Text> : null}
                        {door ? (
                          <View style={styles.lockBadge}>
                            <Image source={door.lock === 'rubble' ? mapArt.rubble : mapArt.padlock} style={{ width: tile * 0.3, height: tile * 0.3 }} />
                            {door.lock === 'boss' ? <Text style={styles.lockText}>{`${run.keys.length}/${runRules.keysForBoss}`}</Text> : null}
                          </View>
                        ) : null}
                        {bossFlame(room.type)}
                      </Pressable>
                    );
                  })}
                  {/* Keys glinting on the doors that just opened, at the corridor's middle. */}
                  {run.map.doors.map((door) => {
                    const [ax, ay] = door.a.split(',').map(Number);
                    const [bx, by] = door.b.split(',').map(Number);
                    const glint = fx.fxAt(`d${doorId(door)}`, { style: { left: originX + ((ax + bx) / 2) * cell + cell / 2, top: originY + ((ay + by) / 2) * cell + cell / 2 + KEY_RISE } });
                    return glint ? (
                      <View key={doorId(door)} pointerEvents="none" style={StyleSheet.absoluteFill}>
                        {glint}
                      </View>
                    ) : null;
                  })}
                </View>
              </ScrollView>
            </ScrollView>
            <View pointerEvents="none" style={styles.vignette} />
            {hints.left ? <View pointerEvents="none" style={[styles.hint, styles.hintLeft]} /> : null}
            {hints.right ? <View pointerEvents="none" style={[styles.hint, styles.hintRight]} /> : null}
            {hints.up ? <View pointerEvents="none" style={[styles.hint, styles.hintUp]} /> : null}
            {hints.down ? <View pointerEvents="none" style={[styles.hint, styles.hintDown]} /> : null}
            <View style={styles.recentre}>
              <BronzeFrame size="small" frameKey="map|recentre">
                <Pressable accessibilityRole="button" accessibilityLabel="Back to the party" onPress={() => recentre(true)} style={styles.recentreBtn}>
                  {leader ? <GameIcon emoji={heroClasses[leader.classId].emoji} icon={heroClasses[leader.classId].icon} size={22} /> : null}
                </Pressable>
              </BronzeFrame>
            </View>
            {/* The cries' exit marker on the map's edge, beside the party's room (act-one-part-3 §2). */}
            {cries ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={ravineText.criesMarker}
                onPress={() => setFollowCries(true)}
                style={[styles.criesMarker, { left: Math.max(16, Math.min(viewportW - 128, originX + here.x * cell + cell / 2 - scrolled.x - 56)) }]}
              >
                <View style={styles.criesInner}>
                  <Image source={mapArt.criesRope} style={styles.criesIcon} />
                  <Text style={styles.criesArrow}>↓</Text>
                  <Text style={styles.criesLabel}>{ravineText.criesMarker}</Text>
                </View>
                <View pointerEvents="none" style={styles.criesFx}>
                  {fx.fxAt('cries-marker', { style: styles.fxFoot })}
                </View>
              </Pressable>
            ) : null}
          </View>
        </BronzeFrame>

        {/* One line under the map: the cries on a woods run, or Marrow's hot-and-cold hint in the ravine. */}
        {cries || hint ? <Text style={styles.mapLine}>{cries ? ravineText.cries : hint}</Text> : null}

        {/* Marrow pinned under his cart, when the party stands in his room. */}
        {marrow ? (
          <BronzeFrame size="small" frameKey="map|marrow">
            <View style={styles.card}>
              <View style={styles.marrowHead}>
                <Image source={portraits.marrow} style={styles.marrowPortrait} resizeMode="contain" fadeDuration={0} />
                <View style={styles.marrowLines}>
                  <Text style={styles.sheetTitle}>{ravineText.marrowRoom.title}</Text>
                  <Text style={styles.muted}>{ravineText.marrowRoom.line}</Text>
                </View>
              </View>
              <View style={styles.row}>
                <Button
                  small
                  accessibilityLabel={run.torches > 0 ? ravineText.marrowFree(storyRules.marrowTorchCost) : ravineText.marrowNeedsTorch}
                  title={run.torches > 0 ? ravineText.marrowFree(storyRules.marrowTorchCost) : ravineText.marrowNeedsTorch}
                  disabled={run.torches <= 0}
                  onPress={() => {
                    freeMarrow();
                    playFx('marrow-freed', actOneFx.marrowFreed);
                    setMarrowCards(true);
                  }}
                />
              </View>
              {run.torches <= 0 ? <Text style={styles.warnText}>{ravineText.marrowTooDark}</Text> : null}
              <View pointerEvents="none" style={styles.marrowFx}>
                {fx.fxAt('marrow-freed', { style: styles.fxFoot })}
                {fx.fxAt('marrow-hint', { style: styles.fxFoot })}
              </View>
            </View>
          </BronzeFrame>
        ) : null}

        {/* Tamsin's room, selected: fight the wolves or lure them off with meat (flow fixes §4). */}
        {selectedAlly && known[selectedAlly.id] === 'frontier' ? (
          <BronzeFrame size="small" frameKey="map|tamsin">
            <View style={styles.card}>
              <View style={styles.marrowHead}>
                <Image source={portraits.tamsin} style={styles.marrowPortrait} resizeMode="contain" fadeDuration={0} />
                <View style={styles.marrowLines}>
                  <Text style={styles.sheetTitle}>{tamsinText.room.title}</Text>
                  <Text style={styles.muted}>{tamsinText.room.line}</Text>
                </View>
              </View>
              <View style={styles.row}>
                <Button small title={tamsinText.fight} onPress={() => enterRoom(selectedAlly.id)} />
                <Button
                  small
                  accessibilityLabel={(run.loot.materials.meat ?? 0) >= storyRules.tamsinLureMeat ? tamsinText.lure(storyRules.tamsinLureMeat) : tamsinText.lureShort(storyRules.tamsinLureMeat)}
                  title={(run.loot.materials.meat ?? 0) >= storyRules.tamsinLureMeat ? tamsinText.lure(storyRules.tamsinLureMeat) : tamsinText.lureShort(storyRules.tamsinLureMeat)}
                  disabled={(run.loot.materials.meat ?? 0) < storyRules.tamsinLureMeat}
                  onPress={() => {
                    lureAlly(selectedAlly.id);
                    setSelected(null);
                  }}
                />
              </View>
            </View>
          </BronzeFrame>
        ) : null}

        {/* The first woods run's far room is a way out, not a way deeper (flow fixes §6). */}
        {rules.atWayDeeper(run) && run.firstWoods ? (
          <BronzeFrame size="small" frameKey="map|wayout">
            <View style={styles.card}>
              <Text style={styles.sheetTitle}>{woodsText.firstWayOut.title}</Text>
              <Text style={styles.muted}>{woodsText.firstWayOut.line}</Text>
              <View style={styles.row}>
                <Button small title={woodsText.headHome} color={ui.blood} onPress={() => updateRun(rules.headHome)} />
              </View>
            </View>
          </BronzeFrame>
        ) : null}

        {/* The endless woods' way deeper: the campfire, then the next stretch. */}
        {rules.atWayDeeper(run) && !run.firstWoods ? (
          <BronzeFrame size="small" frameKey="map|deeper">
            <View style={styles.card}>
              <Text style={styles.sheetTitle}>{woodsText.deeper.title}</Text>
              <Text style={styles.muted}>{woodsText.deeper.line}</Text>
              <View style={styles.row}>
                <Button
                  small
                  title={run.campfire ? woodsText.campfireLit : woodsText.campfire(fire.cost, fire.heal)}
                  disabled={!fire.can}
                  onPress={() => updateRun((r, p) => rules.lightCampfire(r, p.roster, p.story.flags.kitchenOpen))}
                />
                <Button small title={woodsText.goDeeper} color={ui.blood} onPress={() => updateRun(rules.goDeeper)} />
              </View>
              {!run.campfire && !fire.can && fire.cost > 0 ? <Text style={styles.muted}>{woodsText.campfireShort(fire.cost)}</Text> : null}
            </View>
          </BronzeFrame>
        ) : null}

        {selected && known[selected] === 'frontier' && !rules.canEnter(run, selected) ? <RoomSheet run={run} profile={profile} id={selected} onClose={() => setSelected(null)} /> : null}

        {/* The party and the way out sit in the middle of the space under the map. */}
        <View style={styles.below}>
          <View style={styles.party}>
            {party.map(({ h, m }) => (
              <PartyCell
                key={h.heroId}
                member={m}
                runHero={h}
                cellWidth={cellWidth}
                onPick={() => router.push({ pathname: '/hero', params: { id: h.heroId } })}
                onMove={(dir) => reorder(h.heroId, dir)}
              />
            ))}
          </View>

          {leaving ? (
            <BronzeFrame size="small" frameKey="map|leave-confirm">
              <View style={styles.card}>
                <Text style={styles.confirmText}>Leave the dungeon now and bank what you carry?</Text>
                <View style={styles.row}>
                  <Button title="Leave" emoji="🚪" color={ui.blood} onPress={() => updateRun((r) => rules.leave(r))} />
                  <Button title="Stay" onPress={() => setLeaving(false)} />
                </View>
              </View>
            </BronzeFrame>
          ) : followCries ? (
            <BronzeFrame size="small" frameKey="map|cries-confirm">
              <View style={styles.card}>
                <Text style={styles.confirmText}>{ravineText.criesConfirm}</Text>
                <View style={styles.row}>
                  <Button title="Follow the cries" emoji="🚪" color={ui.blood} onPress={() => updateRun((r) => rules.leave(r))} />
                  <Button title="Stay" onPress={() => setFollowCries(false)} />
                </View>
              </View>
            </BronzeFrame>
          ) : (
            <BronzeFrame size="small" frameKey="map|leave">
              <Button title="Leave with the loot" emoji="🚪" color={ui.blood} onPress={() => setLeaving(true)} />
            </BronzeFrame>
          )}

          {lowTorches ? (
            <View style={styles.warning}>
              <Image source={exhaustThreat.icon} style={styles.warningIcon} />
              <Text style={styles.warningText}>
                {run.torches === 0
                  ? `No torch left: the ${exhaustThreat.name} threat rises by ${runRules.darknessPerRoom} for each new room${run.darkness > 0 ? ` (now +${run.darkness})` : ''}.`
                  : `${run.torches} torch${run.torches === 1 ? '' : 'es'} left. After that, the ${exhaustThreat.name} rises with each new room.`}
              </Text>
            </View>
          ) : null}
        </View>
      </ScrollView>
      {legend ? <Legend onClose={closeLegend} exhaustName={exhaustThreat.name} /> : null}
      {/* The map's story cards: the first sight of Tamsin up his tree at the run's start, the family tips, the way deeper, one-eye's tracks — over the map. */}
      {tamsinCards ? (
        <StoryCard
          cards={tamsinCards}
          onShow={(card) => updateProfile((p) => ({ ...p, story: markCardSeen(p.story, card) }))}
          onDone={() => setTamsinCards(null)}
        />
      ) : null}
      {/* Marrow's cards, right after he's freed (act-one-part-3 §4), over the map. */}
      {marrowCards ? (
        <StoryCard
          cards={storySequences.marrow.map((id) => storyCards[id])}
          onShow={(card) => updateProfile((p) => ({ ...p, story: markCardSeen(p.story, card) }))}
          onDone={() => setMarrowCards(false)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: ui.background },
  page: { flexGrow: 1, paddingHorizontal: 16, paddingBottom: 32, gap: 12 },
  below: { flex: 1, justifyContent: 'center', gap: 12 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  titleBlock: { flex: 1 },
  title: { fontSize: 28, color: ui.text },
  subtitle: { fontSize: 13, color: ui.textMuted },
  helpBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', backgroundColor: ui.surfaceRaised, borderWidth: 2, borderColor: ui.outline },
  helpText: { fontSize: 20, color: bronze.highlight },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 8, paddingVertical: 4, backgroundColor: ui.surfaceRaised, borderWidth: 2, borderColor: ui.outline },
  chipIcon: { width: CHIP_ICON, height: CHIP_ICON },
  chipBody: { gap: 2 },
  chipText: { fontSize: 15, color: ui.text },
  warnText: { color: ui.danger },
  meter: { width: 38, height: 4, backgroundColor: ui.outline },
  meterFill: { height: 4, backgroundColor: bronze.highlight },
  meterLow: { backgroundColor: ui.danger },
  panelFrame: { marginTop: 4 },
  viewport: { overflow: 'hidden', alignSelf: 'stretch', borderWidth: 2, borderColor: ui.outline, backgroundColor: ui.background },
  graveFog: { left: 0, bottom: 0 },
  /** A faint bronze glow on an edge with a room to walk into beyond it. */
  hint: { position: 'absolute' },
  hintLeft: { left: 0, top: 0, bottom: 0, width: 18, backgroundImage: 'linear-gradient(to right, rgba(181,143,90,0.45), rgba(181,143,90,0))' },
  hintRight: { right: 0, top: 0, bottom: 0, width: 18, backgroundImage: 'linear-gradient(to left, rgba(181,143,90,0.45), rgba(181,143,90,0))' },
  hintUp: { top: 0, left: 0, right: 0, height: 18, backgroundImage: 'linear-gradient(to bottom, rgba(181,143,90,0.45), rgba(181,143,90,0))' },
  hintDown: { bottom: 0, left: 0, right: 0, height: 18, backgroundImage: 'linear-gradient(to top, rgba(181,143,90,0.45), rgba(181,143,90,0))' },
  recentre: { position: 'absolute', right: 8, bottom: 8 },
  recentreBtn: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center', backgroundColor: ui.surfaceRaised, borderWidth: 2, borderColor: ui.outline },
  vignette: { ...StyleSheet.absoluteFill, backgroundImage: 'radial-gradient(ellipse closest-side at 50% 50%, rgba(7,5,5,0) 55%, rgba(7,5,5,0.7) 100%)' },
  tileAt: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  tile: { alignItems: 'center', justifyContent: 'center', backgroundColor: ui.surfaceRaised, borderWidth: 2, borderColor: ui.outline },
  cleared: { opacity: 0.75 },
  here: { backgroundColor: ui.surfaceSelected, boxShadow: '0 0 16px rgba(181,143,90,0.45)' },
  unknownTile: { backgroundColor: 'rgba(7,5,5,0.55)', borderWidth: 2, borderStyle: 'dashed', borderColor: bronze.shadow },
  open: { borderColor: bronze.highlight },
  selectedTile: { borderStyle: 'solid', borderWidth: 3, borderColor: ui.blood, backgroundColor: ui.surfaceSelected },
  pressed: { backgroundColor: ui.surfaceSelected },
  unknown: { color: ui.textMuted },
  unknownOpen: { color: bronze.highlight },
  previewRow: { position: 'absolute', bottom: 3, left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', gap: 2 },
  allyBadge: { width: Math.max(14, Math.round(20)), height: Math.max(14, Math.round(20)), borderRadius: 3, borderWidth: 1, borderColor: bronze.highlight, backgroundColor: ui.surface, overflow: 'hidden' },
  allyPortrait: { width: '100%', height: '100%' },
  allyCaption: { position: 'absolute', bottom: 22, left: 0, right: 0, textAlign: 'center', fontSize: 9, color: bronze.highlight },
  lockBadge: { position: 'absolute', bottom: 2, right: 2, alignItems: 'center' },
  lockText: { fontSize: 10, color: ui.text, backgroundColor: ui.outline, paddingHorizontal: 2 },
  corridor: { position: 'absolute', alignItems: 'center', justifyContent: 'center', backgroundColor: ui.surfaceRaised },
  corridorAcross: { borderTopWidth: 1, borderBottomWidth: 1, borderColor: bronze.shadow },
  corridorDown: { borderLeftWidth: 1, borderRightWidth: 1, borderColor: bronze.shadow },
  padlock: { position: 'absolute' },
  /** A framed card's face: the bronze frame hugs it, so it carries no margin of its own. */
  card: { gap: 8, padding: 12, backgroundColor: ui.surface, borderWidth: 2, borderColor: ui.outline },
  sheetTitle: { fontSize: 22 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  party: { flexDirection: 'row', gap: 10, justifyContent: 'center' },
  partyCell: { alignItems: 'center', gap: 4, paddingVertical: 8, paddingHorizontal: 4, backgroundColor: ui.surfaceRaised, borderWidth: 2, borderColor: ui.outline },
  partyHp: { alignSelf: 'stretch', gap: 1, paddingHorizontal: 4 },
  partyHpText: { fontSize: 11, color: ui.textMuted, textAlign: 'center' },
  partyName: { color: ui.text, fontSize: 13, textAlign: 'center' },
  partyRow: { color: ui.textMuted, fontSize: 11 },
  down: { opacity: 0.4, filter: [{ grayscale: 1 }] },
  confirmText: { fontSize: 16 },
  warning: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 8, borderWidth: 2, borderColor: ui.danger, backgroundColor: ui.surface },
  warningIcon: { width: 22, height: 22 },
  warningText: { flex: 1, fontSize: 14, color: ui.danger },
  /** The cries' exit marker on the map's edge. */
  criesMarker: { position: 'absolute', bottom: 8, padding: 4, backgroundColor: ui.surfaceSelected, borderWidth: 2, borderColor: bronze.highlight },
  criesInner: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  criesIcon: { width: 18, height: 18 },
  criesArrow: { fontSize: 14, color: bronze.highlight },
  criesLabel: { fontSize: 12, color: ui.text },
  criesFx: { position: 'absolute', left: 0, top: 0 },
  /** The one line under the map (the cries, or Marrow's hint). */
  mapLine: { fontSize: 15, color: bronze.highlight, textAlign: 'center' },
  /** Marrow's room card. */
  marrowHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  marrowPortrait: { width: 44, height: 44 },
  marrowLines: { flex: 1, gap: 2 },
  marrowFx: { position: 'absolute', left: '50%', top: 0 },
  fxFoot: { left: 0, top: 0 },
  overlay: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  legend: { gap: 12, padding: 14, backgroundColor: ui.surface, borderWidth: 2, borderColor: ui.outline },
  legendList: { flexGrow: 0 },
  legendEntries: { gap: 12 },
  legendLine: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  legendMark: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center', backgroundColor: ui.surfaceRaised, borderWidth: 1, borderColor: bronze.shadow },
  legendIcon: { width: 24, height: 24 },
  legendQ: { fontSize: 20, color: bronze.highlight },
  legendText: { flex: 1, fontSize: 16 },
  muted: { color: ui.textMuted },
});
