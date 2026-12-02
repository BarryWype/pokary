import * as Haptics from 'expo-haptics';
import { useLocalSearchParams, usePreventRemove, useRouter } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, View, useWindowDimensions, type LayoutChangeEvent, type ScrollViewInstance } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BronzeFrame } from '@/components/BronzeFrame';
import { Button } from '@/components/Button';
import { Dialog } from '@/components/Dialog';
import { FamilyBonuses } from '@/components/FamilyBonuses';
import { FamilyChanges, gridTagsOf } from '@/components/FamilyTags';
import { PixelFx } from '@/components/fx/PixelFx';
import { useFxQueue } from '@/components/fx/useFxQueue';
import { useScreenFocused } from '@/components/fx/useScreenFocused';
import { GameIcon } from '@/components/GameIcon';
import { HpBar } from '@/components/HpBar';
import { IconLabel } from '@/components/IconLabel';
import { InventoryGrid } from '@/components/InventoryGrid';
import { Panel } from '@/components/Panel';
import { Text } from '@/components/Text';
import { familyById } from '@/content/families';
import { fightFx, guildFx } from '@/content/fx';
import { gearRules, rarityNames } from '@/content/gear';
import { heroClasses, xpToNextLevel } from '@/content/heroes';
import { gearName, itemById } from '@/content/lookup';
import { specials } from '@/content/specials';
import { traitById } from '@/content/traits';
import { slotNames } from '@/content/ui';
import { equipFromBag, heroBag, slotFit, unequip, type BagEntry, type SheetSlot } from '@/game/equipment/bag';
import { equipFamilyChanges, familyChangeKind, gearFamilyTags, previewHeroIds, type FamilyChange } from '@/game/families/families';
import { actionTime } from '@/game/fight/speed';
import { gearStats } from '@/game/gear/stats';
import { dismissHero, type Profile } from '@/game/profile';
import { carriedHp, healCost, healHero, healHeroProvisions, healHeroProvisionsCost, woundsOf } from '@/game/taverns/heal';
import { hasPotionSlot, heroStats } from '@/game/team/team';
import type { GearDef, GearInstance, HeroState } from '@/game/types';
import { useGameStore } from '@/store/gameStore';
import { bronze, sheet, ui } from '@/theme';

const EASE = Easing.bezier(0.3, 0.8, 0.3, 1);
const DURATION = 350;
const FLASH_MS = 450;
/** The drawer's share of the screen height. */
const DRAWER_SHARE = 0.48;
const SIDE = 16;
const SLOT = 62;
/** A doll cell: the slot, its label under it. */
const CELL_HEIGHT = SLOT + 20;

/** The sheet's stat summary of gear: damage, defence, speed, HP. */
type Summary = { dmg: number; def: number; spd: number; hp: number };
const SUMMARY_LABELS: [keyof Summary, string][] = [
  ['dmg', 'Dmg'],
  ['def', 'Def'],
  ['spd', 'Spd'],
  ['hp', 'HP'],
];

function summaryOf(pieces: GearInstance[]): Summary {
  const sum = { dmg: 0, def: 0, spd: 0, hp: 0 };
  for (const piece of pieces) {
    const s = gearStats(piece);
    sum.dmg += (s.power ?? 0) + (s.magic ?? 0);
    sum.def += (s.armour ?? 0) + (s.resistance ?? 0);
    sum.spd += s.speed ?? 0;
    sum.hp += s.hp ?? 0;
  }
  return { dmg: Math.round(sum.dmg), def: Math.round(sum.def), spd: Math.round(sum.spd), hp: Math.round(sum.hp) };
}

const isConsumableSlot = (slot: SheetSlot) => slot === 'consumable' || slot === 'potion';
const entryKey = (entry: BagEntry) => (entry.kind === 'gear' ? entry.uid : entry.kind === 'consumable' ? `c:${entry.itemId}` : 'lockpick');

/** What the compare bar and the doll show of a bag entry. */
type Look = { emoji: string; icon?: GearDef['icon']; name: string; color: string; type: string; summary?: Summary; text?: string; piece?: GearInstance };

