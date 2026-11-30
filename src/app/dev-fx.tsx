import { Redirect } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { Button } from '@/components/Button';
import { PixelFx } from '@/components/fx/PixelFx';
import { Text } from '@/components/Text';
import { bakedFx, type FxName } from '@/content/fx.generated';
import { ui } from '@/theme';

const names = Object.keys(bakedFx) as FxName[];
/** A stand-in the size of a fight token, for scale. */
const TOKEN = 72;

/**
 * Development only (`/dev-fx`): every baked effect at game scale on the game's
 * background, over a token-sized square, to check by eye. Tap Play to replay.
 */
export default function DevFx() {
  const [runs, setRuns] = useState<Record<string, number>>({});
  const [speed, setSpeed] = useState(1);
  if (!__DEV__) return <Redirect href="/" />;
  return (
    <ScrollView contentContainerStyle={styles.page}>
      <Button small title={`Speed ×${speed}`} onPress={() => setSpeed(speed === 1 ? 3 : 1)} />
      {names.map((name) => {
        const fx = bakedFx[name];
        const run = runs[name] ?? 0;
        return (
          <View key={name} style={styles.row}>
            <View style={styles.head}>
              <Text style={styles.name}>{name}</Text>
              <Text style={styles.muted}>{`${fx.frames} frames · ${fx.frame[0]}×${fx.frame[1]} pt`}</Text>
              <Button small title="Play" onPress={() => setRuns((r) => ({ ...r, [name]: run + 1 }))} />
            </View>
            <View style={[styles.stage, { height: fx.frame[1] + 16 }]}>
              <View style={[styles.token, { left: fx.pivot[0] - TOKEN / 2 + 8, top: fx.pivot[1] - TOKEN + 8 }]} />
              <PixelFx key={run} name={name} mode={fx.loop ? 'loop' : 'once'} speed={speed} style={{ left: fx.pivot[0] + 8, top: fx.pivot[1] + 8 }} />
            </View>
          </View>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 16 },
  row: { gap: 6 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  name: { fontSize: 18, flex: 1 },
  muted: { fontSize: 13, color: ui.textMuted },
  stage: { backgroundColor: ui.background, borderWidth: 2, borderColor: ui.outline, overflow: 'hidden' },
  token: { position: 'absolute', width: TOKEN, height: TOKEN, borderWidth: 2, borderColor: ui.rim, backgroundColor: ui.surface },
});
