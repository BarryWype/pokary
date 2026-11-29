import { useRouter } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';

import { Button } from '@/components/Button';
import { IconLabel } from '@/components/IconLabel';
import { Panel } from '@/components/Panel';
import { Text } from '@/components/Text';
import { items } from '@/content/items';
import { shopPrices } from '@/content/shop';
import { buyItem } from '@/game/profile';
import { useGameStore } from '@/store/gameStore';
import { colors } from '@/theme';

/** The store, between runs: consumables and lockpicks for banked gold. */
export default function Shop() {
  const router = useRouter();
  const profile = useGameStore((s) => s.profile);
  const updateProfile = useGameStore((s) => s.updateProfile);
  if (!profile) return null;
  const consumables = items.filter((i) => i.slot === 'consumable');
  const buy = (itemId: string) => updateProfile((p) => buyItem(p, itemId));
  return (
    <ScrollView contentContainerStyle={styles.page}>
      <View style={styles.row}>
        <IconLabel emoji="🪙" label={`${profile.gold} gold`} size={22} />
        <IconLabel emoji="🗝️" label={`${profile.lockpicks} lockpicks`} size={22} />
      </View>
      <Panel>
        <Text style={styles.heading}>Consumables</Text>
        <Text style={styles.muted}>Equip them to a hero from their sheet or the squad screen.</Text>
        {consumables.map((item) => {
          const price = shopPrices[item.id] ?? 0;
          return (
            <View key={item.id} style={styles.item}>
              <IconLabel emoji={item.emoji} icon={item.icon} label={`${item.name} — ${item.description ?? ''}`} size={20} labelStyle={styles.itemName} />
              <Button small accessibilityLabel={`Buy ${item.name}`} title={`${price} gold`} disabled={profile.gold < price} onPress={() => buy(item.id)} />
            </View>
          );
        })}
      </Panel>
      <Panel>
        <Text style={styles.heading}>Lockpicks</Text>
        <Text style={styles.muted}>Open a side door in the dungeon without Cunning.</Text>
        <View style={styles.item}>
          <IconLabel emoji="🗝️" label="Lockpick" size={20} labelStyle={styles.itemName} />
          <Button small accessibilityLabel="Buy lockpick" title={`${shopPrices.lockpick} gold`} disabled={profile.gold < shopPrices.lockpick} onPress={() => buy('lockpick')} />
        </View>
      </Panel>
      <Button title="Back to the hall" onPress={() => router.back()} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 10 },
  row: { flexDirection: 'row', gap: 16 },
  heading: { fontSize: 20 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 },
  itemName: { flex: 1, fontSize: 15 },
  muted: { color: colors.muted, fontSize: 14 },
});
