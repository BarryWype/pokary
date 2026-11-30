import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/Button';
import { IconLabel } from '@/components/IconLabel';
import { Panel } from '@/components/Panel';
import { Text } from '@/components/Text';
import { items } from '@/content/items';
import { shopPrices } from '@/content/shop';
import { villageNames } from '@/content/village';
import { buyItem } from '@/game/profile';
import { useGameStore } from '@/store/gameStore';
import { ui } from '@/theme';

type Props = {
  /** Shown in the hall's lower panel; the ✕ closes back to the roster. Left out on the `/shop` route. */
  onClose?: () => void;
};

/**
 * The store's body, used by the hall's shop panel and by the `/shop` route:
 * consumables and lockpicks for banked gold.
 */
export function ShopPanel({ onClose }: Props) {
  const profile = useGameStore((s) => s.profile);
  const updateProfile = useGameStore((s) => s.updateProfile);
  if (!profile) return null;
  const consumables = items.filter((i) => i.slot === 'consumable');
  const buy = (itemId: string) => updateProfile((p) => buyItem(p, itemId));
  return (
    <>
      {onClose ? (
        <View style={styles.header}>
          <Text style={styles.heading}>{villageNames.shop}</Text>
          <Button small title="✕" accessibilityLabel="Close the shop" onPress={onClose} />
        </View>
      ) : null}
      <View style={styles.row}>
        <IconLabel emoji="🪙" label={`${profile.gold} gold`} size={22} />
        <IconLabel emoji="🗝️" label={`${profile.lockpicks} lockpicks`} size={22} />
      </View>
      <Panel>
        <Text style={styles.subHeading}>Consumables</Text>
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
        <Text style={styles.subHeading}>Lockpicks</Text>
        <Text style={styles.muted}>Open a side door in the dungeon without Cunning.</Text>
        <View style={styles.item}>
          <IconLabel emoji="🗝️" label="Lockpick" size={20} labelStyle={styles.itemName} />
          <Button small accessibilityLabel="Buy lockpick" title={`${shopPrices.lockpick} gold`} disabled={profile.gold < shopPrices.lockpick} onPress={() => buy('lockpick')} />
        </View>
      </Panel>
    </>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  heading: { fontSize: 22 },
  subHeading: { fontSize: 20 },
  row: { flexDirection: 'row', gap: 16 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 },
  itemName: { flex: 1, fontSize: 15 },
  muted: { color: ui.textMuted, fontSize: 14 },
});
