import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';

export default function Home() {
  return (
    <View style={styles.root}>
      <Text style={styles.title}>Pocket Mercenaries</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 32 },
});
