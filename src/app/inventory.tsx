import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { Button } from '@/components/Button';
import { IconLabel } from '@/components/IconLabel';
import { Panel } from '@/components/Panel';
import { Text } from '@/components/Text';
import { rarityNames } from '@/content/gear';
import { gearName, itemById } from '@/content/lookup';
import { equipGear, type GearSlot, type Profile } from '@/game/profile';
import type { GearDef } from '@/game/types';
import { useGameStore } from '@/store/gameStore';
import { colors } from '@/theme';

/** Who wears a piece, if anyone. */
const wornBy = (profile: Profile, uid: string) => profile.roster.heroes.find((h) => Object.values(h.equipment).includes(uid));

/** The guild's inventory, between runs: every looted piece, the consumable stock, lockpicks. */
export default function Inventory() {
  const router = useRouter();
  const profile = useGameStore((s) => s.profile);
  const updateProfile = useGameStore((s) => s.updateProfile);
  const [equipUid, setEquipUid] = useState<string | null>(null);
  if (!profile) return null;

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <Panel>
        <Text style={styles.heading}>Gear</Text>
        <Text style={styles.muted}>Looted pieces land here after a run; equip them from here or from a mercenary’s sheet.</Text>
        {profile.roster.gear.map((piece) => {
          const item = itemById[piece.itemId] as GearDef;
          const wearer = wornBy(profile, piece.uid);
          const slot = item.slot as GearSlot;
          return (
            <View key={piece.uid} style={styles.gearRow}>
              <IconLabel emoji={item.emoji} icon={item.icon} label={`${gearName(piece)} (${rarityNames[piece.rarity]})`} size={20} labelStyle={styles.gearName} />
              <View style={styles.gearActions}>
                <Text style={styles.muted}>{wearer ? `Worn by ${wearer.name}` : 'In the stash'}</Text>
                {wearer ? (
                  <Button small title="Unequip" onPress={() => updateProfile((p) => equipGear(p, wearer.id, slot, null))} />
                ) : (
                  <Button small accessibilityLabel={`Equip ${gearName(piece)}`} title="Equip" onPress={() => setEquipUid(equipUid === piece.uid ? null : piece.uid)} />
                )}
              </View>
              {equipUid === piece.uid ? (
                <View style={styles.picker}>
                  <Text style={styles.muted}>Hand it to:</Text>
                  {profile.roster.heroes.map((hero) => (
                    <Button
                      key={hero.id}
                      small
                      accessibilityLabel={`Equip on ${hero.name}`}
                      title={hero.name}
                      onPress={() => {
                        updateProfile((p) => equipGear(p, hero.id, slot, piece.uid));
                        setEquipUid(null);
                      }}
                    />
                  ))}
                </View>
              ) : null}
            </View>
          );
        })}
      </Panel>

      <Panel>
        <Text style={styles.heading}>Consumables</Text>
        {Object.entries(profile.consumables)
          .filter(([, count]) => count > 0)
          .map(([itemId, count]) => (
            <IconLabel key={itemId} emoji={itemById[itemId].emoji} icon={itemById[itemId].icon} label={`${count} ${itemById[itemId].name}`} size={20} />
          ))}
        {Object.values(profile.consumables).every((count) => count <= 0) ? <Text style={styles.muted}>None — buy some at the store.</Text> : null}
        {profile.lockpicks > 0 ? <IconLabel emoji="🗝️" label={`${profile.lockpicks} lockpicks`} size={20} /> : null}
      </Panel>

      <Button title="Back" onPress={() => router.back()} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 10 },
  heading: { fontSize: 20, marginBottom: 4 },
  muted: { color: colors.muted, fontSize: 14 },
  gearRow: { gap: 2, marginTop: 6 },
  gearName: { fontSize: 15 },
  gearActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  picker: { gap: 6, marginTop: 6, borderTopWidth: 1, borderColor: colors.muted, paddingTop: 6 },
});
