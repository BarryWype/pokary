import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { PixelFx } from '@/components/fx/PixelFx';
import { IconLabel } from '@/components/IconLabel';
import { Panel } from '@/components/Panel';
import { StoryCard } from '@/components/StoryCard';
import { Text } from '@/components/Text';
import { dishesText } from '@/content/dishes';
import { summaryFx } from '@/content/fx';
import { gearName, itemById } from '@/content/lookup';
import { materialById } from '@/content/materials';
import { locationById } from '@/content/locations';
import { storyCards, storySequences, woodsText } from '@/content/story';
import { deepest } from '@/game/dungeon/run';
import { markCardSeen } from '@/game/story';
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
  const profile = useGameStore((s) => s.profile);
  const updateProfile = useGameStore((s) => s.updateProfile);
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const [headlineFx, setHeadlineFx] = useState(true);
  /** Banking plays a burst of brass on the button, then banks. */
  const [banking, setBanking] = useState(false);
  // Winning the trail plays Odda's cards on the summary, then banks.
  const oddaPending = !!run && run.status === 'won' && run.map.locationId === 'goblinTrail' && !!profile && !profile.story.seenCards.includes('odda-1');
  const [oddaDone, setOddaDone] = useState(false);
  // The first woods run banked (won, left or wiped) plays the "someone followed you back" card before the free recruit opens.
  const recruitPending = !!run && run.map.locationId === 'huntingWoods' && !!profile && !profile.story.recruits.firstOffered && !profile.story.seenCards.includes('first-recruit');
  const [recruitDone, setRecruitDone] = useState(false);
  // A rescued story ally (Tamsin) plays his cards on the summary, then banks.
  const tamsinPending = !!run && run.rescued === 'tamsin' && !!profile && !profile.story.seenCards.includes('tamsin-1');
  const [tamsinDone, setTamsinDone] = useState(false);
  if (!run || run.status === 'exploring') return null;
  const headline = headlines[run.status];
  const kept = run.status !== 'wiped';
  const cleared = run.visited.length - 1;
  const showOdda = oddaPending && !oddaDone;
  const showRecruit = recruitPending && !recruitDone;
  const showTamsin = tamsinPending && !tamsinDone;
  const cards = showOdda ? storySequences.oddaRescue.map((id) => storyCards[id]) : showRecruit ? [storyCards['first-recruit']] : showTamsin ? storySequences.tamsin.map((id) => storyCards[id]) : null;
  const onCardsDone = () => {
    if (showOdda) setOddaDone(true);
    if (showRecruit) setRecruitDone(true);
    if (showTamsin) setTamsinDone(true);
  };
  return (
    <View style={styles.screen}>
      {cards ? (
        <StoryCard
          cards={cards}
          onShow={(card) => updateProfile((p) => ({ ...p, story: markCardSeen(p.story, card) }))}
          onDone={onCardsDone}
        />
      ) : null}
      <ScrollView style={styles.screen} contentContainerStyle={[styles.page, { paddingTop: insets.top + 16 }]}>
      <View>
        {/* Confetti for a won run, falling feathers for a lost squad. */}
        {headlineFx && run.status !== 'left' ? (
          <View pointerEvents="none" style={run.status === 'won' ? styles.underHeadline : styles.behindHeadline}>
            <PixelFx name={summaryFx[run.status]} mode="once" style={styles.anchor} onDone={() => setHeadlineFx(false)} />
          </View>
        ) : null}
        <IconLabel emoji={headline.emoji} label={headline.text} size={30} labelStyle={styles.title} />
      </View>
      <Panel>
        {/* An endless run counts its depth, not its rooms of one stretch. */}
        <Text>
          {locationById[run.map.locationId].endless
            ? `${woodsText.summary(deepest(run), run.stretch ?? 1)} Torches left: ${run.torches}.`
            : `Rooms cleared: ${cleared} of ${Object.keys(run.map.rooms).length - 1}. Keys: ${run.keys.length}. Torches left: ${run.torches}.`}
        </Text>
        <IconLabel emoji="🪙" label={`${run.loot.gold} gold`} labelStyle={!kept && styles.lost} />
        <IconLabel emoji="⭐" label={`${run.loot.xp} XP for each hero`} labelStyle={!kept && styles.lost} />
        {run.loot.gear.map((piece) => (
          <IconLabel key={piece.uid} emoji={itemById[piece.itemId].emoji} icon={itemById[piece.itemId].icon} label={gearName(piece)} labelStyle={!kept && styles.lost} />
        ))}
        {Object.entries(run.loot.consumables).map(([id, count]) => (
          <IconLabel key={id} emoji={itemById[id].emoji} icon={itemById[id].icon} label={`${count} ${itemById[id].name}`} labelStyle={!kept && styles.lost} />
        ))}
        {Object.entries(run.loot.materials).map(([id, count]) => {
          const material = materialById[id as keyof typeof materialById];
          return <IconLabel key={id} emoji={material.emoji} icon={material.icon} label={`${count} ${material.name}`} labelStyle={!kept && styles.lost} />;
        })}
        {!kept ? (
          <>
            <Text style={styles.lost}>The squad comes home knocked out (0 HP). Levels and gear stay.</Text>
            <Text style={styles.muted}>{dishesText.summaryHint}</Text>
          </>
        ) : null}
      </Panel>
      <View>
        <Button
          title={kept ? 'Bank the loot' : 'Back to the guild'}
          disabled={banking || !!cards}
          onPress={() => (kept && !reduceMotion ? setBanking(true) : bankRun())}
        />
        {banking ? (
          <View pointerEvents="none" style={styles.onButton}>
            <PixelFx name={summaryFx.bank} mode="once" speed={summaryFx.bankSpeed} style={styles.anchor} onDone={bankRun} />
          </View>
        ) : null}
      </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: ui.background },
  page: { padding: 16, gap: 12 },
  title: { fontSize: 22, color: ui.text, flexShrink: 1 },
  lost: { color: ui.danger, textDecorationLine: 'line-through' },
  muted: { color: ui.textMuted, fontSize: 15 },
  anchor: { left: 0, top: 0 },
  behindHeadline: { position: 'absolute', left: '50%', top: '50%' },
  underHeadline: { position: 'absolute', left: '50%', top: '100%' },
  onButton: { position: 'absolute', left: '50%', top: '75%' },
});
