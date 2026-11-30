import type { ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, View, useWindowDimensions, type ImageSourcePropType } from 'react-native';

import { ui } from '@/theme';

import { BronzeFrame } from './BronzeFrame';
import { Button } from './Button';
import { GameIcon } from './GameIcon';
import { Text } from './Text';

type Props = {
  visible: boolean;
  onClose: () => void;
  /** The dialog's title, next to its icon. */
  title: string;
  emoji?: string;
  icon?: ImageSourcePropType;
  /** A stable key for the bronze frame's seeded wear. */
  frameKey: string;
  /** Defaults to "Close". */
  closeLabel?: string;
  children?: ReactNode;
};

/**
 * An in-game dialog: a dim overlay over the screen, a worn bronze frame around
 * a dark panel, the title beside its icon, and a Close button. Tap outside to
 * close as well.
 */
export function Dialog({ visible, onClose, title, emoji, icon, frameKey, closeLabel = 'Close', children }: Props) {
  const { width, height } = useWindowDimensions();
  return (
    <Modal transparent visible={visible} animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay} testID="dialog">
        <Pressable accessibilityLabel="Close the dialog" style={StyleSheet.absoluteFill} onPress={onClose} />
        <BronzeFrame size="large" frameKey={frameKey} style={{ width: Math.min(width * 0.85, 420) }}>
          <View style={[styles.panel, { maxHeight: height * 0.8 }]}>
            <View style={styles.header}>
              {icon || emoji ? <GameIcon emoji={emoji ?? ''} icon={icon} size={26} /> : null}
              <Text style={styles.title}>{title}</Text>
            </View>
            {children}
            <Button title={closeLabel} onPress={onClose} />
          </View>
        </BronzeFrame>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  panel: { gap: 12, padding: 14, backgroundColor: ui.surface, borderWidth: 2, borderColor: ui.outline },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { fontSize: 22, flexShrink: 1 },
});
