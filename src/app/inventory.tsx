import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';

import { Button } from '@/components/Button';
import { ItemSlot } from '@/components/ItemSlot';
import { Panel } from '@/components/Panel';
import { Text } from '@/components/Text';
import { affixById } from '@/content/affixes';
import { gearRules, rarityNames } from '@/content/gear';
import { gearName, itemById } from '@/content/lookup';
import { equipGear, type GearSlot, type Profile } from '@/game/profile';
import type { GearDef, StatKey } from '@/game/types';
import { useGameStore } from '@/store/gameStore';
import { colors } from '@/theme';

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

/** What the tooltip explains: a gear piece, a consumable, or a lockpick. */
type Tip = { kind: 'gear'; uid: string } | { kind: 'item'; itemId: string } | { kind: 'lockpick' };

/** Who wears a piece, if anyone. */
const wornBy = (profile: Profile, uid: string) => profile.roster.heroes.find((h) => Object.values(h.equipment).includes(uid));

/** The guild's inventory, between runs: a grid of every item; tap one for its tooltip. */
export default function Inventory() {
  const router = useRouter();
  const profile = useGameStore((s) => s.profile);
  const updateProfile = useGameStore((s) => s.updateProfile);
  const { width } = useWindowDimensions();
  const [tip, setTip] = useState<Tip | null>(null);
  const [equipUid, setEquipUid] = useState<string | null>(null);
  if (!profile) return null;
  // Four cells per row, with the page padding and the grid gaps taken off.
  const cell = Math.floor((width - 32 - 3 * 10) / 4);

  const gearCell = (piece: Profile['roster']['gear'][number]) => {
    const item = itemById[piece.itemId] as GearDef;
    const wearer = wornBy(profile, piece.uid);
    return (
      <View key={piece.uid} style={styles.cell}>
        <ItemSlot
          state="ready"
          emoji={item.emoji}
          icon={item.icon}
          frame={gearRules.colors[piece.rarity]}
          size={cell}
          accessibilityLabel={gearName(piece)}
          onPress={() => {
            setTip({ kind: 'gear', uid: piece.uid });
            setEquipUid(null);
          }}
        />
        {wearer ? <Text style={styles.cellNote}>{`Worn by ${wearer.name}`}</Text> : null}
      </View>
    );
  };

  const itemCell = (itemId: string, count: number) => {
    const item = itemById[itemId];
    return (
      <View key={itemId} style={styles.cell}>
        <ItemSlot
          state="ready"
          emoji={item.emoji}
          icon={item.icon}
          count={count}
          size={cell}
          accessibilityLabel={item.name}
          onPress={() => setTip({ kind: 'item', itemId })}
        />
      </View>
    );
  };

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
    const piece = profile.roster.gear.find((g) => g.uid === tip.uid);
    if (!piece) return null;
    const item = itemById[piece.itemId] as GearDef;
    const wearer = wornBy(profile, piece.uid);
    const stats = Object.entries(item.stats).filter(([, v]) => v) as [StatKey | 'luck', number][];
    return (
      <>
        <Text style={styles.tipTitle}>{gearName(piece)}</Text>
        <Text style={styles.tipText}>{`${rarityNames[piece.rarity]} · tier ${item.tier} ${item.slot}${wearer ? ` · worn by ${wearer.name}` : ''}`}</Text>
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

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.page}>
        <Panel>
          <Text style={styles.heading}>Gear</Text>
        <Text style={styles.muted}>Looted pieces land here after a run. Tap a piece for its stats; equip it from here or from a mercenary’s sheet.</Text>
        <View style={styles.grid}>{profile.roster.gear.map(gearCell)}</View>
      </Panel>

      <Panel>
        <Text style={styles.heading}>Consumables</Text>
        <View style={styles.grid}>
          {Object.entries(profile.consumables)
            .filter(([, count]) => count > 0)
            .map(([itemId, count]) => itemCell(itemId, count))}
          {profile.lockpicks > 0 ? (
            <View style={styles.cell}>
              <ItemSlot
                state="ready"
                emoji="🗝️"
                count={profile.lockpicks}
                size={cell}
                accessibilityLabel="Lockpick"
                onPress={() => setTip({ kind: 'lockpick' })}
              />
            </View>
          ) : null}
        </View>
        {Object.values(profile.consumables).every((count) => count <= 0) && profile.lockpicks <= 0 ? (
          <Text style={styles.muted}>None — buy some at the store.</Text>
        ) : null}
      </Panel>

        <Button title="Back" onPress={() => router.back()} />
      </ScrollView>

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
                {profile.roster.heroes.map((hero) => (
                  <Button
                    key={hero.id}
                    small
                    accessibilityLabel={`Equip on ${hero.name}`}
                    title={hero.name}
                    onPress={() => {
                      updateProfile((p) => equipGear(p, hero.id, (itemById[tipPiece.itemId] as GearDef).slot as GearSlot, tipPiece.uid));
                      setTip(null);
                      setEquipUid(null);
                    }}
                  />
                ))}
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
  screen: { flex: 1, backgroundColor: colors.parchment },
  page: { padding: 16, gap: 10 },
  heading: { fontSize: 22, marginBottom: 4 },
  muted: { color: colors.muted, fontSize: 15 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 8 },
  cell: { alignItems: 'center', gap: 2 },
  cellNote: { fontSize: 12, color: colors.muted, textAlign: 'center', width: 84 },
  tipOverlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  tipCard: { maxWidth: 340, gap: 6 },
  tipTitle: { fontSize: 22 },
  tipText: { fontSize: 16 },
  picker: { gap: 6, borderTopWidth: 1, borderColor: colors.muted, paddingTop: 6 },
});
