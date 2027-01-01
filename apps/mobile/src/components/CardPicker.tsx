import { CARD_TIERS, type CardOption } from '@iqamat/contracts';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, fontSize, radius, spacing, touchTarget } from '@/theme/theme';

interface CardPickerProps {
  label: string;
  cards: CardOption[];
  selectedId: number | undefined;
  onSelect: (id: number) => void;
  error?: string;
  /** Shown until a card with a description is chosen. */
  hint?: string;
}

/** One row per tier. Shows the card's name, because the admin can rename cards. */
export function CardPicker({ label, cards, selectedId, onSelect, error, hint }: CardPickerProps) {
  const selected = cards.find((card) => card.id === selectedId);
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={styles.group}>
      <Text style={styles.label}>{label}</Text>
      {CARD_TIERS.map((tier) => (
        <View key={tier} style={styles.row}>
          {cards
            .filter((card) => card.tier === tier)
            .map((card) => {
              const checked = card.id === selectedId;
              return (
                <Pressable
                  key={card.id}
                  accessibilityRole="radio"
                  accessibilityLabel={card.name}
                  accessibilityState={{ checked }}
                  onPress={() => onSelect(card.id)}
                  style={[styles.card, checked && styles.checked]}
                >
                  <Text style={[styles.name, checked && styles.checkedName]}>{card.name}</Text>
                </Pressable>
              );
            })}
        </View>
      ))}
      <Text accessibilityLiveRegion="polite" style={[styles.note, error !== undefined && styles.error]}>
        {error ?? selected?.description ?? hint}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: spacing.sm },
  label: { color: colors.text, fontSize: fontSize.sm, fontWeight: '700' },
  row: { flexDirection: 'row', gap: spacing.sm },
  card: {
    flex: 1,
    minHeight: touchTarget,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.xs,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.inputBorder,
    backgroundColor: colors.surface,
  },
  checked: { borderColor: colors.primary, backgroundColor: colors.primary },
  name: { color: colors.text, fontSize: fontSize.xs, textAlign: 'center' },
  checkedName: { color: colors.onPrimary, fontWeight: '700' },
  note: { color: colors.textMuted, fontSize: fontSize.sm },
  error: { color: colors.dangerText },
});
