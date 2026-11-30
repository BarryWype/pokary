import { useState } from 'react';
import { StyleSheet, View, useWindowDimensions, type LayoutChangeEvent } from 'react-native';

import { Button } from '@/components/Button';
import { InventoryGrid, type GridItem } from '@/components/InventoryGrid';
import { Panel } from '@/components/Panel';
import { Text } from '@/components/Text';
import { items } from '@/content/items';
import { itemById } from '@/content/lookup';
import { shopPrices } from '@/content/shop';
import { villageNames } from '@/content/village';
import { buyItem } from '@/game/profile';
import { useGameStore } from '@/store/gameStore';
import { ui } from '@/theme';

type Props = {
  /** Shown in the hall's lower panel; the ✕ closes back to the roster. Left out on the `/shop` route. */
  onClose?: () => void;
};

/** What the tooltip explains: a consumable, or a lockpick. */
type Tip = { kind: 'item'; itemId: string } | { kind: 'lockpick' };

/**
 * The store's body, used by the hall's shop panel and by the `/shop` route:
 * the stock as an inventory grid — tap an item for what it does, its price
 * and a Buy button.
 */
export function ShopPanel({ onClose }: Props) {
  const profile = useGameStore((s) => s.profile);
  const updateProfile = useGameStore((s) => s.updateProfile);
  const [tip, setTip] = useState<Tip | null>(null);
  // The panel's own width once laid out; the window width until then (the panel is full-width in both places it lives).
  const { width: windowWidth } = useWindowDimensions();
  const [gridWidth, setGridWidth] = useState(windowWidth);
  if (!profile) return null;

  const consumables = items.filter((i) => i.slot === 'consumable');
  const stock: Tip[] = [...consumables.map((i) => ({ kind: 'item' as const, itemId: i.id })), { kind: 'lockpick' as const }];
  const buy = (itemId: string) => updateProfile((p) => buyItem(p, itemId));

  const gridItems: GridItem[] = stock.map((t) =>
    t.kind === 'lockpick'
      ? { key: 'lockpick', emoji: '🗝️', accessibilityLabel: 'Lockpick', onPress: () => setTip(t) }
      : (() => {
          const item = itemById[t.itemId];
          return { key: t.itemId, emoji: item.emoji, icon: item.icon, accessibilityLabel: item.name, onPress: () => setTip(t) };
        })(),
  );

  const price = tip?.kind === 'lockpick' ? shopPrices.lockpick : tip ? shopPrices[tip.itemId] ?? 0 : 0;
  const owned = tip?.kind === 'lockpick' ? profile.lockpicks : tip ? profile.consumables[tip.itemId] ?? 0 : 0;
  const buyId = tip?.kind === 'lockpick' ? 'lockpick' : tip?.itemId;
  const buyLabel = tip?.kind === 'lockpick' ? 'Lockpick' : tip ? itemById[tip.itemId].name : '';

  return (
    <View onLayout={(e: LayoutChangeEvent) => setGridWidth(e.nativeEvent.layout.width)}>
      {onClose ? (
        <View style={styles.header}>
          <Text style={styles.heading}>{villageNames.shop}</Text>
          <Button small title="✕" accessibilityLabel="Close the shop" onPress={onClose} />
        </View>
      ) : null}
      <View style={styles.row}>
        <Text style={styles.gold}>{`${profile.gold} gold`}</Text>
        <Text style={styles.muted}>{`${profile.lockpicks} lockpicks`}</Text>
      </View>
      <Text style={styles.muted}>Tap an item to see what it does.</Text>
      {gridWidth > 0 ? <InventoryGrid items={gridItems} width={gridWidth} /> : null}

      {tip ? (
        <View style={styles.tipOverlay}>
          <Panel style={styles.tipCard}>
            {tip.kind === 'lockpick' ? (
              <>
                <Text style={styles.tipTitle}>Lockpick</Text>
                <Text style={styles.tipText}>Opens a side door in the dungeon without Cunning.</Text>
              </>
            ) : (
              (() => {
                const item = itemById[tip.itemId];
                return (
                  <>
                    <Text style={styles.tipTitle}>{item.name}</Text>
                    <Text style={styles.tipText}>{item.description ?? ''}</Text>
                    <Text style={styles.tipText}>Equip it to a mercenary from their sheet or the squad screen.</Text>
                  </>
                );
              })()
            )}
            <Text style={styles.tipText}>{`${price} gold · you have ${owned}`}</Text>
            <Button
              small
              accessibilityLabel={`Buy ${buyLabel}`}
              title="Buy"
              disabled={profile.gold < price}
              onPress={() => buyId && buy(buyId)}
            />
            <Button small title="Close" onPress={() => setTip(null)} />
          </Panel>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  heading: { fontSize: 22 },
  row: { flexDirection: 'row', gap: 16, alignItems: 'center' },
  gold: { fontSize: 16 },
  muted: { color: ui.textMuted, fontSize: 14 },
  tipOverlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  tipCard: { maxWidth: 320, gap: 6 },
  tipTitle: { fontSize: 22 },
  tipText: { fontSize: 16 },
});
