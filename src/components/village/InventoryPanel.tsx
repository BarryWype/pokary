import { useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';

import { Button } from '@/components/Button';
import { FamilyChanges, GearFamilyTags, gridTagsOf } from '@/components/FamilyTags';
import { InventoryGrid, type GridItem } from '@/components/InventoryGrid';
import { Panel } from '@/components/Panel';
import { Text } from '@/components/Text';
import { affixById } from '@/content/affixes';
import { gearRules, rarityNames } from '@/content/gear';
import { gearName, itemById } from '@/content/lookup';
import { materialById, type MaterialId } from '@/content/materials';
import { wornBy } from '@/game/equipment/bag';
import { equipFamilyChanges, previewHeroIds } from '@/game/families/families';
import { equipGear, type GearSlot } from '@/game/profile';
import type { GearDef, StatKey } from '@/game/types';
import { useGameStore } from '@/store/gameStore';
import { ui } from '@/theme';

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

/** What the tooltip explains: a gear piece, a consumable, a material, or a lockpick. */
type Tip = { kind: 'gear'; uid: string } | { kind: 'item'; itemId: string } | { kind: 'material'; materialId: MaterialId } | { kind: 'lockpick' };

const SIDE_PADDING = 8;

/**
 * The guild's inventory: one bordered grid of every item; tap one for its
 * tooltip. Lives in the hall's lower panel and on the `/inventory` route.
 */
export function InventoryPanel() {
  const profile = useGameStore((s) => s.profile);
  const updateProfile = useGameStore((s) => s.updateProfile);
  const win = useWindowDimensions();
  // The panel measures its width; the grid fills it. Not its height: inside the hall's scroll the
  // panel is as tall as the grid, so sizing the grid from it would shrink the cells on every layout.
  const [box, setBox] = useState({ width: 0, height: 0 });
  const [tip, setTip] = useState<Tip | null>(null);
  const [equipUid, setEquipUid] = useState<string | null>(null);
  if (!profile) return null;
  const width = box.width > 0 ? box.width : win.width;

  /** The tooltip's body: what the tapped item is and does. */
  const tipBody = () => {
    if (!tip) return null;
    if (tip.kind === 'lockpick') {
      return (
        <>
          <Text style={styles.tipTitle}>Lockpick</Text>
          <Text style={styles.tipText}>Opens a locked side door on the map without needing Cunning. Bought at the store.</Text>
        </>
      );
    }
    if (tip.kind === 'item') {
      const item = itemById[tip.itemId];
      return (
        <>
          <Text style={styles.tipTitle}>{`${item.name} ×${profile.consumables[tip.itemId] ?? 0}`}</Text>
          <Text style={styles.tipText}>{item.description ?? ''}</Text>
          <Text style={styles.tipText}>Equip it to a mercenary from their sheet.</Text>
        </>
      );
    }
    if (tip.kind === 'material') {
      const material = materialById[tip.materialId];
      return (
        <>
          <Text style={styles.tipTitle}>{`${material.name} ×${(profile.materials as Record<string, number>)[tip.materialId] ?? 0}`}</Text>
          <Text style={styles.tipText}>
            {material.sellPrice !== undefined
              ? `Not a consumable — sell it at the store for ${material.sellPrice} gold a piece.`
              : tip.materialId === 'provisions'
                ? 'Food for the road. Odda takes these for her larder, and her kitchen heals with them.'
                : 'Building stuff. Tamsin wants this for the workshop.'}
          </Text>
        </>
      );
    }
    const piece = profile.roster.gear.find((g) => g.uid === tip.uid);
    if (!piece) return null;
    const item = itemById[piece.itemId] as GearDef;
    const wearer = wornBy(profile, piece.uid);
    const stats = Object.entries(item.stats).filter(([, v]) => v) as [StatKey | 'luck', number][];
    return (
      <>
        <Text style={styles.tipTitle}>{gearName(piece)}</Text>
        <Text style={styles.tipText}>{`${rarityNames[piece.rarity]} · tier ${item.tier} ${item.slot}${wearer ? ` · worn by ${wearer.name}` : ''}`}</Text>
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
  };

  const tipPiece = tip?.kind === 'gear' ? profile.roster.gear.find((g) => g.uid === tip.uid) : null;
  const tipWearer = tipPiece ? wornBy(profile, tipPiece.uid) : null;

  /** The grid's items: every piece, the consumable stock, the banked materials, the lockpicks. */
  const items: GridItem[] = [
    ...profile.roster.gear.map((piece) => {
      const item = itemById[piece.itemId] as GearDef;
      return {
        key: piece.uid,
        emoji: item.emoji,
        icon: item.icon,
        rarity: piece.rarity === 'common' ? undefined : gearRules.colors[piece.rarity],
        tags: gridTagsOf(item),
        accessibilityLabel: gearName(piece),
        onPress: () => {
          setTip({ kind: 'gear', uid: piece.uid });
          setEquipUid(null);
        },
      };
    }),
    ...Object.entries(profile.consumables)
      .filter(([, count]) => count > 0)
      .map(([itemId, count]) => {
        const item = itemById[itemId];
        return { key: itemId, emoji: item.emoji, icon: item.icon, count, accessibilityLabel: item.name, onPress: () => setTip({ kind: 'item', itemId }) };
      }),
    ...Object.entries(profile.materials)
      .filter(([, count]) => count > 0)
      .map(([id, count]) => {
        const materialId = id as MaterialId;
        const material = materialById[materialId];
        return { key: `mat|${materialId}`, emoji: material.emoji, icon: material.icon, count, accessibilityLabel: material.name, onPress: () => setTip({ kind: 'material', materialId }) };
      }),
    ...(profile.lockpicks > 0
      ? [{ key: 'lockpick', emoji: '🗝️', count: profile.lockpicks, accessibilityLabel: 'Lockpick', onPress: () => setTip({ kind: 'lockpick' }) }]
      : []),
  ];

  return (
    <View style={styles.panel} onLayout={(e) => setBox(e.nativeEvent.layout)}>
      <InventoryGrid items={items} width={width - 2 * SIDE_PADDING} />

      {tip ? (
        <View style={styles.tipOverlay}>
          <Panel style={styles.tipCard}>
            {tipBody()}
            {tipPiece ? (
              tipWearer ? (
                <Button
                  small
                  title="Unequip"
                  onPress={() => {
                    updateProfile((p) => equipGear(p, tipWearer.id, (itemById[tipPiece.itemId] as GearDef).slot as GearSlot, null));
                    setTip(null);
                  }}
                />
              ) : (
                <Button
                  small
                  accessibilityLabel={`Equip ${gearName(tipPiece)}`}
                  title="Equip"
                  onPress={() => setEquipUid(equipUid === tipPiece.uid ? null : tipPiece.uid)}
                />
              )
            ) : null}
            {tipPiece && equipUid === tipPiece.uid ? (
              <View style={styles.picker}>
                <Text style={styles.muted}>Hand it to:</Text>
                {profile.roster.heroes.map((hero) => {
                  const slot = (itemById[tipPiece.itemId] as GearDef).slot as GearSlot;
                  // What handing it over does to the family levels: the squad's when they're in it, else their own.
                  const { heroIds, inSquad } = previewHeroIds(profile.squad, hero.id);
                  const changes = equipFamilyChanges(profile.roster, equipGear(profile, hero.id, slot, tipPiece.uid).roster, heroIds);
                  return (
                    <View key={hero.id} style={styles.pick}>
                      <Button
                        small
                        accessibilityLabel={`Equip on ${hero.name}`}
                        title={hero.name}
                        onPress={() => {
                          updateProfile((p) => equipGear(p, hero.id, slot, tipPiece.uid));
                          setTip(null);
                          setEquipUid(null);
                        }}
                      />
                      <FamilyChanges changes={changes} who={inSquad ? 'Squad' : hero.name} />
                    </View>
                  );
                })}
              </View>
            ) : null}
            <Button small title="Close" onPress={() => { setTip(null); setEquipUid(null); }} />
          </Panel>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { flex: 1 },
  muted: { color: ui.textMuted, fontSize: 15 },
  tipOverlay: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  tipCard: { maxWidth: 340, gap: 6 },
  tipTitle: { fontSize: 22 },
  tipText: { fontSize: 16 },
  pick: { gap: 3 },
  picker: { gap: 6, borderTopWidth: 1, borderColor: ui.textMuted, paddingTop: 6 },
});
