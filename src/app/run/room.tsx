import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View, type ImageSourcePropType } from 'react-native';
import Animated, { FadeIn, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BronzeFrame } from '@/components/BronzeFrame';
import { Button } from '@/components/Button';
import { PixelFx } from '@/components/fx/PixelFx';
import { useFxQueue } from '@/components/fx/useFxQueue';
import { GameIcon } from '@/components/GameIcon';
import { Text } from '@/components/Text';
import { roomFx } from '@/content/fx';
import { gearRules, rarityNames } from '@/content/gear';
import { gearName, itemById } from '@/content/lookup';
import { materials } from '@/content/materials';
import { mapArt } from '@/content/ui';
import type { Reward } from '@/game/dungeon/types';
import { useRunRoute } from '@/hooks/useRunRoute';
import * as rules from '@/game/dungeon/run';
import { useGameStore } from '@/store/gameStore';
import { bronze, ui } from '@/theme';

type FindLook = { emoji: string; icon?: ImageSourcePropType; name: string; detail?: string; rim?: string; beam?: 'rare' | 'legendary' };

const findLook = (find: Reward): FindLook => {
  switch (find.kind) {
    case 'gear': {
      const item = itemById[find.piece.itemId];
      const rarity = find.piece.rarity;
      return { emoji: item.emoji, icon: item.icon, name: gearName(find.piece), detail: rarityNames[rarity], rim: rarity === 'common' ? undefined : gearRules.colors[rarity], beam: rarity === 'rare' || rarity === 'legendary' ? rarity : undefined };
    }
    case 'gold':
      return { emoji: '🪙', icon: mapArt.gold, name: `${find.amount} gold` };
    case 'xp':
      return { emoji: '⭐', name: `${find.amount} XP`, detail: 'for each hero' };
    case 'consumable':
      return { emoji: itemById[find.itemId].emoji, icon: itemById[find.itemId].icon, name: itemById[find.itemId].name };
    case 'material': {
      const material = materials[find.id];
      return { emoji: material.emoji, icon: material.icon, name: `${find.amount} ${material.name}` };
    }
  }
};

const SOCKET = 44;

/** The finds of a loot room or a won fight, to look over before the map again. */
export default function RoomChoice() {
  const run = useRunRoute('room');
  const updateRun = useGameStore((s) => s.updateRun);
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const fx = useFxQueue();
  const play = fx.play;
  const count = run?.pending?.kind === 'loot' ? run.pending.finds.length + (run.pending.stolen?.length ?? 0) : 0;
  const [chest, setChest] = useState(true);
  // Each find shows in turn with a burst on its socket.
  useEffect(() => {
    const timers = Array.from({ length: count }, (_, i) => setTimeout(() => play(`f${i}`, roomFx.reveal), i * roomFx.revealMs));
    return () => timers.forEach(clearTimeout);
  }, [count, play]);
  if (!run || !run.pending || run.pending.kind !== 'loot') return null;
  const { roomId } = run.pending;
  // A Steal's haul follows the drops, marked as stolen.
  const finds = [...run.pending.finds.map((find) => ({ find, stolen: false })), ...(run.pending.stolen ?? []).map((find) => ({ find, stolen: true }))];
  const fight = run.map.rooms[roomId].type !== 'loot';
  return (
    <ScrollView style={styles.screen} contentContainerStyle={[styles.page, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 16 }]}>
      <View style={styles.titleRow}>
        {/* A slow brass sunburst behind the title. */}
        <View pointerEvents="none" style={styles.behindTitle}>
          <PixelFx name={roomFx.title} mode="loop" style={styles.centre} />
        </View>
        <GameIcon emoji={fight ? '⚔️' : '💰'} icon={fight ? undefined : mapArt.gold} size={30} />
        <Text style={styles.title}>{fight ? 'Victory' : 'Loot'}</Text>
      </View>
      <View>
        <BronzeFrame size="large" frameKey={`room|${roomId}`}>
          <View style={styles.card}>
            <Text style={styles.heading}>{fight ? 'The fallen leave behind' : 'You found'}</Text>
            {finds.map(({ find, stolen }, i) => {
              const found = findLook(find);
              const look = stolen ? { ...found, detail: found.detail ? `Stolen · ${found.detail}` : 'Stolen' } : found;
              return (
                <Animated.View key={i} entering={reduceMotion ? undefined : FadeIn.delay(i * roomFx.revealMs).duration(200)} style={styles.find}>
                  {/* Rare and legendary gear stands in a beam of its rarity's light, behind the socket. */}
                  {look.beam ? (
                    <View pointerEvents="none" style={styles.socketFx}>
                      <PixelFx name={roomFx.beam[look.beam]} mode="loop" style={styles.beam} />
                    </View>
                  ) : null}
                  <BronzeFrame size="small" frameKey={`room|${roomId}|${i}`}>
                    <View style={[styles.socket, look.rim ? { borderColor: look.rim } : null]}>
                      {find.kind === 'gold' ? <PixelFx name={roomFx.gold} mode="loop" style={styles.coin} /> : <GameIcon emoji={look.emoji} icon={look.icon} size={30} />}
                    </View>
                  </BronzeFrame>
                  <View pointerEvents="none" style={styles.socketFx}>
                    {fx.fxAt(`f${i}`, { style: styles.burst })}
                  </View>
                  <View style={styles.findText}>
                    <Text style={styles.findName}>{look.name}</Text>
                    {look.detail ? <Text style={styles.findDetail}>{look.detail}</Text> : null}
                  </View>
                </Animated.View>
              );
            })}
          </View>
        </BronzeFrame>
        {/* A loot room's chest bursts open on the card as the room is entered. */}
        {!fight && chest ? (
          <View pointerEvents="none" style={styles.onCard}>
            <PixelFx name={roomFx.chest} mode="once" style={styles.centre} onDone={() => setChest(false)} />
          </View>
        ) : null}
      </View>
      <Button title="Back to the map" color={ui.blood} onPress={() => updateRun(rules.closeRoom)} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: ui.background },
  page: { padding: 16, gap: 20 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  behindTitle: { position: 'absolute', left: '50%', top: '50%', opacity: 0.35 },
  centre: { left: 0, top: 0 },
  onCard: { position: 'absolute', left: '50%', top: 0 },
  socketFx: { position: 'absolute', left: 0, top: 0, width: SOCKET + 6, height: SOCKET + 6 },
  beam: { left: (SOCKET + 6) / 2, top: SOCKET + 6 },
  burst: { left: (SOCKET + 6) / 2, top: SOCKET + 20 },
  coin: { left: SOCKET / 2 - 2, top: SOCKET / 2 + 17 },
  title: { fontSize: 30, color: bronze.highlight },
  card: { gap: 12, padding: 14, backgroundColor: ui.surface, borderWidth: 2, borderColor: ui.outline },
  heading: { fontSize: 18, color: ui.textMuted },
  find: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  socket: { width: SOCKET, height: SOCKET, alignItems: 'center', justifyContent: 'center', backgroundColor: ui.surfaceRaised, borderWidth: 2, borderColor: ui.rim },
  findText: { flex: 1, gap: 2 },
  findName: { fontSize: 18, color: ui.text },
  findDetail: { fontSize: 14, color: ui.textMuted },
});
