import { useRouter } from 'expo-router';
import { Pressable, StyleSheet } from 'react-native';

import { ui } from '@/theme';

import { BronzeFrame } from './BronzeFrame';
import { GameIcon } from './GameIcon';

/** The small bronze cog that opens the main menu over the game; `onOpen` runs first (a fight pauses). */
export function SettingsButton({ onOpen }: { onOpen?: () => void }) {
  const router = useRouter();
  return (
    <BronzeFrame size="small" frameKey="settings">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Settings"
        onPress={() => {
          onOpen?.();
          router.push({ pathname: '/menu', params: { from: 'game' } });
        }}
        style={styles.button}
      >
        <GameIcon emoji="⚙️" size={20} />
      </Pressable>
    </BronzeFrame>
  );
}

const styles = StyleSheet.create({
  button: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', backgroundColor: ui.surfaceRaised, borderWidth: 2, borderColor: ui.outline },
});
