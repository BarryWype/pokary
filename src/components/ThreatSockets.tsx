import { StyleSheet, View } from 'react-native';

import { familyById } from '@/content/families';
import { threatById } from '@/content/lookup';
import type { ActiveThreat, ThreatId } from '@/game/types';
import type { FamilyId } from '@/content/families';
import { ui } from '@/theme';

import { GameIcon } from './GameIcon';

type Socket = { threat: ActiveThreat; family: FamilyId; needed: number; have: number };

/** Each threat as its icon and a socket per level, lit with the family's gem for each tag the squad brings. */
export function ThreatSockets({ sockets, size = 16 }: { sockets: Socket[]; size?: number }) {
  return (
    <View style={styles.row}>
      {sockets.map(({ threat, family, needed, have }) => (
        <View key={threat.id} style={styles.threat} accessibilityLabel={`${threatById[threat.id as ThreatId].name} ${threat.level}: ${have} of ${needed}`}>
          <GameIcon emoji={threatById[threat.id].emoji} icon={threatById[threat.id].icon} size={size} />
          {Array.from({ length: needed }, (_, i) => (
            <View key={i} style={[styles.socket, { width: size * 0.8, height: size * 0.8 }, i < have && styles.lit]}>
              {i < have ? <GameIcon emoji={familyById[family].emoji} icon={familyById[family].icon} size={size * 0.6} /> : null}
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  threat: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  socket: { borderRadius: 99, borderWidth: 1, borderColor: ui.brassDim, backgroundColor: 'rgba(0,0,0,0.35)', alignItems: 'center', justifyContent: 'center' },
  lit: { borderColor: ui.brassLight, backgroundColor: ui.woodSelected },
});
