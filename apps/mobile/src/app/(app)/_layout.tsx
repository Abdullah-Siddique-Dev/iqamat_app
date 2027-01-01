import { Stack } from 'expo-router';
import { colors } from '@/theme/theme';

/** Opening a link to an inner screen still leaves the home screen behind it. */
export const unstable_settings = { anchor: 'index' };

/** Screens for approved people. A screen somebody may not use shows the refusal of the API. */
export default function AppLayout() {
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }} />;
}
