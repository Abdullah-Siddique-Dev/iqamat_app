import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, fontSize, radius, spacing, touchTarget } from '@/theme/theme';

interface ListItemProps {
  title: string;
  note?: string;
  /** How many wait behind this item. */
  count?: number;
  onPress: () => void;
}

export function ListItem({ title, note, count = 0, onPress }: ListItemProps) {
  const label = [title, note, count > 0 ? String(count) : undefined].filter(Boolean).join(', ');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.item, pressed && styles.pressed]}
    >
      <View style={styles.texts}>
        <Text style={styles.title}>{title}</Text>
        {note !== undefined && <Text style={styles.note}>{note}</Text>}
      </View>
      {count > 0 && <Text style={styles.count}>{count}</Text>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: touchTarget,
    padding: spacing.md,
    borderRadius: radius.card,
    backgroundColor: colors.surface,
  },
  pressed: { backgroundColor: colors.border },
  texts: { flex: 1, gap: spacing.xs },
  title: { color: colors.text, fontSize: fontSize.md, fontWeight: '700' },
  note: { color: colors.textMuted, fontSize: fontSize.sm },
  count: {
    minWidth: 28,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radius.card,
    overflow: 'hidden',
    backgroundColor: colors.primary,
    color: colors.onPrimary,
    fontSize: fontSize.sm,
    fontWeight: '700',
    textAlign: 'center',
  },
});
