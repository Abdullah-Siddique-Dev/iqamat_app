import { StyleSheet, Text, View } from 'react-native';
import { colors, fontSize, radius, spacing } from '@/theme/theme';

/** A message about the whole form or screen. */
export function Notice({ text, kind }: { text: string; kind: 'error' | 'info' }) {
  return (
    <View
      accessibilityRole={kind === 'error' ? 'alert' : undefined}
      accessibilityLiveRegion="polite"
      style={[styles.box, kind === 'error' && styles.errorBox]}
    >
      <Text style={[styles.text, kind === 'error' && styles.errorText]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    padding: spacing.md,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.primary,
    backgroundColor: colors.surface,
  },
  errorBox: { borderColor: colors.dangerText },
  text: { color: colors.text, fontSize: fontSize.sm },
  errorText: { color: colors.dangerText },
});
