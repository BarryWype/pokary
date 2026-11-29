import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Image, PanResponder, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { GameIcon } from '@/components/GameIcon';
import { HpBar } from '@/components/HpBar';
import { IconLabel } from '@/components/IconLabel';
import { Panel } from '@/components/Panel';
import { Text } from '@/components/Text';
import { heroClasses } from '@/content/heroes';
import { locationById, runRules } from '@/content/locations';
import { exploredRoomIcon, roomLooks } from '@/content/ui';
import { doorId } from '@/game/dungeon/generate';
import * as rules from '@/game/dungeon/run';
import type { RunHero, RunState } from '@/game/dungeon/types';
import type { PartyMember } from '@/game/expeditions/simulate';
import type { Profile } from '@/game/profile';
import { useRunRoute } from '@/hooks/useRunRoute';
import { useGameStore } from '@/store/gameStore';
import { ui } from '@/theme';

/** What a frontier room shows: only whether the way in is open or locked, and how to open it. */
function RoomSheet({ run, profile, id, onClose }: { run: RunState; profile: Profile; id: string; onClose: () => void }) {
  const enterRoom = useGameStore((s) => s.enterRoom);
  const openDoor = useGameStore((s) => s.openDoor);
  const door = rules.lockedDoor(run, id);
  const ways = door ? rules.openings(run, profile.roster, door, profile.lockpicks) : null;
  return (
    <Panel>
      <Text style={styles.sheetTitle}>An unexplored room</Text>
      <View style={styles.row}>
        {rules.canEnter(run, id) ? (
          <Button
            title="Enter"
            onPress={() => {
              onClose();
              enterRoom(id);
            }}
          />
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
    </Panel>
  );
}

/** One hero card in the party strip: class icon with the health bar below; tap for the sheet, drag sideways to reorder. */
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
  return (
    <Pressable
      {...responder.panHandlers}
      accessibilityRole="button"
      accessibilityLabel={`Sheet: ${member.name}`}
      onPress={onPick}
      style={[styles.partyCell, { width: cellWidth }]}
    >
      <GameIcon emoji={heroClass.emoji} icon={heroClass.icon} size={54} />
      <HpBar hp={runHero.out ? 0 : runHero.hp} maxHp={member.maxHp} />
      <Text style={styles.partyName} numberOfLines={1}>
        {`${member.name} · ${runHero.row}`}
      </Text>
    </Pressable>
  );
}

export default function RunMap() {
  const router = useRouter();
  const run = useRunRoute('map');
  const profile = useGameStore((s) => s.profile);
  const updateRun = useGameStore((s) => s.updateRun);
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [selected, setSelected] = useState<string | null>(null);
  // The map viewport is pannable; it re-centres on the room the party stands in.
  // `startX/startY` hold where the current drag began (gesture deltas are cumulative).
  const [pan, setPan] = useState({ x: 0, y: 0, startX: 0, startY: 0 });
  const cell = Math.floor((width - 32) / 3);
  const viewportH = Math.floor(height * 0.5);
  const clampPan = (x: number, y: number) => {
    if (!run) return { x: 0, y: 0 };
    return {
      x: Math.min(Math.max(0, cell * run.map.width - width), Math.max(0, x)),
      y: Math.min(Math.max(0, cell * run.map.height - viewportH), Math.max(0, y)),
    };
  };
  // Re-centre the viewport when the party moves to another room or the zoom changes (render-time adjustment).
  const focusKey = run ? `${run.at}@${cell},${viewportH},${width}` : null;
  const [focusedKey, setFocusedKey] = useState<string | null>(null);
  if (run && focusKey && focusedKey !== focusKey) {
    const here = run.map.rooms[run.at];
    const c = clampPan(here.x * cell + cell / 2 - width / 2, here.y * cell + cell / 2 - viewportH / 2);
    setFocusedKey(focusKey);
    setPan({ ...c, startX: c.x, startY: c.y });
  }
  const panResponder = PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 10 || Math.abs(g.dy) > 10,
    onPanResponderGrant: () => setPan((p) => ({ ...p, startX: p.x, startY: p.y })),
    onPanResponderMove: (_, g) =>
      setPan((p) => {
        const c = clampPan(p.startX - g.dx, p.startY - g.dy);
        return { x: c.x, y: c.y, startX: p.startX, startY: p.startY };
      }),
  });
  if (!run || !profile) return null;
  const known = rules.knowledge(run);
  const members = rules.runParty(run, profile.roster);
  // The party strip: back row on the left, the frontline on the right; each card takes ~30% of the screen width.
  const party = run.heroes.map((h, i) => ({ h, m: members[i] })).sort((a, b) => (a.h.row === 'front' ? 1 : 0) - (b.h.row === 'front' ? 1 : 0));
  const cellWidth = Math.floor(width * 0.3);
  /** Drag a card one place sideways; the rightmost card becomes the frontline. */
  const reorder = (heroId: string, dir: 1 | -1) => updateRun((r) => ({ ...r, heroes: rules.reorderParty(r.heroes, heroId, dir) }));
  return (
    <ScrollView style={styles.screen} contentContainerStyle={[styles.page, { paddingTop: insets.top + 8 }]}>
      <View style={styles.bar}>
        <Text style={styles.barTitle}>{locationById[run.map.locationId].name}</Text>
        <IconLabel emoji="🕯️" label={String(run.torches)} labelStyle={styles.barText} />
        {run.darkness > 0 ? <IconLabel emoji="🌑" label={`+${run.darkness}`} labelStyle={styles.barText} /> : null}
        <IconLabel emoji="🗝️" label={run.keys.join(' ') || '0'} labelStyle={styles.barText} />
        <IconLabel emoji="🪙" label={String(run.loot.gold)} labelStyle={styles.barText} />
        <IconLabel emoji="🗝️" label={`×${profile.lockpicks}`} labelStyle={styles.barText} />
        <Button small title="Inventory" emoji="🎒" onPress={() => router.push('/inventory')} />
      </View>
      <View style={[styles.viewport, { height: viewportH }]} testID="map-viewport" {...panResponder.panHandlers}>
        <View style={{ width: cell * run.map.width, height: cell * run.map.height, transform: [{ translateX: -pan.x }, { translateY: -pan.y }] }}>
        {run.map.doors.map((door) => {
          if (known[door.a] === 'dark' || known[door.b] === 'dark') return null;
          const [ax, ay] = door.a.split(',').map(Number);
          const [bx, by] = door.b.split(',').map(Number);
          const across = ay === by;
          return (
            <View
              key={doorId(door)}
              style={[
                styles.door,
                across
                  ? { left: (Math.min(ax, bx) + 1) * cell - 6, top: ay * cell + cell / 2 - 4, width: 12, height: 8 }
                  : { left: ax * cell + cell / 2 - 4, top: (Math.min(ay, by) + 1) * cell - 6, width: 8, height: 12 },
                !rules.passable(run, door) && styles.locked,
              ]}
            />
          );
        })}
        {Object.values(run.map.rooms).map((room) => {
          const state = known[room.id];
          // The dungeon is blind: unlit rooms and their doors are not drawn at all.
          if (state === 'dark') return null;
          const here = run.at === room.id;
          const look = roomLooks[room.type];
          return (
            <Pressable
              key={room.id}
              accessibilityRole="button"
              accessibilityLabel={state === 'frontier' ? 'Unexplored room' : look.name}
              disabled={state === 'visited'}
              onPress={() => setSelected(room.id)}
              style={[
                styles.cell,
                { left: room.x * cell + 4, top: room.y * cell + 4, width: cell - 8, height: cell - 8 },
                state === 'visited' && styles.visited,
                state === 'frontier' && rules.canEnter(run, room.id) && styles.open,
                selected === room.id && styles.selected,
                here && styles.here,
              ]}
            >
              {state === 'frontier' ? (
                <Text style={[styles.unknown, { fontSize: cell * 0.45 }, rules.canEnter(run, room.id) && styles.unknownOpen]}>?</Text>
              ) : (
                <Image source={exploredRoomIcon} style={{ width: cell * 0.5, height: cell * 0.5 }} />
              )}
            </Pressable>
          );
        })}
        </View>
      </View>
      {selected && known[selected] === 'frontier' ? (
        <RoomSheet run={run} profile={profile} id={selected} onClose={() => setSelected(null)} />
      ) : (
        <Text style={styles.hint}>Only the rooms you have walked through are lit. Tap an unexplored room to see the way in. Cleared rooms are free to walk back through.</Text>
      )}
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
      <Button title="Leave with the loot" emoji="🚪" color={ui.blood} onPress={() => updateRun((r) => rules.leave(r))} />
      <Text style={styles.hint}>
        {`With no torch left, the Darkness threat rises by ${runRules.darknessPerRoom} for each new room.`}
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: ui.background },
  page: { paddingHorizontal: 16, paddingBottom: 32, gap: 10 },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
  barTitle: { color: ui.text, fontSize: 20, flex: 1 },
  barText: { color: ui.text },
  viewport: { overflow: 'hidden', alignSelf: 'stretch', borderWidth: 2, borderColor: ui.rim, backgroundColor: ui.surface },
  cell: { position: 'absolute', alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: ui.rim, backgroundColor: ui.surface },
  visited: { backgroundColor: ui.surfaceRaised, opacity: 0.7 },
  open: { borderColor: ui.gild, borderWidth: 3 },
  selected: { borderColor: ui.bloodLight, borderWidth: 4 },
  here: { borderColor: ui.blood, borderWidth: 4 },
  unknown: { color: ui.textMuted },
  unknownOpen: { color: ui.gild },
  door: { position: 'absolute', backgroundColor: ui.rim },
  locked: { backgroundColor: ui.danger },
  sheetTitle: { fontSize: 22 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  party: { flexDirection: 'row', gap: 6, justifyContent: 'center' },
  /** Each hero is its own card-button: raised surface, bevelled rim, dark outline. */
  partyCell: {
    alignItems: 'center',
    gap: 4,
    paddingVertical: 6,
    paddingHorizontal: 4,
    backgroundColor: ui.surfaceRaised,
    borderWidth: 2,
    borderColor: ui.outline,
    borderTopColor: ui.rim,
    borderLeftColor: ui.rim,
  },
  partyName: { color: ui.text, fontSize: 12, textAlign: 'center' },
  hint: { color: ui.textMuted, fontSize: 14 },
  muted: { color: ui.textMuted },
});
