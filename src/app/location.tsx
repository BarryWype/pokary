import { useRouter } from 'expo-router';
import { ScrollView, StyleSheet } from 'react-native';

import { Button } from '@/components/Button';
import { SetOutPanel } from '@/components/village/SetOutPanel';

/**
 * Where to set out. The body lives in `SetOutPanel`, shared with the hall's
 * set-out panel; this route stays as a thin wrapper so links to it keep
 * working.
 */
export default function Location() {
  const router = useRouter();
  return (
    <ScrollView contentContainerStyle={styles.page}>
      <SetOutPanel />
      <Button title="Back to the hall" onPress={() => router.back()} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 10 },
});
