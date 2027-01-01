import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, type TextInputProps, View } from 'react-native';
import { strings } from '@/i18n/en';
import { colors, fontSize, radius, spacing, touchTarget } from '@/theme/theme';

interface TextFieldProps extends Omit<TextInputProps, 'style' | 'secureTextEntry' | 'placeholder'> {
  label: string;
  hint?: string;
  error?: string;
  password?: boolean;
}

export function TextField({ label, hint, error, password = false, ...input }: TextFieldProps) {
  const [hidden, setHidden] = useState(password);
  const note = error ?? hint;
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <View style={[styles.box, error !== undefined && styles.boxError]}>
        <TextInput
          {...input}
          accessibilityLabel={label}
          accessibilityHint={note}
          secureTextEntry={hidden}
          selectionColor={colors.primary}
          style={styles.input}
        />
        {password && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${hidden ? strings.common.show : strings.common.hide}: ${label}`}
            onPress={() => setHidden(!hidden)}
            style={styles.toggle}
          >
            <Text style={styles.toggleLabel}>{hidden ? strings.common.show : strings.common.hide}</Text>
          </Pressable>
        )}
      </View>
      {note !== undefined && (
        <Text accessibilityLiveRegion={error ? 'polite' : 'none'} style={[styles.note, error !== undefined && styles.error]}>
          {note}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: spacing.xs },
  label: { color: colors.text, fontSize: fontSize.sm, fontWeight: '700' },
  box: {
    flexDirection: 'row',
    minHeight: touchTarget,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.inputBorder,
    backgroundColor: colors.surface,
  },
  boxError: { borderColor: colors.dangerText },
  input: { flex: 1, minWidth: 0, paddingHorizontal: spacing.md, color: colors.text, fontSize: fontSize.md },
  toggle: { minWidth: touchTarget, justifyContent: 'center', alignItems: 'center', paddingHorizontal: spacing.md },
  toggleLabel: { color: colors.primary, fontSize: fontSize.sm, fontWeight: '700' },
  note: { color: colors.textMuted, fontSize: fontSize.sm },
  error: { color: colors.dangerText },
});
