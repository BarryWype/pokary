import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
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
import type { RunState } from '@/game/dungeon/types';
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

export default function RunMap() {
  const router = useRouter();
  const run = useRunRoute('map');
  const profile = useGameStore((s) => s.profile);
  const updateRun = useGameStore((s) => s.updateRun);
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [selected, setSelected] = useState<string | null>(null);
  if (!run || !profile) return null;
  const known = rules.knowledge(run);
  const cell = Math.floor((width - 32) / run.map.width);
  const members = rules.runParty(run, profile.roster);
  const swapRow = (heroId: string) =>
    updateRun((r) => ({ ...r, heroes: r.heroes.map((h) => (h.heroId === heroId ? { ...h, row: h.row === 'front' ? 'back' : 'front' } : h)) }));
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
      <View style={{ width: cell * run.map.width, height: cell * run.map.height, alignSelf: 'center' }}>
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
      {selected && known[selected] === 'frontier' ? (
        <RoomSheet run={run} profile={profile} id={selected} onClose={() => setSelected(null)} />
      ) : (
        <Text style={styles.hint}>Only the rooms you have walked through are lit. Tap an unexplored room to see the way in. Cleared rooms are free to walk back through.</Text>
      )}
      <Panel color={ui.surface}>
        {run.heroes.map((h, i) => (
          <View key={h.heroId} style={styles.hero}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Sheet: ${members[i].name}`}
              onPress={() => router.push({ pathname: '/hero', params: { id: h.heroId } })}
              style={styles.heroSheet}
            >
              <GameIcon emoji={heroClasses[members[i].classId].emoji} icon={heroClasses[members[i].classId].icon} size={26} />
              <View style={styles.heroLines}>
                <Text style={styles.heroName}>{`${members[i].name} · ${h.row} row`}</Text>
                <HpBar hp={h.out ? 0 : h.hp} maxHp={members[i].maxHp} />
              </View>
            </Pressable>
            <Button small title={h.row === 'front' ? 'To back' : 'To front'} onPress={() => swapRow(h.heroId)} />
          </View>
        ))}
      </Panel>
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
  hero: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  heroSheet: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  heroLines: { flex: 1, gap: 2 },
  heroName: { color: ui.text, fontSize: 16 },
  hint: { color: ui.textMuted, fontSize: 14 },
  muted: { color: ui.textMuted },
});
