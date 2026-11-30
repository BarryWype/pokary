import { ScrollView, StyleSheet, View, type ImageSourcePropType } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BronzeFrame } from '@/components/BronzeFrame';
import { Button } from '@/components/Button';
import { GameIcon } from '@/components/GameIcon';
import { Text } from '@/components/Text';
import { gearRules, rarityNames } from '@/content/gear';
import { gearName, itemById } from '@/content/lookup';
import { mapArt } from '@/content/ui';
import type { Reward } from '@/game/dungeon/types';
import { useRunRoute } from '@/hooks/useRunRoute';
import * as rules from '@/game/dungeon/run';
import { useGameStore } from '@/store/gameStore';
import { bronze, ui } from '@/theme';

type FindLook = { emoji: string; icon?: ImageSourcePropType; name: string; detail?: string; rim?: string };

const findLook = (find: Reward): FindLook => {
  switch (find.kind) {
    case 'gear': {
      const item = itemById[find.piece.itemId];
      return { emoji: item.emoji, icon: item.icon, name: gearName(find.piece), detail: rarityNames[find.piece.rarity], rim: find.piece.rarity === 'common' ? undefined : gearRules.colors[find.piece.rarity] };
    }
    case 'gold':
      return { emoji: '🪙', icon: mapArt.gold, name: `${find.amount} gold` };
    case 'xp':
      return { emoji: '⭐', name: `${find.amount} XP`, detail: 'for each hero' };
    case 'consumable':
      return { emoji: itemById[find.itemId].emoji, icon: itemById[find.itemId].icon, name: itemById[find.itemId].name };
  }
};

/** The finds of a loot room or a won fight, to look over before the map again. */
export default function RoomChoice() {
  const run = useRunRoute('room');
  const updateRun = useGameStore((s) => s.updateRun);
  const insets = useSafeAreaInsets();
  if (!run || !run.pending || run.pending.kind !== 'loot') return null;
  const { roomId, finds } = run.pending;
  const fight = run.map.rooms[roomId].type !== 'loot';
  return (
    <ScrollView style={styles.screen} contentContainerStyle={[styles.page, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 16 }]}>
      <View style={styles.titleRow}>
        <GameIcon emoji={fight ? '⚔️' : '💰'} icon={fight ? undefined : mapArt.gold} size={30} />
        <Text style={styles.title}>{fight ? 'Victory' : 'Loot'}</Text>
      </View>
      <BronzeFrame size="large" frameKey={`room|${roomId}`}>
        <View style={styles.card}>
          <Text style={styles.heading}>{fight ? 'The fallen leave behind' : 'You found'}</Text>
          {finds.map((find, i) => {
            const look = findLook(find);
            return (
              <View key={i} style={styles.find}>
                <BronzeFrame size="small" frameKey={`room|${roomId}|${i}`}>
                  <View style={[styles.socket, look.rim ? { borderColor: look.rim } : null]}>
                    <GameIcon emoji={look.emoji} icon={look.icon} size={30} />
                  </View>
                </BronzeFrame>
                <View style={styles.findText}>
                  <Text style={styles.findName}>{look.name}</Text>
                  {look.detail ? <Text style={styles.findDetail}>{look.detail}</Text> : null}
                </View>
              </View>
            );
          })}
        </View>
      </BronzeFrame>
      <Button title="Back to the map" color={ui.blood} onPress={() => updateRun(rules.closeRoom)} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: ui.background },
  page: { padding: 16, gap: 20 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  title: { fontSize: 30, color: bronze.highlight },
  card: { gap: 12, padding: 14, backgroundColor: ui.surface, borderWidth: 2, borderColor: ui.outline },
  heading: { fontSize: 18, color: ui.textMuted },
  find: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  socket: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', backgroundColor: ui.surfaceRaised, borderWidth: 2, borderColor: ui.rim },
  findText: { flex: 1, gap: 2 },
  findName: { fontSize: 18, color: ui.text },
  findDetail: { fontSize: 14, color: ui.textMuted },
});
