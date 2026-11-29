import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { GameIcon } from '@/components/GameIcon';
import { HpBar } from '@/components/HpBar';
import { IconLabel } from '@/components/IconLabel';
import { Panel } from '@/components/Panel';
import { Text } from '@/components/Text';
import { ThreatSockets } from '@/components/ThreatSockets';
import { heroClasses } from '@/content/heroes';
import { locationById, runRules } from '@/content/locations';
import { dangerLooks, roomLooks } from '@/content/ui';
import { doorId } from '@/game/dungeon/generate';
import * as rules from '@/game/dungeon/run';
import type { RunState } from '@/game/dungeon/types';
import type { Profile } from '@/game/profile';
import { useRunRoute } from '@/hooks/useRunRoute';
import { useGameStore } from '@/store/gameStore';
import { colors, ui } from '@/theme';

/** What a lit room shows: its type, enemies, threats, danger, and the way in. */
function RoomSheet({ run, profile, id, watch, onClose }: { run: RunState; profile: Profile; id: string; watch: number; onClose: () => void }) {
  const enterRoom = useGameStore((s) => s.enterRoom);
  const openDoor = useGameStore((s) => s.openDoor);
  const room = run.map.rooms[id];
  const look = roomLooks[room.type];
  const view = rules.preview(run, id, watch);
  const known = rules.knowledge(run, watch)[id];
  const danger = useMemo(() => (known === 'discovered' ? rules.danger(run, profile.roster, id) : null), [run, profile.roster, id, known]);
  const door = rules.lockedDoor(run, id);
  const ways = door ? rules.openings(run, profile.roster, door) : null;
  return (
    <Panel>
      <View style={styles.row}>
        <IconLabel emoji={look.emoji} label={look.name} size={26} labelStyle={styles.sheetTitle} />
        {danger ? <Text style={[styles.danger, { color: dangerLooks[danger].color }]}>{dangerLooks[danger].name}</Text> : null}
      </View>
      {view.enemies.length > 0 ? (
        <Text>{`${view.exact ? 'Enemies' : 'Likely'}: ${view.enemies.map((e) => (e.count ? `${e.count} ${e.name}` : e.name)).join(', ')}`}</Text>
      ) : null}
      {view.threats.length > 0 ? <ThreatSockets sockets={rules.threatSockets(run, profile.roster, view.threats)} size={20} /> : null}
      {known === 'revealed' ? <Text style={styles.muted}>Seen from afar: you can’t reach it yet.</Text> : null}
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
              <Button small title={`Lockpick (${run.lockpicks})`} disabled={!ways.lockpick} onPress={() => openDoor(door, 'lockpick')} />
            </>
          )
        ) : null}
        <Button small title="Close" onPress={onClose} />
      </View>
    </Panel>
  );
}

export default function RunMap() {
  const run = useRunRoute('map');
  const profile = useGameStore((s) => s.profile);
  const updateRun = useGameStore((s) => s.updateRun);
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [selected, setSelected] = useState<string | null>(null);
  if (!run || !profile) return null;
  const watch = rules.watchLevel(run, profile.roster);
  const known = rules.knowledge(run, watch);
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
          const here = run.at === room.id;
          const look = roomLooks[room.type];
          return (
            <Pressable
              key={room.id}
              accessibilityRole="button"
              accessibilityLabel={state === 'dark' ? 'Dark room' : look.name}
              disabled={state === 'dark' || state === 'visited'}
              onPress={() => setSelected(room.id)}
              style={[
                styles.cell,
                { left: room.x * cell + 4, top: room.y * cell + 4, width: cell - 8, height: cell - 8 },
                state === 'dark' && styles.dark,
                state === 'visited' && styles.visited,
                state === 'revealed' && styles.revealed,
                state === 'discovered' && rules.canEnter(run, room.id) && styles.open,
                selected === room.id && styles.selected,
                here && styles.here,
              ]}
            >
              {state !== 'dark' ? <GameIcon emoji={here ? '🧭' : look.emoji} size={cell * 0.45} /> : null}
            </Pressable>
          );
        })}
      </View>
      {selected && known[selected] !== 'dark' && known[selected] !== 'visited' ? (
        <RoomSheet run={run} profile={profile} id={selected} watch={watch} onClose={() => setSelected(null)} />
      ) : (
        <Text style={styles.hint}>Tap a lit room to see what waits there. Cleared rooms are free to walk back through.</Text>
      )}
      <Panel color={ui.woodDark}>
        {run.heroes.map((h, i) => (
          <View key={h.heroId} style={styles.hero}>
            <GameIcon emoji={heroClasses[members[i].classId].emoji} icon={heroClasses[members[i].classId].icon} size={26} />
            <View style={styles.heroLines}>
              <Text style={styles.heroName}>{`${members[i].name} · ${h.row} row`}</Text>
              <HpBar hp={h.out ? 0 : h.hp} maxHp={members[i].maxHp} />
            </View>
            <Button small title={h.row === 'front' ? 'To back' : 'To front'} onPress={() => swapRow(h.heroId)} />
          </View>
        ))}
      </Panel>
      <Button title="Leave with the loot" emoji="🚪" color={ui.ember} onPress={() => updateRun((r) => rules.leave(r))} />
      <Text style={styles.hint}>
        {`Watch ${watch}: ${watch >= 1 ? 'exact enemies' : 'likely enemies'}${watch >= 2 ? ', and rooms one step further' : ''}. With no torch left, the Darkness threat rises by ${runRules.darknessPerRoom} for each new room.`}
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: ui.woodDeep },
  page: { paddingHorizontal: 16, paddingBottom: 32, gap: 10 },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
  barTitle: { color: ui.onWood, fontSize: 20, flex: 1 },
  barText: { color: ui.onWood },
  cell: { position: 'absolute', alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: ui.brassDim, backgroundColor: ui.parchment },
  dark: { backgroundColor: '#111', borderColor: '#222' },
  visited: { backgroundColor: ui.parchmentShade, opacity: 0.75 },
  revealed: { opacity: 0.45 },
  open: { borderColor: ui.brassLight, borderWidth: 3 },
  selected: { borderColor: ui.emberLight, borderWidth: 4 },
  here: { borderColor: ui.ember, borderWidth: 4 },
  door: { position: 'absolute', backgroundColor: ui.brassDim },
  locked: { backgroundColor: colors.danger },
  sheetTitle: { fontSize: 22 },
  danger: { fontSize: 18, marginLeft: 'auto' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  hero: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  heroLines: { flex: 1, gap: 2 },
  heroName: { color: ui.onWood, fontSize: 16 },
  hint: { color: ui.onWoodMuted, fontSize: 14 },
  muted: { color: colors.muted },
});
