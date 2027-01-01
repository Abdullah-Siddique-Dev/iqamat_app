import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, fontSize, radius, spacing } from '@/theme/theme';

/** A titled box for one subject. */
export function Panel({ title, note, children }: { title: string; note?: string; children?: ReactNode }) {
  return (
    <View style={styles.panel}>
      <Text accessibilityRole="header" style={styles.title}>
        {title}
      </Text>
      {note !== undefined && <Text style={styles.note}>{note}</Text>}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { gap: spacing.md, padding: spacing.lg, borderRadius: radius.card, backgroundColor: colors.surface },
  title: { color: colors.text, fontSize: fontSize.lg, fontWeight: '700' },
  note: { color: colors.textMuted, fontSize: fontSize.sm, lineHeight: 20 },
});
