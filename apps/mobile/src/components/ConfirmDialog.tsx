import { Modal, StyleSheet, Text, View } from 'react-native';
import { errorText } from '@/api/errorText';
import { strings } from '@/i18n/en';
import { colors, fontSize, radius, spacing } from '@/theme/theme';
import { Button } from './Button';
import { Notice } from './Notice';

interface ConfirmDialogProps {
  /** Names the action and the person. */
  title: string;
  text: string;
  confirm: string;
  danger?: boolean;
  busy: boolean;
  error: unknown;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({ title, text, confirm, danger, busy, error, onConfirm, onCancel }: ConfirmDialogProps) {
  return (
    <Modal transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.backdrop}>
        <View accessibilityViewIsModal style={styles.box}>
          <Text accessibilityRole="header" style={styles.title}>
            {title}
          </Text>
          <Text style={styles.text}>{text}</Text>
          {error !== null && <Notice kind="error" text={errorText(error)} />}
          <Button kind={danger ? 'danger' : 'primary'} label={confirm} onPress={onConfirm} busy={busy} />
          <Button kind="link" label={strings.common.cancel} onPress={onCancel} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'center', padding: spacing.xl, backgroundColor: 'rgba(0, 0, 0, 0.6)' },
  box: {
    gap: spacing.lg,
    padding: spacing.xl,
    width: '100%',
    maxWidth: 432,
    alignSelf: 'center',
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  title: { color: colors.text, fontSize: fontSize.lg, fontWeight: '700' },
  text: { color: colors.text, fontSize: fontSize.md, lineHeight: 24 },
});
