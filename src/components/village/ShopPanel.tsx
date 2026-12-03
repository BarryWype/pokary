import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';
import { StyleSheet, View, useWindowDimensions, type LayoutChangeEvent } from 'react-native';

import { Button } from '@/components/Button';
import { GearFamilyTags, gridTagsOf } from '@/components/FamilyTags';
import { useFxQueue } from '@/components/fx/useFxQueue';
import { GameIcon } from '@/components/GameIcon';
import { InventoryGrid, type GridItem } from '@/components/InventoryGrid';
import { ItemSlot } from '@/components/ItemSlot';
import { Panel } from '@/components/Panel';
import { Text } from '@/components/Text';
import { affixById } from '@/content/affixes';
import { gearRules, rarityNames } from '@/content/gear';
import { inventoryGrid } from '@/content/inventory';
import { gearName, itemById } from '@/content/lookup';
import { materials } from '@/content/materials';
import { shopPrices, shopRules, shopText, shopTiers } from '@/content/shop';
import { guildFx, shopFx, workshopFx } from '@/content/fx';
import { renovationIcon, villageNames, workshopGate } from '@/content/village';
import { buyItem } from '@/game/profile';
import type { GearDef, StatKey } from '@/game/types';
import { canAfford, costLine, costParts } from '@/game/village/costs';
import { hasWorkshop, markWorkshopUnlocksShown } from '@/game/village/build';
import { roomsToRestock, sellMaterial } from '@/game/village/shop';
import { useGameStore } from '@/store/gameStore';
import { ui } from '@/theme';

type Props = {
  /** Shown in the hall's lower panel; the ✕ closes back to the roster. Left out on the `/shop` route. */
  onClose?: () => void;
};

/** What the tooltip explains: a stocked consumable, the lockpick, or a gear piece on the shelf. */
type Tip = { kind: 'item'; itemId: string } | { kind: 'lockpick' } | { kind: 'gear'; uid: string };

const STAT_NAMES: Record<StatKey | 'luck', string> = {
  hp: 'HP',
  power: 'Power',
  magic: 'Magic',
  armour: 'Armour',
  resistance: 'Resistance',
  evasion: 'Evasion',
  speed: 'Speed',
  crit: 'Crit',
  luck: 'Luck',
};

/**
 * The store's body, used by the hall's shop panel and by the `/shop` route:
 * the stock as an inventory grid — tap an item for what it does, its price
 * and a Buy button — with the gear pieces on the same grid, the restock
 * countdown and the upgrade row on top.
 */
