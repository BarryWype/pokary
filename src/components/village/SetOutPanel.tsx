import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/Button';
import { GameIcon } from '@/components/GameIcon';
import { Panel } from '@/components/Panel';
import { Text } from '@/components/Text';
import { dungeonById } from '@/content/dungeons';
import { bossById, mobById } from '@/content/enemies';
import { familyById, familyOfThreat } from '@/content/families';
import { locations, runRules } from '@/content/locations';
import { threatById } from '@/content/lookup';
import type { ThreatId } from '@/game/types';
import { ui } from '@/theme';

/**
 * Where to set out: every unlocked location with its threats and foes, and a
 * way to choose the squad. Lives in the hall's lower panel and on the
 * `/location` route.
 */
export function SetOutPanel() {
  const router = useRouter();
  return (
    <>
      {locations.map((location) => {
        const foes = location.pools.flatMap((id) => {
          const d = dungeonById[id];
          return [...d.encounters.flatMap((e) => (e.type === 'fight' ? e.mobs.map((m) => m.mobId) : [])), d.boss.id];
        });
        const names = [...new Set(foes)].map((id) => (mobById[id] ?? bossById[id]).name);
        return (
          <Panel key={location.id}>
            <View style={styles.row}>
              <GameIcon emoji={location.emoji} size={36} />
              <Text style={styles.title}>{location.name}</Text>
            </View>
            <Text style={styles.muted}>{`Tier ${location.tier} · ${new Set(foes).size} kinds of foe · ${runRules.torches} torches`}</Text>
            <Text style={styles.heading}>Threats you may meet</Text>
            {(Object.keys(location.threatWeights) as ThreatId[]).map((id) => {
              const family = familyById[familyOfThreat(id)];
              return (
                <View key={id} style={styles.row}>
                  <GameIcon emoji={threatById[id].emoji} icon={threatById[id].icon} size={22} />
                  <Text style={styles.threat}>{threatById[id].name}</Text>
                  <Text style={styles.muted}>answered by</Text>
                  <GameIcon emoji={family.emoji} icon={family.icon} size={20} />
                  <Text style={styles.muted}>{family.name}</Text>
                </View>
              );
            })}
            <Text style={styles.muted}>{`Foes: ${names.join(', ')}`}</Text>
            <Button title="Choose the squad" onPress={() => router.navigate({ pathname: '/squad', params: { location: location.id } })} />
          </Panel>
        );
      })}
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  title: { fontSize: 26 },
  heading: { fontSize: 18, marginTop: 4 },
  threat: { fontSize: 17, minWidth: 80 },
  muted: { color: ui.textMuted },
});
