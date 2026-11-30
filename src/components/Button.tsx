import { Pressable, StyleSheet, View, type ImageSourcePropType, type StyleProp, type ViewStyle } from 'react-native';

import { pixel, ui } from '@/theme';

import { IconLabel } from './IconLabel';
import { Text } from './Text';

type Props = {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  color?: string;
  /** The icon beside the title, in its own element — never bake it into `title`. */
  emoji?: string;
  icon?: ImageSourcePropType;
  small?: boolean;
  /** Overrides the accessibility label (defaults to `title`, e.g. when several buttons share a title). */
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
};

/** A pixel-art button: square, outlined, bevelled; the bevel flips while pressed. */
export function Button({ title, onPress, disabled, color = ui.surfaceRaised, emoji, icon, small, accessibilityLabel, style }: Props) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? title} disabled={disabled} onPress={onPress} style={[styles.outline, disabled && styles.disabled, style]}>
      {({ pressed }) => (
        <View style={[styles.face, small && styles.small, { backgroundColor: color }, pressed && styles.pressed]}>
          {emoji ? (
            <IconLabel emoji={emoji} icon={icon} label={title} size={small ? 16 : 22} gap={5} labelStyle={[styles.label, small && styles.smallLabel]} />
          ) : (
            <Text style={[styles.label, small && styles.smallLabel]}>{title}</Text>
          )}
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  outline: { borderWidth: pixel.outline, borderColor: ui.outline, backgroundColor: ui.outline },
  face: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    alignItems: 'center',
    borderWidth: pixel.bevel,
    borderTopColor: ui.bevelLight,
    borderLeftColor: ui.bevelLight,
    borderBottomColor: ui.bevelDark,
    borderRightColor: ui.bevelDark,
  },
  small: { paddingHorizontal: 8, paddingVertical: 2 },
  pressed: {
    borderTopColor: ui.bevelDark,
    borderLeftColor: ui.bevelDark,
    borderBottomColor: ui.bevelLight,
    borderRightColor: ui.bevelLight,
    transform: [{ translateY: 1 }],
  },
  disabled: { opacity: 0.4 },
  label: { color: ui.text, fontSize: 19, textShadowColor: ui.bevelDark, textShadowOffset: { width: 1, height: 1 }, textShadowRadius: 0 },
  smallLabel: { fontSize: 15 },
});
