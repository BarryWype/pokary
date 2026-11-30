import { Redirect, useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { BackHandler, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BronzeFrame } from '@/components/BronzeFrame';
import { Button } from '@/components/Button';
import { HeroCard } from '@/components/HeroCard';
import { IconLabel } from '@/components/IconLabel';
import { Text } from '@/components/Text';
import { ShopPanel } from '@/components/village/ShopPanel';
import { SitePanel } from '@/components/village/SitePanel';
import { TavernPanel } from '@/components/village/TavernPanel';
import { VillageFrieze } from '@/components/village/VillageFrieze';
import { squadSize } from '@/content/roster';
import { villageNames, type VillageBuilding } from '@/content/village';
import { isInjured, rosterCap } from '@/game/profile';
import { useGameStore } from '@/store/gameStore';
import { ui } from '@/theme';

/** A new player picks their first three heroes from the offer. */
function NewGame() {
  const insets = useSafeAreaInsets();
  const offer = useGameStore((s) => s.offer);
  const beginOffer = useGameStore((s) => s.beginOffer);
  const startGame = useGameStore((s) => s.startGame);
  const [picked, setPicked] = useState<string[]>([]);
  if (!offer) {
    return (
      <View style={[styles.center, { paddingTop: insets.top }]}>
        <Text style={styles.title}>Pocket Mercenaries</Text>
        <Text style={styles.lead}>Hire a squad of three, then take them into the dark.</Text>
        <Button title="New game" onPress={beginOffer} />
      </View>
    );
  }
  const roster = { gear: offer.flatMap((r) => r.gear) };
  const toggle = (id: string) =>
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length < squadSize ? [...p, id] : p));
  return (
    <ScrollView contentContainerStyle={styles.page}>
      <Text style={styles.lead}>{`Six mercenaries ask for work. Pick ${squadSize}: the first one picked leads in the front row.`}</Text>
      {offer.map(({ hero }) => (
        <HeroCard key={hero.id} hero={hero} roster={roster} selected={picked.includes(hero.id)} onPress={() => toggle(hero.id)} />
      ))}
      <Button title={`Hire these ${squadSize}`} disabled={picked.length !== squadSize} onPress={() => startGame(picked)} />
    </ScrollView>
  );
}

type HallPanel = 'roster' | 'tavern' | 'shop' | 'site';
const panelOf = (open: VillageBuilding | null): HallPanel => (open === 'inn' ? 'tavern' : open === 'shop' ? 'shop' : open ? 'site' : 'roster');

/**
 * Between runs: the village frieze up top (tap the inn, the shop or a rubble
 * site to open its panel), the action rail, and the roster or building panel
 * below.
 */
function Hall() {
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  // No nav header on this route: keep the top bar clear of the status bar.
  const insets = useSafeAreaInsets();
  const profile = useGameStore((s) => s.profile)!;
  const [open, setOpen] = useState<VillageBuilding | null>(null);
  const panel = panelOf(open);

  // Re-entering the hall from another route lands on the roster; Android back closes a panel first.
  useFocusEffect(useCallback(() => setOpen(null), []));
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        if (open) {
          setOpen(null);
          return true;
        }
        return false;
      });
      return () => sub.remove();
    }, [open]),
  );

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.topBar}>
        <View style={styles.titleBlock}>
          <Text style={styles.villageName}>{villageNames.village}</Text>
          <Text style={styles.guildLine}>{`${villageNames.guild} · ${profile.runsPlayed} runs`}</Text>
        </View>
        <IconLabel emoji="🪙" label={`${profile.gold} gold`} size={20} />
      </View>
      <VillageFrieze tier={profile.innTier} open={open} onSelect={(b) => setOpen(open === b ? null : b)} />
      <View style={styles.rail}>
        <BronzeFrame size="small" frameKey="hall|set-out" style={styles.setOut}>
          <Button title="Set out" color={ui.surfaceSelected} disabled={profile.squad.length === 0} onPress={() => router.navigate('/location')} />
        </BronzeFrame>
        <BronzeFrame size="small" frameKey="hall|inventory" style={styles.inventory}>
          <Button title="Inventory" onPress={() => router.push('/inventory')} />
        </BronzeFrame>
      </View>
      <BronzeFrame size="large" frameKey="hall-panel" style={styles.lower}>
        <ScrollView style={styles.lowerScroll} contentContainerStyle={styles.lowerContent}>
          <Animated.View key={panel} entering={reduceMotion ? undefined : FadeIn.duration(150)}>
            {panel === 'roster' ? <RosterPanel profile={profile} onHero={(id) => router.push({ pathname: '/hero', params: { id } })} onSquad={() => router.navigate('/squad')} /> : null}
            {panel === 'tavern' ? <TavernPanel onClose={() => setOpen(null)} /> : null}
            {panel === 'shop' ? <ShopPanel onClose={() => setOpen(null)} /> : null}
            {panel === 'site' ? <SitePanel onClose={() => setOpen(null)} /> : null}
          </Animated.View>
        </ScrollView>
      </BronzeFrame>
    </View>
  );
}

/** The roster panel: the guild's heroes, with their squad mark and injuries. */
function RosterPanel({ profile, onHero, onSquad }: { profile: NonNullable<ReturnType<typeof useGameStore.getState>['profile']>; onHero: (id: string) => void; onSquad: () => void }) {
  return (
    <>
      <View style={styles.header}>
        <Text style={styles.heading}>Roster</Text>
        <Text style={styles.muted}>{`${profile.roster.heroes.length} / ${rosterCap(profile)}`}</Text>
        <Button small title="Squad" onPress={onSquad} />
      </View>
      {profile.roster.heroes.map((hero) => (
        <HeroCard key={hero.id} hero={hero} roster={profile.roster} onPress={() => onHero(hero.id)}>
          {profile.squad.some((s) => s.heroId === hero.id) ? <Text style={styles.squadMark}>In the squad</Text> : null}
          {isInjured(profile, hero.id) ? <IconLabel emoji="🩹" label="Injured: sits out the next run" labelStyle={styles.bad} /> : null}
        </HeroCard>
      ))}
    </>
  );
}

export default function Home() {
  const profile = useGameStore((s) => s.profile);
  const running = useGameStore((s) => !!s.run);
  // A run in progress (the app was closed mid-run) picks up on the map; the map sends a fight on to its screen.
  if (profile && running) return <Redirect href="/run/map" />;
  return profile ? <Hall /> : <NewGame />;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: ui.background },
  page: { padding: 16, gap: 10 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 },
  title: { fontSize: 36 },
  lead: { fontSize: 18, textAlign: 'center' },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingTop: 10, paddingBottom: 8 },
  titleBlock: { flex: 1 },
  villageName: { fontSize: 22 },
  guildLine: { fontSize: 12, color: ui.textMuted },
  rail: { flexDirection: 'row', gap: 8, paddingHorizontal: 12, paddingTop: 10, paddingBottom: 6 },
  setOut: { flex: 1.6 },
  inventory: { flex: 1 },
  lower: { flex: 1, marginHorizontal: 12, marginBottom: 12 },
  lowerScroll: { flex: 1 },
  lowerContent: { padding: 10, gap: 8 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  heading: { fontSize: 22, flex: 1 },
  muted: { color: ui.textMuted, fontSize: 14 },
  squadMark: { fontSize: 13, color: ui.gild },
  bad: { color: ui.danger },
});
