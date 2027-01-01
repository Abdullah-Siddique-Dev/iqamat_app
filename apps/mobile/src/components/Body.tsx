import { StyleSheet, Text } from 'react-native';
import { colors, fontSize } from '@/theme/theme';

export function Body({ children }: { children: string }) {
  return <Text style={styles.body}>{children}</Text>;
}

const styles = StyleSheet.create({
  body: { color: colors.text, fontSize: fontSize.md, lineHeight: 24 },
});
