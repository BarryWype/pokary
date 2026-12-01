import { Redirect, useRouter } from 'expo-router';
import { ScrollView, StyleSheet } from 'react-native';

import { Button } from '@/components/Button';
import { ShopPanel } from '@/components/village/ShopPanel';
import { bridgeOpen } from '@/content/story';
import { useGameStore } from '@/store/gameStore';

/**
 * The store between runs. The body lives in `ShopPanel`, shared with the
 * hall's shop building; this route stays as a thin wrapper so links to it
 * keep working. Before Odda the shop is shuttered: the route redirects home.
 */
export default function Shop() {
  const router = useRouter();
  const profile = useGameStore((s) => s.profile);
  if (profile && !bridgeOpen(profile)) return <Redirect href="/" />;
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
