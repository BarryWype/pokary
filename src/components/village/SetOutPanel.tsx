import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image, StyleSheet, View, type LayoutChangeEvent } from 'react-native';

import { Button } from '@/components/Button';
import { useFxQueue } from '@/components/fx/useFxQueue';
import { GameIcon } from '@/components/GameIcon';
import { Panel } from '@/components/Panel';
import { Text } from '@/components/Text';
import { bossById, mobById } from '@/content/enemies';
import { familyById, familyOfThreat, familyRules } from '@/content/families';
import { dungeonFx } from '@/content/fx';
import { locationById, locations, runRules } from '@/content/locations';
import { threatById } from '@/content/lookup';
import { storyRules, workshopRules } from '@/content/story';
import { isUnlocked, locationFoes, markUnlocksSeen, newlyUnlocked, setOutLocations, squadFamilyTags } from '@/game/locations';
import type { Profile } from '@/game/profile';
import type { ThreatId } from '@/game/types';
import { useGameStore } from '@/store/gameStore';
import { bronze, ui } from '@/theme';

/**
 * Where to set out: every location as a card — its vignette on top, then the
 * emblem, name, advice, threats and foes — with locked ones dimmed behind
 * their condition and a one-off glint on a newly unlocked card. Lives in the
 * hall's lower panel and on the `/location` route.
 */

/** The unlock's conditions as lines, each ticked off when the guild already meets it. */
function unlockLines(profile: Profile, location: (typeof locations)[number]) {
  const lines: { text: string; met: boolean }[] = [];
  const unlock = location.unlock;
  if (!unlock) return lines;
  if (unlock.clearedLocation) {
    const target = locationById[unlock.clearedLocation];
    lines.push({ text: `Beat ${target.name}'s boss`, met: (profile.cleared[unlock.clearedLocation] ?? 0) > 0 });
  }
  if (unlock.building) {
    lines.push({ text: `Build the ${unlock.building}`, met: profile.buildings[unlock.building]?.state === 'built' });
  }
  return lines;
}

