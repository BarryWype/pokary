import { useLocalSearchParams, useRouter } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';

import { Button } from '@/components/Button';
import { HeroCard } from '@/components/HeroCard';
import { IconLabel } from '@/components/IconLabel';
import { FamilyBonuses } from '@/components/FamilyBonuses';
import { Text } from '@/components/Text';
import { itemById } from '@/content/lookup';
import { squadSize } from '@/content/roster';
import { equipConsumable, setSlot, setSquad } from '@/game/profile';
import { carriedHp, isKnockedOut, maxHpOf, woundsOf } from '@/game/taverns/heal';
import { useGameStore } from '@/store/gameStore';
import { ui } from '@/theme';

/** The consumables a hero can carry: their own, then each one in stock. */
const choicesFor = (stock: Record<string, number>, own: string | null) => [
  null,
  ...new Set([...(own ? [own] : []), ...Object.keys(stock).filter((id) => stock[id] > 0)]),
];

export default function Squad() {
  const router = useRouter();
  const { location } = useLocalSearchParams<{ location?: string }>();
  const profile = useGameStore((s) => s.profile);
  const updateProfile = useGameStore((s) => s.updateProfile);
  const startRun = useGameStore((s) => s.startRun);
  // The store nulls the profile on "Erase and start over" while this screen is still mounted under the menu: render nothing then.
  if (!profile) return null;
  const inSquad = (id: string) => profile.squad.find((s) => s.heroId === id);
  return (
    <View style={styles.screen}>
      {/* Pinned over the list, so the bonuses stay in view while heroes are picked. */}
      <FamilyBonuses
        roster={profile.roster}
        heroIds={profile.squad.map((s) => s.heroId)}
        title="Squad bonuses"
        who="The squad"
        frameKey="squad-bonuses"
        edges={{ top: true, bottom: true, left: false, right: false }}
        emptyText="Pick heroes to see the families they carry."
        testID="squad-bonuses"
        compact
      />
      <ScrollView contentContainerStyle={styles.page}>
        <Text style={styles.muted}>{`Up to ${squadSize} heroes. While anyone stands in the front row, only the front row can be struck; the back row's melee strikes at 60% strength, ranged and magic at full. Hold a hero for their sheet.`}</Text>
        {profile.roster.heroes.map((hero) => {
          const slot = inSquad(hero.id);
          const ko = isKnockedOut(profile, hero.id);
          const own = hero.equipment.consumable;
          const choices = choicesFor(profile.consumables, own);
          const next = choices[(choices.indexOf(own) + 1) % choices.length];
          return (
            <HeroCard
              key={hero.id}
              hero={hero}
              roster={profile.roster}
              selected={!!slot}
              onPress={ko ? undefined : () => updateProfile((p) => setSquad(p, hero.id, !slot))}
              onLongPress={() => router.push({ pathname: '/hero', params: { id: hero.id } })}
              dimmed={ko}
            >
              {ko ? <IconLabel emoji="🩹" label="Knocked out · heal at the inn" labelStyle={styles.bad} /> : null}
              {slot ? (
                <View style={styles.controls}>
                  <Button small title={slot.row === 'front' ? 'Front row' : 'Back row'} onPress={() => updateProfile((p) => setSlot(p, hero.id, { row: slot.row === 'front' ? 'back' : 'front' }))} />
                  <Button
                    small
                    emoji={own ? itemById[own].emoji : '🫙'}
                    icon={own ? itemById[own].icon : undefined}
                    title={own ? itemById[own].name : 'No consumable'}
                    disabled={choices.length < 2}
                    onPress={() => updateProfile((p) => equipConsumable(p, hero.id, next))}
                  />
                </View>
              ) : null}
            </HeroCard>
          );
        })}
        {/* Wounded heroes go in at their carried HP — noted, not blocked. */}
        {profile.squad.flatMap((s) => {
          const w = woundsOf(profile, s.heroId);
          if (w <= 0) return [];
          const hero = profile.roster.heroes.find((h) => h.id === s.heroId);
          return hero ? [`${hero.name} goes in at ${carriedHp(profile, s.heroId)} / ${maxHpOf(profile, s.heroId)} HP`] : [];
        }).map((line) => (
          <Text key={line} style={styles.muted}>{line}</Text>
        ))}
        <Button
          title="Enter"
          disabled={profile.squad.length === 0}
          onPress={() => {
            startRun(location ?? 'cave');
            router.replace('/run/map');
          }}
        />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  page: { padding: 16, gap: 8 },
  controls: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  muted: { color: ui.textMuted },
  bad: { color: ui.danger },
});
