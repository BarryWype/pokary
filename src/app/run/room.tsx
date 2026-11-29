import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { GameIcon } from '@/components/GameIcon';
import { IconLabel } from '@/components/IconLabel';
import { Panel } from '@/components/Panel';
import { Text } from '@/components/Text';
import { familyById } from '@/content/families';
import { rarityNames } from '@/content/gear';
import { lootRules } from '@/content/locations';
import { gearName, itemById } from '@/content/lookup';
import { roomEventById } from '@/content/roomEvents';
import { roomLooks } from '@/content/ui';
import * as rules from '@/game/dungeon/run';
import type { Reward } from '@/game/dungeon/types';
import { healingPotion } from '@/game/team/team';
import { useRunRoute } from '@/hooks/useRunRoute';
import { useGameStore } from '@/store/gameStore';
import { colors, ui } from '@/theme';

const rewardLabel = (reward: Reward) =>
  reward.kind === 'gear'
    ? { emoji: itemById[reward.piece.itemId].emoji, icon: itemById[reward.piece.itemId].icon, text: `${gearName(reward.piece)} (${rarityNames[reward.piece.rarity]})` }
    : reward.kind === 'gold'
      ? { emoji: '🪙', icon: undefined, text: `${reward.amount} gold` }
      : { emoji: itemById[reward.itemId].emoji, icon: itemById[reward.itemId].icon, text: itemById[reward.itemId].name };

/** A room waiting on the player: rewards, a shrine's boons, an event's choices, the pedlar. */
export default function RoomChoice() {
  const run = useRunRoute('room');
  const profile = useGameStore((s) => s.profile);
  const updateRun = useGameStore((s) => s.updateRun);
  const insets = useSafeAreaInsets();
  if (!run || !profile || !run.pending || run.pending.kind === 'fight') return null;
  const pending = run.pending;
  const room = run.map.rooms[pending.roomId];
  const look = roomLooks[room.type];
  return (
    <ScrollView style={styles.screen} contentContainerStyle={[styles.page, { paddingTop: insets.top + 12 }]}>
      <IconLabel emoji={look.emoji} label={look.name} size={30} labelStyle={styles.title} />
      {pending.kind === 'reward' ? (
        <Panel>
          <Text style={styles.heading}>Take one</Text>
          {pending.options.map((reward, i) => {
            const label = rewardLabel(reward);
            return <Button key={i} emoji={label.emoji} icon={label.icon} title={label.text} onPress={() => updateRun((r) => rules.pickReward(r, i))} />;
          })}
        </Panel>
      ) : null}
      {pending.kind === 'boon' ? (
        <Panel>
          <Text style={styles.heading}>The shrine offers a blessing for the rest of the run</Text>
          {pending.options.map((boon, i) => (
            <Button
              key={i}
              emoji={familyById[boon.family].emoji}
              icon={familyById[boon.family].icon}
              title={`+1 ${familyById[boon.family].name} tag`}
              onPress={() => updateRun((r) => rules.pickBoon(r, i))}
            />
          ))}
        </Panel>
      ) : null}
      {pending.kind === 'event'
        ? (() => {
            const event = roomEventById[pending.eventId];
            return (
              <Panel>
                <View style={styles.row}>
                  <GameIcon emoji={event.emoji} size={28} />
                  <Text style={styles.heading}>{event.name}</Text>
                </View>
                <Text>{event.text}</Text>
                {event.choices.map((choice, i) => (
                  <Button
                    key={i}
                    title={choice.label}
                    disabled={(choice.needsGold ?? 0) > run.loot.gold}
                    onPress={() => updateRun((r, p) => rules.chooseEvent(r, p.roster, i))}
                  />
                ))}
              </Panel>
            );
          })()
        : null}
      {pending.kind === 'pedlar' ? (
        <Panel>
          <Text style={styles.heading}>{`The pedlar wants gold. You carry ${run.loot.gold}.`}</Text>
          <Button
            emoji="🗝️"
            title={`Lockpick: ${lootRules.pedlar.lockpick} gold (you have ${run.lockpicks})`}
            disabled={run.loot.gold < lootRules.pedlar.lockpick}
            onPress={() => updateRun((r, p) => rules.buy(r, p.roster, 'lockpick'))}
          />
          {run.heroes.map((h) => {
            const hero = profile.roster.heroes.find((x) => x.id === h.heroId)!;
            const potion = hero.equipment.consumable && healingPotion(hero.equipment.consumable);
            if (!potion) return null;
            return (
              <Button
                key={h.heroId}
                emoji={potion.emoji}
                icon={potion.icon}
                title={`A potion charge for ${hero.name}: ${lootRules.pedlar.potion} gold (${h.consumableCharges})`}
                disabled={run.loot.gold < lootRules.pedlar.potion}
                onPress={() => updateRun((r, p) => rules.buy(r, p.roster, 'potion', h.heroId))}
              />
            );
          })}
          <Button title="Back to the map" color={ui.ember} onPress={() => updateRun(rules.closeRoom)} />
        </Panel>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: ui.woodDeep },
  page: { padding: 16, gap: 12 },
  title: { fontSize: 28, color: ui.onWood },
  heading: { fontSize: 20 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  muted: { color: colors.muted },
});