function lookOf(profile: Profile, entry: BagEntry): Look | null {
  if (entry.kind === 'lockpick') return { emoji: '🗝️', name: 'Lockpick', color: sheet.rarityText.common, type: 'Tool', text: 'Opens a locked side door on the map.' };
  if (entry.kind === 'consumable') {
    const item = itemById[entry.itemId];
    return { emoji: item.emoji, icon: item.icon, name: item.name, color: sheet.rarityText.common, type: 'Consumable', text: item.description };
  }
  const piece = profile.roster.gear.find((g) => g.uid === entry.uid);
  if (!piece) return null;
  const item = itemById[piece.itemId] as GearDef;
  return {
    emoji: item.emoji,
    icon: item.icon,
    name: gearName(piece),
    color: sheet.rarityText[piece.rarity],
    type: `${rarityNames[piece.rarity]} ${slotNames[item.slot].toLowerCase()}`,
    summary: summaryOf([piece]),
    piece,
  };
}

/** The hero's family tags, in the squad bonuses' card, with where they come from: the class, then each worn piece. */
function FamilyTags({ profile, hero }: { profile: Profile; hero: HeroState }) {
  const heroClass = heroClasses[hero.classId];
  const sources = [
    { key: 'class', emoji: heroClass.emoji, icon: heroClass.icon, name: heroClass.name, tags: [{ family: heroClass.familyTag, count: 1 }] },
    ...(['helmet', 'weapon', 'armor', 'offhand'] as const).flatMap((slot) => {
      const piece = profile.roster.gear.find((g) => g.uid === hero.equipment[slot]);
      if (!piece) return [];
      const item = itemById[piece.itemId] as GearDef;
      const tags = gearFamilyTags(item);
      return tags.length > 0 ? [{ key: piece.uid, emoji: item.emoji, icon: item.icon, name: gearName(piece), tags }] : [];
    }),
  ];
  return (
    <FamilyBonuses roster={profile.roster} heroIds={[hero.id]} title="Family tags" who="This hero" frameKey={`${hero.id}|families`} testID="hero-families">
      {sources.map((source) => (
        <View key={source.key} style={styles.tagSource}>
          <GameIcon emoji={source.emoji} icon={source.icon} size={22} />
          <Text style={styles.tagSourceName} numberOfLines={1}>
            {source.name}
          </Text>
          <View style={styles.tagList}>
            {source.tags.map((tag) => (
              <IconLabel
                key={tag.family}
                emoji={familyById[tag.family].emoji}
                icon={familyById[tag.family].icon}
                label={tag.count > 1 ? `${familyById[tag.family].name} ×${tag.count}` : familyById[tag.family].name}
                size={18}
                labelStyle={styles.tagName}
              />
            ))}
          </View>
        </View>
      ))}
    </FamilyBonuses>
  );
}

/** The entry a hero wears in a slot, if any. */
function wornEntry(hero: HeroState, slot: SheetSlot): BagEntry | null {
  const id = hero.equipment[slot];
  if (!id) return null;
  return isConsumableSlot(slot) ? { kind: 'consumable', itemId: id } : { kind: 'gear', uid: id };
}

