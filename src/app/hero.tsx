import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Button } from '@/components/Button';
import { GameIcon } from '@/components/GameIcon';
import { IconLabel } from '@/components/IconLabel';
import { ItemSlot } from '@/components/ItemSlot';
import { Panel } from '@/components/Panel';
import { Text } from '@/components/Text';
import { gearRules } from '@/content/gear';
import { heroClasses } from '@/content/heroes';
import { gearName, itemById } from '@/content/lookup';
import { specials } from '@/content/specials';
import { traitById } from '@/content/traits';
import { equipConsumable, equipGear, type GearSlot } from '@/game/profile';
import { hasPotionSlot, heroStats } from '@/game/team/team';
import type { GearDef } from '@/game/types';
import { useGameStore } from '@/store/gameStore';
import { ui } from '@/theme';

/** The slots shown on the sheet: the four gear slots plus the consumable ones. */
type SheetSlot = GearSlot | 'consumable' | 'potion';

const SLOT_NAMES: Record<SheetSlot, string> = {
  weapon: 'Weapon',
  armor: 'Armour',
  helmet: 'Helmet',
  offhand: 'Off-hand',
  consumable: 'Consumable',
  potion: 'Second potion',
};

/** Who wears a piece, if anyone. */
const wornBy = (profile: { roster: { heroes: { id: string; name: string; equipment: Record<string, string | null> }[] } }, uid: string) =>
  profile.roster.heroes.find((h) => Object.values(h.equipment).includes(uid));