export function ShopPanel({ onClose }: Props) {
  const profile = useGameStore((s) => s.profile);
  const updateProfile = useGameStore((s) => s.updateProfile);
  const buyGearAction = useGameStore((s) => s.buyGear);
  const upgradeShopAction = useGameStore((s) => s.upgradeShop);
  const [tip, setTip] = useState<Tip | null>(null);
  const fx = useFxQueue();
  // The panel's own width once laid out; the window width until then (the panel is full-width in both places it lives).
  const { width: windowWidth } = useWindowDimensions();
  const [gridWidth, setGridWidth] = useState(windowWidth);
  // First open after a restock: a short burst over each new slot, staggered, once per restock.
  useEffect(() => {
    const shop = useGameStore.getState().profile?.shop;
    if (!shop || shop.restockedAt === 0 || shop.announcedRestockAt === shop.restockedAt) return;
    const keys = [...Object.keys(shop.stock), ...shop.gear.map((g) => g.uid)];
    keys.forEach((key, i) => setTimeout(() => fx.play(`slot-${key}`, shopFx.restock), i * shopFx.restockStaggerMs));
    updateProfile((p) => ({ ...p, shop: { ...p.shop, announcedRestockAt: p.shop.restockedAt } }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // First open after the workshop stands: a one-off glint over the upgrade row it unlocked.
  useEffect(() => {
    const ws = useGameStore.getState().profile?.buildings.workshop;
    if (ws?.state === 'built' && !ws.unlocksShown) {
      fx.play('upgrade-glint', workshopFx.unlockGlint);
      updateProfile(markWorkshopUnlocksShown);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (!profile) return null;

  const workshop = hasWorkshop(profile);
  const nextTier = shopTiers[profile.shop.tier + 1];

  const stockItems: GridItem[] = Object.entries(profile.shop.stock).map(([itemId, count]) =>
    itemId === 'lockpick'
      ? { key: 'lockpick', emoji: '🗝️', count, greyed: count === 0, accessibilityLabel: 'Lockpick', onPress: () => setTip({ kind: 'lockpick' }) }
      : (() => {
          const item = itemById[itemId];
          return { key: itemId, emoji: item.emoji, icon: item.icon, count, greyed: count === 0, accessibilityLabel: item.name, onPress: () => setTip({ kind: 'item', itemId }) };
        })(),
  );
  const gearItems: GridItem[] = profile.shop.gear.map((piece) => {
    const item = itemById[piece.itemId] as GearDef;
    return {
      key: piece.uid,
      emoji: item.emoji,
      icon: item.icon,
      rarity: gearRules.colors[piece.rarity],
      tags: gridTagsOf(item),
      accessibilityLabel: gearName(piece),
      onPress: () => setTip({ kind: 'gear', uid: piece.uid }),
    };
  });
  const gridItems = [...stockItems, ...gearItems];

  // The burst anchors: the grid's cells, from its own maths.
  const { columns, gapPt } = inventoryGrid;
  const cell = gridWidth > 0 ? Math.floor((gridWidth - (columns - 1) * gapPt) / columns) : 0;
  const gridW = columns * cell + (columns - 1) * gapPt;
  const slotStyle = (i: number) => ({ left: (i % columns) * (cell + gapPt) + cell / 2, top: Math.floor(i / columns) * (cell + gapPt) + cell / 2 });

  const buy = () => {
    if (!tip) return;
    if (tip.kind === 'gear') {
      const before = useGameStore.getState().profile?.roster.gear.length;
      buyGearAction(tip.uid);
      const after = useGameStore.getState().profile?.roster.gear.length;
      if (after !== undefined && after !== before) {
        fx.play(`slot-${tip.uid}`, guildFx.equip);
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      }
    } else {
      updateProfile((p) => buyItem(p, tip.kind === 'lockpick' ? 'lockpick' : tip.itemId));
    }
  };

  const upgrade = () => {
    const before = useGameStore.getState().profile?.shop.tier;
    upgradeShopAction();
    const after = useGameStore.getState().profile?.shop.tier;
    if (after !== undefined && after !== before) {
      fx.play('upgrade', guildFx.spend);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    }
  };

  const price = tip?.kind === 'lockpick' ? shopPrices.lockpick : tip?.kind === 'item' ? shopPrices[tip.itemId] ?? 0 : tip ? (shopRules.gearPrice[profile.shop.gear.find((g) => g.uid === tip.uid)?.rarity ?? 'common'] ?? 0) : 0;
  const stockLeft = tip ? (tip.kind === 'gear' ? (profile.shop.gear.some((g) => g.uid === tip.uid) ? 1 : 0) : (profile.shop.stock[tip.kind === 'lockpick' ? 'lockpick' : tip.itemId] ?? 0)) : 0;
  const owned = tip?.kind === 'lockpick' ? profile.lockpicks : tip?.kind === 'item' ? profile.consumables[tip.itemId] ?? 0 : undefined;
  const buyLabel = tip?.kind === 'lockpick' ? 'Lockpick' : tip?.kind === 'item' ? itemById[tip.itemId].name : tip ? gearName(profile.shop.gear.find((g) => g.uid === tip.uid)!) : '';

  return (
    <View onLayout={(e: LayoutChangeEvent) => setGridWidth(e.nativeEvent.layout.width)}>
      {onClose ? (
        <View style={styles.header}>
          <Text style={styles.heading}>{villageNames.shop}</Text>
          <Button small title="✕" accessibilityLabel="Close the shop" onPress={onClose} />
        </View>
      ) : null}
      {/* The shop's stage, by tier: Marrow's cart until it's upgraded. */}
      <Text style={styles.muted}>{shopTiers[profile.shop.tier].title}</Text>
      {nextTier ? (
        <Panel>
          <View style={[styles.renoRow, !workshop && styles.dimmed]}>
            <ItemSlot state={workshop ? 'ready' : 'locked'} icon={renovationIcon} size={44} accessibilityLabel={nextTier.title} />
            <View style={styles.renoLines}>
              <Text style={styles.renoTitle}>{nextTier.title}</Text>
              <Text style={styles.muted}>{workshop ? ('description' in nextTier ? nextTier.description : '') : workshopGate.note}</Text>
            </View>
            {workshop ? (
              <View>
                <Button
                  small
                  accessibilityLabel={`Upgrade the shop: ${nextTier.title}`}
                  title={costLine(nextTier.cost)}
                  disabled={!canAfford(profile, nextTier.cost)}
                  onPress={upgrade}
                />
                <View style={styles.priceRow}>
                  {costParts(profile, nextTier.cost).map((part) => (
                    <Text key={part.label} style={[styles.price, part.short && styles.bad]}>
                      {part.label}
                    </Text>
                  ))}
                </View>
              </View>
            ) : (
              <Button small title={workshopGate.locked} disabled onPress={() => {}} accessibilityLabel={`${nextTier.title}, locked`} />
            )}
          </View>
          <View pointerEvents="none" style={styles.renoFx}>
            {fx.fxAt('upgrade-glint', { style: styles.fxFoot })}
            {fx.fxAt('upgrade', { style: styles.fxFoot })}
          </View>
        </Panel>
      ) : (
        <Panel>
          <Text style={styles.muted}>{shopText.fullyStocked}</Text>
        </Panel>
      )}
      <View style={styles.row}>
        <Text style={styles.gold}>{`${profile.gold} gold`}</Text>
        <Text style={styles.muted}>{`${profile.lockpicks} lockpicks`}</Text>
      </View>
      <Text style={styles.muted}>{shopText.tapHint}</Text>
      {gridWidth > 0 && cell > 0 ? (
        <View style={{ width: gridW, alignSelf: 'center' }}>
          <InventoryGrid items={gridItems} width={gridWidth} />
          {gridItems.map((item, i) => fx.fxAt(`slot-${item.key}`, { style: slotStyle(i) }))}
        </View>
      ) : null}
      {/* The cart's "next" hint (flow fixes §9): tier 1's cost line under the stock while it's still a cart. */}
      {profile.shop.tier === 0 && nextTier ? <Text style={styles.muted}>{`Next: ${nextTier.title} · ${costLine(nextTier.cost)}`}</Text> : null}
      {/* Only the materials that sell (ore) show a sell row; meat, provisions and timber are spent, not sold. */}
      {(Object.keys(materials) as (keyof typeof materials)[]).map((id) => {
        const def = materials[id];
        const have = profile.materials[id] ?? 0;
        if (!def.sellPrice || have <= 0) return null;
        return (
          <View key={id} style={styles.row}>
            <GameIcon emoji={def.emoji} icon={def.icon} size={24} />
            <Text style={styles.muted}>{`${have} ${def.name}`}</Text>
            <Button
              small
              accessibilityLabel={`Sell all ${def.name}`}
              title={`Sell · ${def.sellPrice} gold each`}
              onPress={() => updateProfile((p) => sellMaterial(p, id, p.materials[id] ?? 0))}
            />
          </View>
        );
      })}
      <Text style={styles.muted}>{shopText.restockIn(roomsToRestock(profile))}</Text>

      {tip ? (
        <View style={styles.tipOverlay}>
          <Panel style={styles.tipCard}>
            {tip.kind === 'lockpick' ? (
              <>
                <Text style={styles.tipTitle}>Lockpick</Text>
                <Text style={styles.tipText}>Opens a side door in the dungeon without Cunning.</Text>
              </>
            ) : tip.kind === 'item' ? (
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
            ) : (
              (() => {
                const piece = profile.shop.gear.find((g) => g.uid === tip.uid);
                if (!piece) return null;
                const item = itemById[piece.itemId] as GearDef;
                const stats = Object.entries(item.stats).filter(([, v]) => v) as [StatKey | 'luck', number][];
                return (
                  <>
                    <Text style={styles.tipTitle}>{gearName(piece)}</Text>
                    <Text style={styles.tipText}>{`${rarityNames[piece.rarity]} · tier ${item.tier} ${item.slot}`}</Text>
                    <GearFamilyTags item={item} />
                    {stats.map(([key, value]) => (
                      <Text key={key} style={styles.tipText}>{`+${value} ${STAT_NAMES[key]}`}</Text>
                    ))}
                    {piece.affixes.map((a) => {
                      const def = affixById[a.id];
                      return <Text key={a.id} style={styles.tipText}>{`${def?.name ?? a.id}${a.value ? ` ${a.value}${def?.unit === 'pct' ? '%' : ''}` : ''}`}</Text>;
                    })}
                    {item.description ? <Text style={styles.tipText}>{item.description}</Text> : null}
                  </>
                );
              })()
            )}
            <Text style={styles.tipText}>{`${price} gold${owned !== undefined ? ` · you have ${owned}` : ''}${stockLeft === 0 ? ' · sold out' : ''}`}</Text>
            <Button small accessibilityLabel={`Buy ${buyLabel}`} title={shopText.buy} disabled={profile.gold < price || stockLeft === 0} onPress={buy} />
            <Button small title={shopText.close} onPress={() => setTip(null)} />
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
  renoRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  renoLines: { flex: 1, gap: 2 },
  renoTitle: { fontSize: 18 },
  dimmed: { opacity: 0.45 },
  renoFx: { position: 'absolute', left: '50%', top: 0 },
  fxFoot: { left: 0, top: 0 },
  priceRow: { flexDirection: 'row', justifyContent: 'center', gap: 8 },
  price: { fontSize: 12, color: ui.textMuted },
  bad: { color: ui.danger },
  tipOverlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  tipCard: { maxWidth: 320, gap: 6 },
  tipTitle: { fontSize: 22 },
  tipText: { fontSize: 16 },
});
