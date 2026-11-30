import { useRouter } from 'expo-router';
import { ScrollView, StyleSheet } from 'react-native';

import { Button } from '@/components/Button';
import { InventoryPanel } from '@/components/village/InventoryPanel';

/**
 * The guild's inventory between runs. The body lives in `InventoryPanel`,
 * shared with the hall's inventory panel; this route stays as a thin wrapper
 * so links to it keep working.
 */
export default function Inventory() {
  const router = useRouter();
  return (
    <ScrollView contentContainerStyle={styles.page}>
      <InventoryPanel />
      <Button title="Back to the hall" onPress={() => router.back()} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 10, flexGrow: 1 },
});
