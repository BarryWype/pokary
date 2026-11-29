import { useState, type ReactElement } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions, type ImageSourcePropType } from 'react-native';

import { Button } from '@/components/Button';
import { GameIcon } from '@/components/GameIcon';
import { Panel } from '@/components/Panel';
import { Text } from '@/components/Text';
import { affixById } from '@/content/affixes';
import { gearRules, rarityNames } from '@/content/gear';
import { gearName, itemById } from '@/content/lookup';
import { equipGear, type GearSlot, type Profile } from '@/game/profile';
import type { GearDef, StatKey } from '@/game/types';
import { useGameStore } from '@/store/gameStore';
import { slotGrid, ui } from '@/theme';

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

const COLUMNS = 6;
/** The grid always shows three rows of cells; more items just add rows below. */
const ROWS = 3;
/** The gap between cells, as a share of a cell's width. */
const GAP_SHARE = 0.17;
const SIDE_PADDING = 8;

type CellProps = {
  size: number;
  emoji?: string;
  icon?: ImageSourcePropType;
  count?: number;
  /** A gear piece's rarity, as the colour of the cell's inner line. */
  rarity?: string;
  accessibilityLabel: string;
  onPress?: () => void;
};

/** One grid cell: a bevelled, softly lit socket, empty or holding an item. */
function Cell({ size, emoji, icon, count, rarity, accessibilityLabel, onPress }: CellProps) {
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={accessibilityLabel}
      disabled={!onPress}
      onPress={onPress}
      style={[styles.cell, { width: size, height: size }]}
    >
      <View style={[styles.innerLine, rarity ? { borderColor: rarity } : null]} pointerEvents="none" />
      {emoji ? <GameIcon emoji={emoji} icon={icon} size={Math.round(size * 0.62)} /> : null}
      {count !== undefined && count > 1 ? <Text style={styles.count}>{String(count)}</Text> : null}
    </Pressable>
  );
}

/** The guild's inventory, between runs: one bordered grid of every item; tap one for its tooltip. */
export default function Inventory() {
  const profile = useGameStore((s) => s.profile);
  const updateProfile = useGameStore((s) => s.updateProfile);
  const { width } = useWindowDimensions();
  const [tip, setTip] = useState<Tip | null>(null);
  const [equipUid, setEquipUid] = useState<string | null>(null);
  if (!profile) return null;
  // Six columns stretched across the whole screen width, the gaps a fixed share of a cell.
  const cell = Math.floor((width - 2 * SIDE_PADDING) / (COLUMNS + (COLUMNS - 1) * GAP_SHARE));
  const gap = Math.floor((width - 2 * SIDE_PADDING - COLUMNS * cell) / (COLUMNS - 1));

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

  /** The grid's cells: every item, then empty sockets padding out to whole rows (three rows at least). */
  const cells: { key: string; slot: ReactElement }[] = [
    ...profile.roster.gear.map((piece) => {
      const item = itemById[piece.itemId] as GearDef;
      return {
        key: piece.uid,
        slot: (
          <Cell
            emoji={item.emoji}
            icon={item.icon}
            rarity={piece.rarity === 'common' ? undefined : gearRules.colors[piece.rarity]}
            size={cell}
            accessibilityLabel={gearName(piece)}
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
            <Cell
              emoji={item.emoji}
              icon={item.icon}
              count={count}
              size={cell}
              accessibilityLabel={item.name}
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
        <Cell
          emoji="🗝️"
          count={profile.lockpicks}
          size={cell}
          accessibilityLabel="Lockpick"
          onPress={() => setTip({ kind: 'lockpick' })}
        />
      ),
    });
  }
  // Empty cells pad the grid out to whole rows — three rows of six on screen.
  const rows = Math.max(ROWS, Math.ceil(cells.length / COLUMNS));
  const total = rows * COLUMNS;
  while (cells.length < total) {
    cells.push({
      key: `empty-${cells.length}`,
      slot: <Cell size={cell} accessibilityLabel="Empty cell" />,
    });
  }

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.page}>
        <View style={[styles.grid, { gap }]}>{cells.map((c) => c.slot)}</View>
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
  screen: { flex: 1, backgroundColor: ui.background },
  page: { paddingHorizontal: SIDE_PADDING, paddingVertical: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundImage: slotGrid.fill,
    borderWidth: 2,
    borderTopColor: slotGrid.rimTop,
    borderLeftColor: slotGrid.rimLeft,
    borderRightColor: slotGrid.rimRight,
    borderBottomColor: slotGrid.rimBottom,
  },
  innerLine: { position: 'absolute', top: 2, left: 2, right: 2, bottom: 2, borderWidth: 1, borderColor: slotGrid.innerLine },
  count: {
    position: 'absolute',
    right: 5,
    bottom: 3,
    fontSize: 14,
    color: ui.text,
    textShadowColor: ui.outline,
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 0,
  },
  muted: { color: ui.textMuted, fontSize: 15 },
  tipOverlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  tipCard: { maxWidth: 340, gap: 6 },
  tipTitle: { fontSize: 22 },
  tipText: { fontSize: 16 },
  picker: { gap: 6, borderTopWidth: 1, borderColor: ui.textMuted, paddingTop: 6 },
});