export default function HeroSheet() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const profile = useGameStore((s) => s.profile);
  const updateProfile = useGameStore((s) => s.updateProfile);
  const [picker, setPicker] = useState<SheetSlot | null>(null);
  if (!profile || !id) return null;
  const hero = profile.roster.heroes.find((h) => h.id === id);
  if (!hero) return null;
  // The top arrows step through the roster's sheets.
  const index = profile.roster.heroes.findIndex((h) => h.id === hero.id);
  const prev = profile.roster.heroes[index - 1];
  const next = profile.roster.heroes[index + 1];
  const stats = heroStats(profile.roster, hero);
  const heroClass = heroClasses[hero.classId];
  const trait = traitById[hero.trait];
  const special = specials[hero.special];

  /** The pieces that can go in a gear slot: of that slot, in the stash or worn by this hero. */
  const gearChoices = (slot: GearSlot) =>
    profile.roster.gear.filter((piece) => {
      const item = itemById[piece.itemId] as GearDef;
      if (item.slot !== slot) return false;
      const wearer = wornBy(profile, piece.uid);
      return !wearer || wearer.id === hero.id;
    });
  /** The consumables that can go in a consumable slot: the hero's own, then the stock. */
  const consumableChoices = (slot: 'consumable' | 'potion') => [
    null,
    ...new Set([...(hero.equipment[slot] ? [hero.equipment[slot]!] : []), ...Object.keys(profile.consumables).filter((k) => profile.consumables[k] > 0)]),
  ];

  const equippedLabel = (slot: SheetSlot) => {
    const uid = hero.equipment[slot];
    if (!uid) return '—';
    if (slot === 'consumable' || slot === 'potion') return itemById[uid].name;
    const piece = profile.roster.gear.find((g) => g.uid === uid);
    return piece ? gearName(piece) : itemById[uid].name;
  };

  /** One doll cell of the equipment card: the slot socket, with its label under it (the PQ layout). */
  const dollSlot = (slot: SheetSlot) => {
    const uid = hero.equipment[slot];
    const isConsumable = slot === 'consumable' || slot === 'potion';
    // Gear slots hold a gear instance's uid; consumable slots hold the item id.
    const piece = !isConsumable && uid ? profile.roster.gear.find((g) => g.uid === uid) : null;
    const item = piece ? itemById[piece.itemId] : uid ? itemById[uid] : null;
    return (
      <View key={slot} style={styles.dollCell}>
        <ItemSlot
          state={uid ? (picker === slot ? 'selected' : 'ready') : 'empty'}
          emoji={item?.emoji}
          icon={item?.icon}
          frame={piece ? gearRules.colors[piece.rarity] : undefined}
          count={isConsumable && uid ? (profile.consumables[uid] ?? 0) + 1 : undefined}
          size={64}
          accessibilityLabel={`${SLOT_NAMES[slot]} slot`}
          onPress={() => setPicker(picker === slot ? null : slot)}
        />
        <Text style={styles.slotLabel}>{SLOT_NAMES[slot]}</Text>
      </View>
    );
  };

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <View style={styles.top}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Previous mercenary"
          disabled={!prev}
          onPress={() => prev && router.replace({ pathname: '/hero', params: { id: prev.id } })}
          style={[styles.arrow, !prev && styles.arrowOff]}
        >
          <GameIcon emoji="⬅️" size={22} />
        </Pressable>
        <GameIcon emoji={heroClass.emoji} icon={heroClass.icon} size={44} />
        <View style={styles.lines}>
          <Text style={styles.name}>{hero.name}</Text>
          <Text style={styles.sub}>{`${heroClass.name}, level ${hero.level}`}</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Next mercenary"
          disabled={!next}
          onPress={() => next && router.replace({ pathname: '/hero', params: { id: next.id } })}
          style={[styles.arrow, !next && styles.arrowOff]}
        >
          <GameIcon emoji="➡️" size={22} />
        </Pressable>
      </View>

      <Panel>
        <Text style={styles.heading}>Equipment</Text>
        <View style={styles.dollArea}>
          <View style={styles.dollRow}>
            <View style={styles.dollCell} />
            {dollSlot('helmet')}
            <View style={styles.dollCell} />
          </View>
          <View style={styles.dollRow}>
            {dollSlot('weapon')}
            {dollSlot('armor')}
            {dollSlot('offhand')}
          </View>
          <View style={styles.dollRow}>
            <View style={styles.dollCell} />
            {dollSlot('consumable')}
            {hasPotionSlot(hero) ? dollSlot('potion') : <View style={styles.dollCell} />}
          </View>
        </View>
        {picker ? (
          <View style={styles.picker}>
            <Text style={styles.muted}>{`Choose for ${SLOT_NAMES[picker].toLowerCase()}${hero.equipment[picker] ? ` — now ${equippedLabel(picker)}` : ''}:`}</Text>
            {picker === 'consumable' || picker === 'potion'
              ? consumableChoices(picker).map((choice) => (
                  <Button
                    key={choice ?? 'empty'}
                    small
                    emoji={choice ? itemById[choice].emoji : undefined}
                    icon={choice ? itemById[choice].icon : undefined}
                    title={choice ? itemById[choice].name : 'Empty the slot'}
                    onPress={() => {
                      updateProfile((p) => equipConsumable(p, hero.id, choice, picker));
                      setPicker(null);
                    }}
                  />
                ))
              : [
                  ...gearChoices(picker).map((piece) => (
                    <Button
                      key={piece.uid}
                      small
                      emoji={itemById[piece.itemId].emoji}
                      icon={itemById[piece.itemId].icon}
                      title={gearName(piece)}
                      onPress={() => {
                        updateProfile((p) => equipGear(p, hero.id, picker, piece.uid));
                        setPicker(null);
                      }}
                    />
                  )),
                  <Button key="empty" small title="Empty the slot" onPress={() => {
                    updateProfile((p) => equipGear(p, hero.id, picker, null));
                    setPicker(null);
                  }} />,
                ]}
          </View>
        ) : null}
      </Panel>

      <Panel>
        <Text style={styles.heading}>Abilities</Text>
        <Text style={styles.abilityKind}>Passive</Text>
        <Text style={styles.abilityName}>{trait?.name ?? '—'}</Text>
        <Text style={styles.muted}>{trait?.description ?? ''}</Text>
        <Text style={styles.abilityKind}>Active — tap it in a fight to use it</Text>
        <IconLabel emoji="✨" icon={special.icon} label={special.name} size={18} labelStyle={styles.abilityName} />
        <Text style={styles.muted}>{special.description}</Text>
      </Panel>

      <Panel>
        <Text style={styles.heading}>Stats</Text>
        <Text style={styles.statLine}>{`HP ${stats.hp} · Power ${stats.power} · Magic ${stats.magic} · Armour ${stats.armour} · Resistance ${stats.resistance}`}</Text>
        <Text style={styles.statLine}>{`Evasion ${stats.evasion} · Speed ${stats.speed} · Crit ${stats.crit} · Luck ${stats.luck}`}</Text>
      </Panel>

      <Button title="Inventory" emoji="🎒" onPress={() => router.push('/inventory')} />
      <Button title="Back" onPress={() => router.back()} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 10 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  arrow: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', backgroundColor: ui.surfaceRaised, borderWidth: 2, borderColor: ui.outline },
  arrowOff: { opacity: 0.35 },
  lines: { flex: 1 },
  name: { fontSize: 30 },
  sub: { fontSize: 18, color: ui.textMuted },
  heading: { fontSize: 24, marginBottom: 4 },
  abilityKind: { fontSize: 16, color: ui.keyword, marginTop: 6 },
  abilityName: { fontSize: 20 },
  muted: { color: ui.textMuted, fontSize: 16 },
  statLine: { fontSize: 20 },
  dollArea: { alignItems: 'center', gap: 8, marginVertical: 6 },
  dollRow: { flexDirection: 'row', gap: 12 },
  dollCell: { alignItems: 'center', gap: 2, width: 72 },
  slotLabel: { fontSize: 13, color: ui.textMuted, textAlign: 'center' },
  picker: { gap: 6, marginTop: 8, borderTopWidth: 1, borderColor: ui.textMuted, paddingTop: 8 },
});