/** One location's card. */
function LocationCard({ location }: { location: (typeof locations)[number] }) {
  const router = useRouter();
  const profile = useGameStore((s) => s.profile);
  const updateProfile = useGameStore((s) => s.updateProfile);
  const fx = useFxQueue();
  const [cardWidth, setCardWidth] = useState(0);
  const open = !!profile && isUnlocked(profile, location);
  // The one-off glint on a location that just unlocked.
  useEffect(() => {
    if (!profile) return;
    const fresh = newlyUnlocked(profile);
    if (!fresh.includes(location.id)) return;
    fx.play(`unlock-${location.id}`, dungeonFx.unlockGlint);
    updateProfile(markUnlocksSeen);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.cleared, profile?.buildings, location.id]);
  if (!profile) return null;
  const foes = locationFoes(location);
  const names = [...new Set(foes)].map((id) => (mobById[id] ?? bossById[id]).name);
  const torches = location.torches ?? runRules.torches;
  const lines = unlockLines(profile, location);
  // The vignette's height from the art's ratio (160×48 wu), full card width.
  const vignetteHeight = cardWidth > 0 ? Math.round((cardWidth * 48) / 160) : 0;
  return (
    <Panel style={!open ? styles.dimmed : undefined}>
      <View onLayout={(e: LayoutChangeEvent) => setCardWidth(e.nativeEvent.layout.width)}>
        {cardWidth > 0 ? (
          <Image source={location.art.vignette} resizeMode="stretch" style={{ width: cardWidth, height: vignetteHeight, borderRadius: 2 }} />
        ) : null}
        {fx.fxAt(`unlock-${location.id}`, { style: { left: cardWidth / 2, top: vignetteHeight / 2 } })}
      </View>
      <View style={styles.row}>
        <GameIcon emoji={location.emoji} icon={location.art.emblem} size={36} />
        <Text style={styles.title}>{location.name}</Text>
        {!open ? <GameIcon emoji="🔒" icon={undefined} size={22} /> : null}
      </View>
      <Text style={styles.muted}>
        {`Tier ${location.tier}${location.tier > 1 ? ' · harder' : ''} · ${new Set(foes).size} kinds of foe · ${location.daylight ? 'daylight' : `${torches} torches`}`}
      </Text>
      <Text style={styles.advice}>{location.advice}</Text>
      {/* The woods' card carries Odda's larder meter, smaller, until it's done. */}
      {location.id === 'huntingWoods' && !profile.story.quests.larder.done ? (
        <View style={styles.larder}>
          <View style={styles.meter}>
            <View style={[styles.meterFill, { width: `${Math.min(100, (profile.story.quests.larder.delivered / storyRules.larderGoal) * 100)}%` }]} />
          </View>
          <Text style={styles.muted}>{`Odda’s larder · ${profile.story.quests.larder.delivered} / ${storyRules.larderGoal} meat`}</Text>
        </View>
      ) : null}
      {/* A torch bundle waiting at the workshop rides the next woods or ravine run (flow fixes §8). */}
      {profile.torchBundle && (location.id === 'huntingWoods' || location.id === 'ravine') ? (
        <Text style={styles.muted}>{`+${workshopRules.torchBundle.torches} torches on the next run`}</Text>
      ) : null}
      <Text style={styles.heading}>Threats you may meet</Text>
      {(Object.keys(location.threatWeights) as ThreatId[]).map((id) => {
        const family = familyById[familyOfThreat(id)];
        return (
          // Short enough for a phone's width ("answered by" pushed the squad count off the card); wraps if it must.
          <View key={id} style={[styles.row, styles.threatRow]} accessibilityLabel={`${threatById[id].name}, answered by ${family.name}`}>
            <GameIcon emoji={threatById[id].emoji} icon={threatById[id].icon} size={22} />
            <Text style={styles.threat}>{threatById[id].name}</Text>
            <Text style={styles.muted}>→</Text>
            <GameIcon emoji={family.emoji} icon={family.icon} size={20} />
            <Text style={styles.muted}>{family.name}</Text>
            {/* The current squad's tags of that family against its first level, so the card teaches what to bring. */}
            {profile.squad.length > 0 ? (
              <Text style={[styles.muted, squadFamilyTags(profile, family.id) >= familyRules.levels[0] && styles.met]}>
                {`· squad ${Math.min(squadFamilyTags(profile, family.id), familyRules.levels[0])}/${familyRules.levels[0]}`}
              </Text>
            ) : null}
          </View>
        );
      })}
      <Text style={styles.muted}>{`Foes: ${names.join(', ')}`}</Text>
      {!open ? (
        <View style={styles.lockLines}>
          {lines.map((line) => (
            <Text key={line.text} style={[styles.muted, line.met && styles.met]}>{`${line.met ? '✓' : '·'} ${line.text}`}</Text>
          ))}
        </View>
      ) : (
        <Button title="Choose the squad" onPress={() => router.navigate({ pathname: '/squad', params: { location: location.id } })} />
      )}
    </Panel>
  );
}

export function SetOutPanel() {
  const profile = useGameStore((s) => s.profile);
  if (!profile) return null;
  // Before Odda only the open story places show (locked locations aren't shown at all); done story locations never show.
  return (
    <>
      {setOutLocations(profile).map((location) => (
        <LocationCard key={location.id} location={location} />
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  title: { fontSize: 26 },
  heading: { fontSize: 18, marginTop: 4 },
  threatRow: { flexWrap: 'wrap', rowGap: 2 },
  threat: { fontSize: 17, minWidth: 80 },
  muted: { color: ui.textMuted },
  advice: { color: ui.text, fontSize: 15 },
  dimmed: { opacity: 0.45 },
  met: { color: ui.goodText },
  lockLines: { gap: 2, marginTop: 4 },
  larder: { gap: 3, marginTop: 2 },
  meter: { height: 5, backgroundColor: ui.outline, borderWidth: 1, borderColor: bronze.shadow },
  meterFill: { height: '100%', backgroundColor: bronze.highlight },
});
