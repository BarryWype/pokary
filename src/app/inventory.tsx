import { useRouter } from 'expo-router';
import { useState, type ReactElement } from 'react';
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
import { colors, ui } from '@/theme';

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

/** The guild's inventory, between runs: one bordered grid of every item; tap one for its tooltip. */
export default function Inventory() {
  const router = useRouter();
  const profile = useGameStore((s) => s.profile);
  const updateProfile = useGameStore((s) => s.updateProfile);
  const { width } = useWindowDimensions();
  const [tip, setTip] = useState<Tip | null>(null);
  const [equipUid, setEquipUid] = useState<string | null>(null);
  if (!profile) return null;
  // Up to six columns filling the width (a little padding left and right);
  // the dark background shows through the 2px gaps as grid lines. Empty
  // sockets pad the grid out to whole rows, at least three of them.
  const cell = Math.floor((width - 2 * 12 - 5 * 2) / 6);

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

  /** The grid's cells: every item, then empty sockets padding out to whole rows (at least 3 rows). */
  const cells: { key: string; slot: ReactElement }[] = [
    ...profile.roster.gear.map((piece) => {
      const item = itemById[piece.itemId] as GearDef;
      return {
        key: piece.uid,
        slot: (
          <ItemSlot
            state="ready"
            emoji={item.emoji}
            icon={item.icon}
            frame={gearRules.colors[piece.rarity]}
            size={cell}
            accessibilityLabel={gearName(piece)}
            style={styles.cellBg}
            onPress={() => {
              setTip({ kind: 'gear', uid: piece.uid });
              setEquipUid(null);
            }}
          />
        ),
      };
    }),
    ...Object.entries(profile.consumables)
      .filter(([, count]) => count > 0)
      .map(([itemId, count]) => {
        const item = itemById[itemId];
        return {
          key: itemId,
          slot: (
            <ItemSlot
              state="ready"
              emoji={item.emoji}
              icon={item.icon}
              count={count}
              size={cell}
              accessibilityLabel={item.name}
              style={styles.cellBg}
              onPress={() => setTip({ kind: 'item', itemId })}
            />
          ),
        };
      }),
  ];
  if (profile.lockpicks > 0) {
    cells.push({
      key: 'lockpick',
      slot: (
        <ItemSlot
          state="ready"
          emoji="🗝️"
          count={profile.lockpicks}
          size={cell}
          accessibilityLabel="Lockpick"
          style={styles.cellBg}
          onPress={() => setTip({ kind: 'lockpick' })}
        />
      ),
    });
  }
  const total = Math.max(3 * 6, Math.ceil(cells.length / 6) * 6);
  while (cells.length < total) {
    cells.push({ key: `empty-${cells.length}`, slot: <ItemSlot state="empty" size={cell} accessibilityLabel="Empty cell" style={styles.cellBg} /> });
  }

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.page}>
        <View style={styles.grid}>{cells.map((c) => c.slot)}</View>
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
  screen: { flex: 1, backgroundColor: ui.woodDeep },
  page: { paddingHorizontal: 12, paddingVertical: 16, gap: 10 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 2 },
  /** Cells sit a shade lighter than the screen, so every cell — empty included — reads against the grid lines. */
  cellBg: { backgroundColor: ui.woodDark },
  muted: { color: colors.muted, fontSize: 15 },
  tipOverlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  tipCard: { maxWidth: 340, gap: 6 },
  tipTitle: { fontSize: 22 },
  tipText: { fontSize: 16 },
  picker: { gap: 6, borderTopWidth: 1, borderColor: colors.muted, paddingTop: 6 },
});
