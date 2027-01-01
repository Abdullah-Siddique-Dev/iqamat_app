import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { strings } from '@/i18n/en';
import { colors } from '@/theme/theme';

export function LoadingScreen() {
  return (
    <View style={styles.screen}>
      <ActivityIndicator accessibilityLabel={strings.common.loading} color={colors.primary} size="large" />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.bg },
});
