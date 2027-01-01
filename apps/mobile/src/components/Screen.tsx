import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { strings } from '@/i18n/en';
import { colors, fontSize, spacing } from '@/theme/theme';
import { Button } from './Button';

interface ScreenProps {
  title: string;
  /** `page` starts at the top and can go back. `form` is centred and stands alone. */
  kind?: 'form' | 'page';
  children: ReactNode;
}

/** Title and content, scrollable, above the keyboard and inside the safe area. */
export function Screen({ title, kind = 'form', children }: ScreenProps) {
  const router = useRouter();
  const page = kind === 'page';
  return (
    <SafeAreaView style={styles.fill}>
      <KeyboardAvoidingView behavior="padding" style={styles.fill}>
        <ScrollView contentContainerStyle={[styles.content, page && styles.page]} keyboardShouldPersistTaps="handled">
          {page && (
            <View style={styles.back}>
              <Button
                kind="link"
                label={strings.common.back}
                onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
              />
            </View>
          )}
          <Text accessibilityRole="header" style={styles.title}>
            {title}
          </Text>
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: colors.bg },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    gap: spacing.lg,
    padding: spacing.xl,
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
  },
  page: { justifyContent: 'flex-start' },
  back: { alignSelf: 'flex-start' },
  title: { color: colors.text, fontSize: fontSize.xxl, fontWeight: '700' },
});
