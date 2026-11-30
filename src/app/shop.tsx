import { useRouter } from 'expo-router';
import { ScrollView, StyleSheet } from 'react-native';

import { Button } from '@/components/Button';
import { ShopPanel } from '@/components/village/ShopPanel';

/**
 * The store between runs. The body lives in `ShopPanel`, shared with the
 * hall's shop building; this route stays as a thin wrapper so links to it
 * keep working.
 */
export default function Shop() {
  const router = useRouter();
  return (
    <ScrollView contentContainerStyle={styles.page}>
      <ShopPanel />
      <Button title="Back to the hall" onPress={() => router.back()} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 10 },
});
