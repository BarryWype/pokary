import { ScrollView, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { IconLabel } from '@/components/IconLabel';
import { Panel } from '@/components/Panel';
import { Text } from '@/components/Text';
import { rarityNames } from '@/content/gear';
import { gearName, itemById } from '@/content/lookup';
import type { Reward } from '@/game/dungeon/types';
import { useRunRoute } from '@/hooks/useRunRoute';
import * as rules from '@/game/dungeon/run';
import { useGameStore } from '@/store/gameStore';
import { ui } from '@/theme';

const findLabel = (find: Reward) =>
  find.kind === 'gear'
    ? { emoji: itemById[find.piece.itemId].emoji, icon: itemById[find.piece.itemId].icon, text: `${gearName(find.piece)} (${rarityNames[find.piece.rarity]})` }
    : find.kind === 'gold'
      ? { emoji: '🪙', icon: undefined, text: `${find.amount} gold` }
      : { emoji: itemById[find.itemId].emoji, icon: itemById[find.itemId].icon, text: itemById[find.itemId].name };

/** A loot room's finds, to look over before the map again. */
export default function RoomChoice() {
  const run = useRunRoute('room');
  const updateRun = useGameStore((s) => s.updateRun);
  const insets = useSafeAreaInsets();
  if (!run || !run.pending || run.pending.kind !== 'loot') return null;
  const finds = run.pending.finds;
  return (
    <ScrollView style={styles.screen} contentContainerStyle={[styles.page, { paddingTop: insets.top + 12 }]}>
      <IconLabel emoji="💰" label="Loot" size={30} labelStyle={styles.title} />
      <Panel>
        <Text style={styles.heading}>You found</Text>
        {finds.map((find, i) => {
          const label = findLabel(find);
          return <IconLabel key={i} emoji={label.emoji} icon={label.icon} label={label.text} size={22} />;
        })}
        <Button title="Back to the map" color={ui.ember} onPress={() => updateRun(rules.closeRoom)} />
      </Panel>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: ui.woodDeep },
  page: { padding: 16, gap: 12 },
  title: { fontSize: 28, color: ui.onWood },
  heading: { fontSize: 20 },
});