/** A row of stats; against `base`, each with its change, green when better and red when worse. */
function StatLine({ summary, base, muted, heroSpeed }: { summary: Summary; base?: Summary; muted?: boolean; heroSpeed?: number }) {
  const shown = SUMMARY_LABELS.filter(([key]) => summary[key] !== 0 || (base && base[key] !== 0));
  return (
    <View style={styles.statLine}>
      {shown.map(([key, label]) => {
        const delta = base ? summary[key] - base[key] : 0;
        // Speed also reads as action time: "+1 Spd (-0.2 s)".
        const dSec = key === 'spd' && delta !== 0 && heroSpeed !== undefined ? actionTime(heroSpeed, 'hero') - actionTime(heroSpeed + delta, 'hero') : 0;
        return (
          <View key={key} style={styles.stat}>
            <Text style={[styles.statText, muted && styles.secondary]}>{`${label} ${summary[key]}`}</Text>
            {delta !== 0 ? (
              <Text style={[styles.statText, { color: delta > 0 ? sheet.better : sheet.worse }]}>
                {delta > 0 ? `▲+${delta}` : `▼${delta}`}
                {dSec !== 0 ? ` (${dSec > 0 ? '-' : '+'}${Math.abs(dSec).toFixed(1)} s)` : ''}
              </Text>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

type DollSlotProps = {
  heroId: string;
  slot: SheetSlot;
  look: Look | null;
  count?: number;
  active: boolean;
  dimmed: boolean;
  /** A fitting pick, shown faintly in the slot until it's equipped. */
  preview: Look | null;
  /** Bumped on each equip into this slot, to flash it. */
  flash: number;
  /** A healing potion sits in it: a live flask in place of the icon. */
  potion: boolean;
  /** The effect playing over the slot (a burst as something is equipped into it). */
  fx: ReactNode;
  reduceMotion: boolean;
  onPress: () => void;
};

/** One slot of the paper doll: its socket, framed in bronze when filled, with its label under it. */
function DollSlot({ heroId, slot, look, count, active, dimmed, preview, flash, potion, fx, reduceMotion, onPress }: DollSlotProps) {
  const bob = useSharedValue(0);
  const glow = useSharedValue(0);

  useEffect(() => {
    if (!preview || reduceMotion) return;
    bob.value = withRepeat(withSequence(withTiming(-2, { duration: 500 }), withTiming(0, { duration: 500 })), -1);
    return () => {
      cancelAnimation(bob);
      bob.value = 0;
    };
  }, [preview, reduceMotion, bob]);

  useEffect(() => {
    if (flash === 0 || reduceMotion) return;
    glow.value = withSequence(withTiming(1, { duration: 0 }), withTiming(0, { duration: FLASH_MS, easing: EASE }));
  }, [flash, reduceMotion, glow]);

  const bobStyle = useAnimatedStyle(() => ({ transform: [{ translateY: bob.value }] }));
  const flashStyle = useAnimatedStyle(() => ({ transform: [{ scale: 1 + 0.15 * glow.value }] }));
  const flashLight = useAnimatedStyle(() => ({ opacity: 0.6 * glow.value }));

  const shown = preview ?? look;
  const socket = (
    <Animated.View style={[styles.slot, !look && styles.slotEmpty, active && styles.slotActive, flashStyle]}>
      {potion && !preview ? (
        <PixelFx name={guildFx.potion} mode="loop" style={styles.slotFxFoot} />
      ) : shown ? (
        <Animated.View style={[preview ? styles.previewIcon : null, preview ? bobStyle : null]}>
          <GameIcon emoji={shown.emoji} icon={shown.icon} size={38} />
        </Animated.View>
      ) : null}
      {count !== undefined && !preview ? <Text style={styles.slotCount}>{String(count)}</Text> : null}
      <Animated.View pointerEvents="none" style={[styles.flashLight, flashLight]} />
    </Animated.View>
  );
  return (
    <View style={[styles.dollCell, dimmed && styles.dimmed]}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${slotNames[slot]} slot`} accessibilityState={{ selected: active }} onPress={onPress}>
        {look ? (
          <BronzeFrame size="small" frameKey={`${heroId}|${slot}`}>
            {socket}
          </BronzeFrame>
        ) : (
          socket
        )}
        {fx ? (
          <View pointerEvents="none" style={styles.slotFx}>
            {fx}
          </View>
        ) : null}
      </Pressable>
      <Text style={[styles.slotLabel, active && styles.slotLabelActive]} numberOfLines={1}>
        {slotNames[slot]}
      </Text>
    </View>
  );
}

export default function HeroSheet() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const profile = useGameStore((s) => s.profile);
  const updateProfile = useGameStore((s) => s.updateProfile);
  const [active, setActive] = useState<SheetSlot | null>(null);
  /** The drawer's slot, kept while it slides away. */
  const [drawerSlot, setDrawerSlot] = useState<SheetSlot | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [flash, setFlash] = useState<{ slot: SheetSlot; n: number } | null>(null);
  const [headerHeight, setHeaderHeight] = useState(0);
  const [kicking, setKicking] = useState(false);
  const scroll = useRef<ScrollViewInstance>(null);
  const progress = useSharedValue(0);
  const fx = useFxQueue();
  const focused = useScreenFocused();

  useEffect(() => {
    progress.value = reduceMotion ? (active ? 1 : 0) : withTiming(active ? 1 : 0, { duration: DURATION, easing: EASE });
  }, [active, reduceMotion, progress]);
  // The equipment card goes back to the top above the drawer.
  useEffect(() => {
    if (active) scroll.current?.scrollTo({ y: 0, animated: !reduceMotion });
  }, [active, reduceMotion]);

  const close = () => {
    setActive(null);
    setSelected(null);
  };
  // Back (the button, the gesture) closes the drawer before it leaves the sheet.
  usePreventRemove(active !== null, close);

  const headerStyle = useAnimatedStyle(() => ({ opacity: interpolate(progress.value, [0, 0.7], [1, 0], 'clamp') }));
  const bodyStyle = useAnimatedStyle(() => ({ transform: [{ translateY: -headerHeight * progress.value }] }));
  const drawerHeight = height * DRAWER_SHARE;
  const drawerStyle = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - progress.value) * 1.05 * drawerHeight }] }));

  if (!profile || !id) return null;
  const hero = profile.roster.heroes.find((h) => h.id === id);
  if (!hero) return null;
  const index = profile.roster.heroes.findIndex((h) => h.id === hero.id);
  const next = profile.roster.heroes[index + 1];
  const stats = heroStats(profile.roster, hero);
  const heroClass = heroClasses[hero.classId];
  const trait = traitById[hero.trait];
  const special = specials[hero.special];
  const xpShare = Math.min(1, hero.xp / xpToNextLevel(hero.level));

  const worn = (slot: SheetSlot) => {
    const entry = wornEntry(hero, slot);
    return entry ? lookOf(profile, entry) : null;
  };
  const wornGear = (['helmet', 'weapon', 'armor', 'offhand'] as const)
    .map((slot) => profile.roster.gear.find((g) => g.uid === hero.equipment[slot]))
    .filter((g): g is GearInstance => !!g);

  const bag = heroBag(profile, hero.id);
  const selectedEntry = bag.find((e) => entryKey(e) === selected) ?? null;
  const selectedFit = drawerSlot && selectedEntry ? slotFit(profile, hero.id, drawerSlot, selectedEntry) : null;
  const selectedLook = selectedEntry ? lookOf(profile, selectedEntry) : null;

  const openSlot = (slot: SheetSlot) => {
    if (active === slot) return close();
    setActive(slot);
    setDrawerSlot(slot);
    setSelected(null);
  };

  const equip = (entry: BagEntry) => {
    if (!active || slotFit(profile, hero.id, active, entry) !== null) return;
    updateProfile((p) => equipFromBag(p, hero.id, active, entry));
    setSelected(null);
    setFlash((f) => ({ slot: active, n: (f?.n ?? 0) + 1 }));
    fx.play(`s${active}`, guildFx.equip);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  };

  const tapEntry = (entry: BagEntry) => {
    if (selected === entryKey(entry)) equip(entry);
    else setSelected(entryKey(entry));
  };

  const dollSlot = (slot: SheetSlot) => {
    const uid = hero.equipment[slot];
    const preview = active === slot && selectedEntry && selectedFit === null ? selectedLook : null;
    return (
      <DollSlot
        key={slot}
        heroId={hero.id}
        slot={slot}
        look={worn(slot)}
        count={isConsumableSlot(slot) && uid ? (profile.consumables[uid] ?? 0) + 1 : undefined}
        active={active === slot}
        dimmed={active !== null && active !== slot}
        preview={preview}
        flash={flash?.slot === slot ? flash.n : 0}
        potion={focused && isConsumableSlot(slot) && !!uid && 'heal' in itemById[uid] && !!itemById[uid].heal}
        fx={fx.fxAt(`s${slot}`, { style: styles.slotBurst })}
        reduceMotion={reduceMotion}
        onPress={() => openSlot(slot)}
      />
    );
  };
  const blank = <View style={styles.dollCell} />;
  const rowGap = active ? 4 : 10;

  // Family previews count the squad's tags when the hero is in it, else the hero's own.
  const preview = previewHeroIds(profile.squad, hero.id);
  /** What equipping a bag entry in the drawer's slot does to the family levels. */
  const familyChangesOf = (slot: SheetSlot, entry: BagEntry): FamilyChange[] =>
    entry.kind === 'gear' && slotFit(profile, hero.id, slot, entry) === null
      ? equipFamilyChanges(profile.roster, equipFromBag(profile, hero.id, slot, entry).roster, preview.heroIds)
      : [];

  const drawer = () => {
    if (!drawerSlot) return null;
    const selectedChanges = selectedEntry ? familyChangesOf(drawerSlot, selectedEntry) : [];
    const equipped = wornEntry(hero, drawerSlot);
    const equippedLook = equipped ? lookOf(profile, equipped) : null;
    const bar = selectedLook ?? equippedLook;
    return (
      <>
        <View style={styles.drawerTitleRow}>
          <Text style={styles.drawerTitle}>{slotNames[drawerSlot]}</Text>
          <BronzeFrame size="small" frameKey={`${hero.id}|close`}>
            <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={close} style={styles.closeButton}>
              <Text style={styles.closeText}>✕</Text>
            </Pressable>
          </BronzeFrame>
        </View>

        <View style={styles.compare}>
          <View style={styles.compareIcon}>{bar ? <GameIcon emoji={bar.emoji} icon={bar.icon} size={34} /> : null}</View>
          <View style={styles.compareBody}>
            {bar ? (
              <>
                <Text numberOfLines={1} style={[styles.compareName, { color: bar.color }]}>
                  {bar.name}
                  <Text style={styles.compareType}>{`  ${selectedLook ? bar.type : 'Equipped'}`}</Text>
                </Text>
                {bar.summary ? (
                  <StatLine
                    summary={bar.summary}
                    base={selectedLook && selectedFit === null && !isConsumableSlot(drawerSlot) ? (equippedLook?.summary ?? summaryOf([])) : undefined}
                    muted={!selectedLook}
                    heroSpeed={stats.speed}
                  />
                ) : (
                  <Text numberOfLines={1} style={[styles.statText, styles.secondary]}>{bar.text ?? ''}</Text>
                )}
                {selectedLook && selectedFit ? <Text style={styles.reason}>{selectedFit}</Text> : null}
              </>
            ) : (
              <Text style={[styles.statText, styles.secondary]}>Nothing equipped</Text>
            )}
          </View>
          {selectedEntry ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Equip"
              disabled={selectedFit !== null}
              onPress={() => equip(selectedEntry)}
              style={[styles.equipButton, selectedFit !== null && styles.equipOff]}
            >
              <Text style={styles.equipText}>Equip</Text>
            </Pressable>
          ) : null}
        </View>

        <FamilyChanges changes={selectedChanges} who={preview.inSquad ? 'Squad' : 'This hero'} />

        <ScrollView style={styles.drawerGrid}>
          <InventoryGrid
            width={width - 2 * SIDE}
            items={bag.map((entry) => {
              const look = lookOf(profile, entry)!;
              const kinds = familyChangesOf(drawerSlot, entry).map(familyChangeKind);
              const item = look.piece ? (itemById[look.piece.itemId] as GearDef) : null;
              return {
                key: entryKey(entry),
                emoji: look.emoji,
                icon: look.icon,
                count: entry.kind === 'consumable' ? profile.consumables[entry.itemId] : entry.kind === 'lockpick' ? profile.lockpicks : undefined,
                rarity: look.piece && look.piece.rarity !== 'common' ? gearRules.colors[look.piece.rarity] : undefined,
                accessibilityLabel: look.name,
                selected: selected === entryKey(entry),
                greyed: slotFit(profile, hero.id, drawerSlot, entry) !== null,
                tags: item ? gridTagsOf(item) : undefined,
                badge: kinds.includes('unlock') ? 'up' : kinds.includes('break') ? 'down' : undefined,
                onPress: () => tapEntry(entry),
              };
            })}
          />
        </ScrollView>

        <View style={[styles.footer, { paddingBottom: insets.bottom + 8 }]}>
          <Text style={[styles.hint, styles.secondary]}>Tap an item to compare, tap again to equip</Text>
          {equipped ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Unequip"
              onPress={() => {
                updateProfile((p) => unequip(p, hero.id, drawerSlot));
                setSelected(null);
              }}
            >
              <Text style={styles.unequip}>Unequip</Text>
            </Pressable>
          ) : null}
        </View>
      </>
    );
  };

  return (
    <View style={styles.screen}>
      <Animated.View
        style={[styles.header, { paddingTop: insets.top + 8 }, headerStyle]}
        pointerEvents={active ? 'none' : 'auto'}
        onLayout={(e: LayoutChangeEvent) => setHeaderHeight(e.nativeEvent.layout.height)}
      >
        <BronzeFrame size="small" frameKey={`${hero.id}|back`}>
          <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => router.back()} style={styles.headerButton}>
            <GameIcon emoji="⬅️" size={22} />
          </Pressable>
        </BronzeFrame>
        <View style={styles.lines}>
          <Text style={styles.name} numberOfLines={1}>{hero.name}</Text>
          <Text style={[styles.sub, styles.secondary]}>{`${heroClass.name}, level ${hero.level}`}</Text>
          <View style={styles.xpBar}>
            <View style={[styles.xpFill, { width: `${xpShare * 100}%` }]} />
          </View>
        </View>
        {next ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Next mercenary"
            onPress={() => router.replace({ pathname: '/hero', params: { id: next.id } })}
            style={styles.headerButton}
          >
            <GameIcon emoji="➡️" size={22} />
          </Pressable>
        ) : null}
      </Animated.View>

      <Animated.View style={[styles.body, bodyStyle]}>
        <ScrollView ref={scroll} scrollEnabled={!active} contentContainerStyle={styles.page}>
          <BronzeFrame size="large" frameKey={`${hero.id}|equipment`} style={styles.equipment}>
            <Pressable accessible={false} onPress={active ? close : undefined} style={styles.equipmentInner}>
              {active ? null : (
                <View style={styles.titleRow}>
                  <Text style={styles.heading}>Equipment</Text>
                  <Text style={[styles.tapHint, styles.secondary]}>Tap a slot</Text>
                </View>
              )}
              <View style={styles.doll}>
                <View style={[styles.dollColumn, { gap: rowGap }]}>
                  {dollSlot('helmet')}
                  {dollSlot('weapon')}
                  {blank}
                </View>
                <View style={[styles.dollCenter, { gap: rowGap }]}>
                  <View style={[styles.portrait, { height: 2 * CELL_HEIGHT + rowGap }]}>
                    <View style={styles.portraitGlow} />
                    <Image source={require('../../assets/images/hero_silhouette_placeholder.png')} style={styles.silhouette} fadeDuration={0} />
                  </View>
                  {dollSlot('consumable')}
                </View>
                <View style={[styles.dollColumn, { gap: rowGap }]}>
                  {dollSlot('offhand')}
                  {dollSlot('armor')}
                  {hasPotionSlot(hero) ? dollSlot('potion') : blank}
                </View>
              </View>
              <View style={styles.totals}>
                <StatLine summary={summaryOf(wornGear)} />
              </View>
            </Pressable>
          </BronzeFrame>

          <View style={styles.families}>
            <FamilyTags profile={profile} hero={hero} />
          </View>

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
            <Text style={styles.statsText}>{`HP ${stats.hp} · Power ${stats.power} · Magic ${stats.magic} · Armour ${stats.armour} · Resistance ${stats.resistance}`}</Text>
            <Text style={styles.statsText}>{`Evasion ${stats.evasion} · Speed ${stats.speed} · Crit ${stats.crit} · Luck ${stats.luck}`}</Text>
            <Text style={styles.statsText}>{`Acts every ${actionTime(stats.speed, 'hero').toFixed(1)} s`}</Text>
            {woundsOf(profile, hero.id) > 0 ? (
              <>
                <HpBar hp={carriedHp(profile, hero.id)} maxHp={stats.hp} height={8} />
                <Text style={styles.muted}>{`Carries ${carriedHp(profile, hero.id)} / ${stats.hp} HP into the next run`}</Text>
                <View style={styles.healButtons}>
                  <Button
                    small
                    title={`Heal · ${healCost(profile, hero.id).price}g`}
                    disabled={profile.gold < healCost(profile, hero.id).price}
                    accessibilityLabel={`Heal ${hero.name} for ${healCost(profile, hero.id).price} gold`}
                    onPress={() => {
                      updateProfile((p) => healHero(p, hero.id));
                      fx.play(`heal-${hero.id}`, fightFx.heal);
                      fx.play('heal-spend', guildFx.spend);
                    }}
                  />
                  {/* The kitchen's hot meal: heal from the sheet with provisions too, once it's open. */}
                  {profile.story.flags.kitchenOpen ? (
                    <Button
                      small
                      title={`Heal · ${healHeroProvisionsCost(profile, hero.id)} provisions`}
                      disabled={(profile.materials.provisions ?? 0) < healHeroProvisionsCost(profile, hero.id)}
                      accessibilityLabel={`Heal ${hero.name} for ${healHeroProvisionsCost(profile, hero.id)} provisions`}
                      onPress={() => {
                        updateProfile((p) => healHeroProvisions(p, hero.id));
                        fx.play(`heal-${hero.id}`, fightFx.heal);
                        fx.play('heal-spend', guildFx.spend);
                      }}
                    />
                  ) : null}
                  <View pointerEvents="none" style={styles.healFx}>
                    {fx.fxAt('heal-spend', { style: styles.fxFoot })}
                  </View>
                </View>
              </>
            ) : null}
          </Panel>

          <Button title="Inventory" emoji="🎒" onPress={() => router.push('/inventory')} />
          <Button title="Kick from the guild" color={ui.blood} accessibilityLabel={`Kick ${hero.name} from the guild`} onPress={() => setKicking(true)} />
        </ScrollView>
        <Dialog
          visible={kicking}
          onClose={() => setKicking(false)}
          title={`Kick ${hero.name}?`}
          frameKey={`kick|${hero.id}`}
          closeLabel="Keep"
        >
          <Text style={styles.muted}>They leave the guild for good. Their equipped gear and consumable go back to the bag.</Text>
          <Button
            title="Kick"
            color={ui.blood}
            accessibilityLabel={`Kick ${hero.name}`}
            onPress={() => {
              updateProfile((p) => dismissHero(p, hero.id));
              setKicking(false);
              router.back();
            }}
          />
        </Dialog>
      </Animated.View>

      {drawerSlot ? (
        <Animated.View style={[styles.drawerWrap, { height: drawerHeight }, drawerStyle]} pointerEvents={active ? 'auto' : 'none'}>
          <BronzeFrame size="large" frameKey={`${hero.id}|drawer`} edges={{ top: true, right: false, bottom: false, left: false }} style={styles.drawer}>
            {drawer()}
          </BronzeFrame>
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: ui.background },
  secondary: { color: ui.textMuted },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: SIDE, paddingBottom: 12 },
  headerButton: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', backgroundColor: ui.surfaceRaised, borderWidth: 2, borderColor: ui.outline },
  lines: { flex: 1, gap: 2 },
  name: { fontSize: 30 },
  sub: { fontSize: 13 },
  xpBar: { height: 6, backgroundColor: ui.outline, marginTop: 2 },
  xpFill: { height: 6, backgroundColor: sheet.xpFill },
  body: { flex: 1 },
  page: { paddingHorizontal: SIDE, paddingTop: 6, paddingBottom: 16, gap: 10 },
  equipment: { marginBottom: 10, marginTop: 4 },
  equipmentInner: { backgroundColor: ui.surface, borderWidth: 2, borderColor: ui.outline, padding: 12, gap: 8 },
  titleRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  heading: { fontSize: 24 },
  tapHint: { fontSize: 12 },
  doll: { flexDirection: 'row' },
  dollColumn: { width: 72 },
  dollCenter: { flex: 1, alignItems: 'center' },
  dollCell: { width: 72, height: CELL_HEIGHT, alignItems: 'center', gap: 4 },
  dimmed: { filter: [{ brightness: 0.6 }] },
  slot: { width: SLOT, height: SLOT, alignItems: 'center', justifyContent: 'center', backgroundColor: ui.surfaceSelected },
  slotEmpty: { backgroundColor: 'transparent', borderWidth: 2, borderStyle: 'dashed', borderColor: sheet.emptyDash },
  slotActive: { boxShadow: `0 0 14px rgba(181,143,90,0.35)` },
  previewIcon: { opacity: 0.55 },
  slotCount: { position: 'absolute', right: 4, bottom: 1, fontSize: 13, color: ui.text, textShadowColor: ui.outline, textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 0 },
  flashLight: { ...StyleSheet.absoluteFill, backgroundColor: bronze.highlight },
  slotFx: { position: 'absolute', left: 0, top: 0, width: SLOT, height: SLOT },
  slotBurst: { left: SLOT / 2, top: SLOT * 0.8 },
  // The flask's foot, so it stands centred in the socket.
  slotFxFoot: { left: SLOT / 2, top: SLOT / 2 + 13 },
  slotLabel: { fontSize: 12, color: ui.textMuted, textAlign: 'center' },
  slotLabelActive: { color: bronze.highlight },
  portrait: { width: '100%', alignItems: 'center', justifyContent: 'center' },
  portraitGlow: { position: 'absolute', width: 150, height: 150, backgroundImage: sheet.portraitGlow },
  silhouette: { width: 96, height: 120 },
  totals: { borderTopWidth: 1, borderColor: sheet.divider, paddingTop: 6, alignItems: 'center' },
  statLine: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 12 },
  stat: { flexDirection: 'row', gap: 3 },
  statText: { fontSize: 13 },
  families: { marginBottom: 10 },
  tagSource: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  tagSourceName: { flex: 1, fontSize: 15, color: ui.textMuted },
  tagList: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 10 },
  tagName: { fontSize: 15 },
  abilityKind: { fontSize: 16, color: ui.keyword, marginTop: 6 },
  abilityName: { fontSize: 20 },
  muted: { color: ui.textMuted, fontSize: 16 },
  statsText: { fontSize: 20 },
  drawerWrap: { position: 'absolute', left: 0, right: 0, bottom: 0, boxShadow: '0 -8px 16px rgba(0,0,0,0.6)' },
  drawer: { flex: 1, backgroundImage: sheet.drawerFill, paddingHorizontal: SIDE, paddingTop: 10, gap: 8 },
  drawerTitleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  drawerTitle: { fontSize: 26 },
  closeButton: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', backgroundColor: ui.surfaceRaised },
  closeText: { fontSize: 18 },
  compare: { height: 60, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: ui.outline, paddingHorizontal: 7 },
  compareIcon: { width: 46, height: 46, alignItems: 'center', justifyContent: 'center', backgroundColor: ui.surfaceSelected },
  compareBody: { flex: 1, gap: 1 },
  compareName: { fontSize: 15 },
  compareType: { fontSize: 11, color: ui.textMuted },
  reason: { fontSize: 12, color: sheet.worse },
  equipButton: { minHeight: 44, paddingHorizontal: 12, justifyContent: 'center', borderWidth: 2, borderColor: bronze.body, backgroundColor: ui.surfaceRaised },
  equipOff: { opacity: 0.4 },
  equipText: { fontSize: 16, color: bronze.highlight },
  drawerGrid: { flex: 1 },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingTop: 6 },
  hint: { fontSize: 12, flex: 1 },
  unequip: { fontSize: 14, color: ui.text, textDecorationLine: 'underline' },
  healFx: { position: 'absolute', left: '50%', top: '100%' },
  healButtons: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  fxFoot: { left: 0, top: 0 },
});
