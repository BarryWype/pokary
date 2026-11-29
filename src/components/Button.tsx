import { Pressable, StyleSheet, View, type ImageSourcePropType } from 'react-native';

import { colors, pixel } from '@/theme';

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
};

/** A pixel-art button: square, outlined, bevelled; the bevel flips while pressed. */
export function Button({ title, onPress, disabled, color = colors.wood, emoji, icon, small, accessibilityLabel }: Props) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? title} disabled={disabled} onPress={onPress} style={[styles.outline, disabled && styles.disabled]}>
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
  outline: { borderWidth: pixel.outline, borderColor: colors.ink, backgroundColor: colors.ink },
  face: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    alignItems: 'center',
    borderWidth: pixel.bevel,
    borderTopColor: colors.bevelLight,
    borderLeftColor: colors.bevelLight,
    borderBottomColor: colors.bevelDark,
    borderRightColor: colors.bevelDark,
  },
  small: { paddingHorizontal: 8, paddingVertical: 2 },
  pressed: {
    borderTopColor: colors.bevelDark,
    borderLeftColor: colors.bevelDark,
    borderBottomColor: colors.bevelLight,
    borderRightColor: colors.bevelLight,
    transform: [{ translateY: 1 }],
  },
  disabled: { opacity: 0.4 },
  label: { color: colors.parchment, fontSize: 19, textShadowColor: colors.bevelDark, textShadowOffset: { width: 1, height: 1 }, textShadowRadius: 0 },
  smallLabel: { fontSize: 15 },
});
