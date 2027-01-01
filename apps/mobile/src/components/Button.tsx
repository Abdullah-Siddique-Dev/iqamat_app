import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';
import { colors, fontSize, radius, spacing, touchTarget } from '@/theme/theme';

interface ButtonProps {
  label: string;
  onPress: () => void;
  /** `link` is for the less important choices on a screen. */
  kind?: 'primary' | 'link' | 'danger';
  busy?: boolean;
  disabled?: boolean;
}

export function Button({ label, onPress, kind = 'primary', busy = false, disabled = false }: ButtonProps) {
  const primary = kind === 'primary';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: busy || disabled, busy }}
      disabled={busy || disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        primary && styles.primary,
        kind === 'danger' && styles.danger,
        disabled && styles.disabled,
        pressed && (primary ? styles.primaryPressed : styles.otherPressed),
      ]}
    >
      {busy ? (
        <ActivityIndicator color={primary ? colors.onPrimary : colors.primary} />
      ) : (
        <Text style={[styles.label, !primary && styles.linkLabel, kind === 'danger' && styles.dangerLabel]}>{label}</Text>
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
  danger: { borderWidth: 1, borderColor: colors.dangerText },
  disabled: { opacity: 0.5 },
  otherPressed: { backgroundColor: colors.border },
  label: { color: colors.onPrimary, fontSize: fontSize.md, fontWeight: '700', textAlign: 'center' },
  linkLabel: { color: colors.primary },
  dangerLabel: { color: colors.dangerText },
});
