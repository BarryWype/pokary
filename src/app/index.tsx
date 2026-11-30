import { Redirect, useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { Button } from '@/components/Button';
import { HeroCard } from '@/components/HeroCard';
import { IconLabel } from '@/components/IconLabel';
import { Panel } from '@/components/Panel';
import { Text } from '@/components/Text';
import { squadSize } from '@/content/roster';
import { claimRecruit, isInjured } from '@/game/profile';
import { useGameStore } from '@/store/gameStore';
import { ui } from '@/theme';

/** A new player picks their first three heroes from the offer. */
function NewGame() {
  const offer = useGameStore((s) => s.offer);
  const beginOffer = useGameStore((s) => s.beginOffer);
  const startGame = useGameStore((s) => s.startGame);
  const [picked, setPicked] = useState<string[]>([]);
  if (!offer) {
    return (
      <View style={styles.center}>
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

/** Between runs: the roster, the free recruit, and the way out. */
function Hall() {
  const router = useRouter();
  const profile = useGameStore((s) => s.profile)!;
  const updateProfile = useGameStore((s) => s.updateProfile);
  const offer = profile.freeRecruit && !profile.freeRecruit.claimed ? profile.freeRecruit.offer : null;
  return (
    <ScrollView contentContainerStyle={styles.page}>
      <View style={styles.row}>
        <IconLabel emoji="🪙" label={`${profile.gold} gold`} size={20} />
        <Text style={styles.muted}>{`Runs: ${profile.runsPlayed}`}</Text>
      </View>
      <Button title="Set out" emoji="🗺️" disabled={profile.squad.length === 0} onPress={() => router.navigate('/location')} />
      <Button title="Store" emoji="🛒" onPress={() => router.push('/shop')} />
      <Button title="Inventory" emoji="🎒" onPress={() => router.push('/inventory')} />
      {offer ? (
        <Panel>
          <Text style={styles.heading}>The tavern’s free recruit</Text>
          <Text style={styles.muted}>Your squad lacked these families. Take one for free.</Text>
          {offer.map(({ hero, gear }, i) => (
            <HeroCard key={hero.id} hero={hero} roster={{ gear }} onPress={() => updateProfile((p) => claimRecruit(p, i))} />
          ))}
        </Panel>
      ) : null}
      <View style={styles.row}>
        <Text style={styles.heading}>Roster</Text>
        <Button small title="Squad" onPress={() => router.navigate('/squad')} />
      </View>
      {profile.roster.heroes.map((hero) => (
        <HeroCard key={hero.id} hero={hero} roster={profile.roster} onPress={() => router.push({ pathname: '/hero', params: { id: hero.id } })}>
          {isInjured(profile, hero.id) ? <IconLabel emoji="🩹" label="Injured: sits out the next run" labelStyle={styles.bad} /> : null}
        </HeroCard>
      ))}
    </ScrollView>
  );
}

export default function Home() {
  const profile = useGameStore((s) => s.profile);
  const running = useGameStore((s) => !!s.run);
  const entered = useGameStore((s) => s.entered);
  // Every launch opens on the main menu; Continue comes back here.
  if (!entered) return <Redirect href="/menu" />;
  // A run in progress (the app was closed mid-run) picks up on the map; the map sends a fight on to its screen.
  if (profile && running) return <Redirect href="/run/map" />;
  return profile ? <Hall /> : <NewGame />;
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 10 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 },
  title: { fontSize: 36 },
  lead: { fontSize: 18, textAlign: 'center' },
  heading: { fontSize: 22 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  muted: { color: ui.textMuted },
  bad: { color: ui.danger },
});
