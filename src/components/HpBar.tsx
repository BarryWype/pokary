import { StyleSheet, View } from 'react-native';

import { ui } from '@/theme';

type Props = { hp: number; maxHp: number; height?: number };

/** A plain HP bar: green, amber below a third. */
export function HpBar({ hp, maxHp, height = 6 }: Props) {
  const share = maxHp > 0 ? Math.max(0, Math.min(1, hp / maxHp)) : 0;
  return (
    <View style={[styles.track, { height }]}>
      <View style={[styles.fill, { width: `${share * 100}%`, backgroundColor: share < 1 / 3 ? ui.hpLow : ui.hp }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  track: { width: '100%', backgroundColor: 'rgba(0,0,0,0.35)', borderWidth: 1, borderColor: ui.outline },
  fill: { height: '100%' },
});
