import { ScrollView, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { IconLabel } from '@/components/IconLabel';
import { Panel } from '@/components/Panel';
import { Text } from '@/components/Text';
import { dishesText } from '@/content/dishes';
import { runRules } from '@/content/locations';
import { gearName, itemById } from '@/content/lookup';
import { useRunRoute } from '@/hooks/useRunRoute';
import { useGameStore } from '@/store/gameStore';
import { ui } from '@/theme';

const headlines = {
  won: { emoji: '👑', text: 'The boss is down. The loot is yours.' },
  left: { emoji: '🚪', text: 'You slipped out with what you found.' },
  wiped: { emoji: '💀', text: 'The squad fell. The loot is lost.' },
};

export default function RunSummary() {
  const run = useRunRoute('summary');
  const bankRun = useGameStore((s) => s.bankRun);
  const insets = useSafeAreaInsets();
  if (!run || run.status === 'exploring') return null;
  const headline = headlines[run.status];
  const kept = run.status !== 'wiped';
  const cleared = run.visited.length - 1;
  return (
    <ScrollView style={styles.screen} contentContainerStyle={[styles.page, { paddingTop: insets.top + 16 }]}>
      <IconLabel emoji={headline.emoji} label={headline.text} size={30} labelStyle={styles.title} />
      <Panel>
        <Text>{`Rooms cleared: ${cleared} of ${Object.keys(run.map.rooms).length - 1}. Keys: ${run.keys.length}. Torches left: ${run.torches}.`}</Text>
        <IconLabel emoji="🪙" label={`${run.loot.gold} gold`} labelStyle={!kept && styles.lost} />
        <IconLabel emoji="⭐" label={`${run.loot.xp} XP for each hero`} labelStyle={!kept && styles.lost} />
        {run.loot.gear.map((piece) => (
          <IconLabel key={piece.uid} emoji={itemById[piece.itemId].emoji} icon={itemById[piece.itemId].icon} label={gearName(piece)} labelStyle={!kept && styles.lost} />
        ))}
        {Object.entries(run.loot.consumables).map(([id, count]) => (
          <IconLabel key={id} emoji={itemById[id].emoji} icon={itemById[id].icon} label={`${count} ${itemById[id].name}`} labelStyle={!kept && styles.lost} />
        ))}
        {!kept ? (
          <>
            <Text style={styles.lost}>{`The squad sits out the next ${runRules.injuredRuns} run to heal. Levels and gear stay.`}</Text>
            <Text style={styles.muted}>{dishesText.summaryHint}</Text>
          </>
        ) : null}
      </Panel>
      <Button
        title={kept ? 'Bank the loot' : 'Back to the guild'}
        onPress={bankRun}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: ui.background },
  page: { padding: 16, gap: 12 },
  title: { fontSize: 22, color: ui.text, flexShrink: 1 },
  lost: { color: ui.danger, textDecorationLine: 'line-through' },
  muted: { color: ui.textMuted, fontSize: 15 },
});
