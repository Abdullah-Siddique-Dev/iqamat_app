import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';
import { colors, fontSize, radius, spacing, touchTarget } from '@/theme/theme';

interface ButtonProps {
  label: string;
  onPress: () => void;
  /** `link` is for the less important choices on a screen. */
  kind?: 'primary' | 'link';
  busy?: boolean;
}

export function Button({ label, onPress, kind = 'primary', busy = false }: ButtonProps) {
  const primary = kind === 'primary';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: busy, busy }}
      disabled={busy}
      onPress={onPress}
      style={({ pressed }) => [styles.button, primary && styles.primary, pressed && (primary ? styles.primaryPressed : styles.linkPressed)]}
    >
      {busy ? (
        <ActivityIndicator color={primary ? colors.onPrimary : colors.primary} />
      ) : (
        <Text style={[styles.label, !primary && styles.linkLabel]}>{label}</Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: touchTarget,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    borderRadius: radius.control,
  },
  primary: { backgroundColor: colors.primary },
  primaryPressed: { backgroundColor: colors.primaryPressed },
  linkPressed: { backgroundColor: colors.surface },
  label: { color: colors.onPrimary, fontSize: fontSize.md, fontWeight: '700', textAlign: 'center' },
  linkLabel: { color: colors.primary },
});
