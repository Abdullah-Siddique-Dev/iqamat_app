import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { useMe } from '@/api/auth';
import { ApiError } from '@/api/client';
import { ConnectionScreen } from '@/screens/ConnectionScreen';
import { LoadingScreen } from '@/screens/LoadingScreen';
import { session, useSessionStatus } from '@/session/session';
import { colors } from '@/theme/theme';

/** Retry once when the network drops. An answer from the server is final. */
const shouldRetry = (failures: number, error: Error) => !(error instanceof ApiError) && failures < 1;

export default function RootLayout() {
  const [queryClient] = useState(
    () => new QueryClient({ defaultOptions: { queries: { retry: shouldRetry, staleTime: 30_000 } } }),
  );
  return (
    <QueryClientProvider client={queryClient}>
      <StatusBar style="light" />
      <Navigator queryClient={queryClient} />
    </QueryClientProvider>
  );
}

/** Shows only the screens that fit the person. The API enforces access; this is display. */
function Navigator({ queryClient }: { queryClient: QueryClient }) {
  const status = useSessionStatus();
  const signedIn = status === 'signedIn';
  const me = useMe(signedIn);

  useEffect(() => {
    void session.restore();
  }, []);
  useEffect(() => {
    // On sign-out, nothing of the last person stays in memory.
    return signedIn ? () => queryClient.clear() : undefined;
  }, [signedIn, queryClient]);

  if (status === 'restoring' || (signedIn && me.isPending)) return <LoadingScreen />;
  if (signedIn && !me.data) return <ConnectionScreen error={me.error} onRetry={() => void me.refetch()} />;

  const approved = signedIn && me.data?.status === 'approved' && me.data.roleKey !== null;
  const home = !signedIn ? '(auth)/sign-in' : approved ? '(app)/index' : '(pending)/waiting';
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
      <Stack.Protected guard={!signedIn} redirectTo={home}>
        <Stack.Screen name="(auth)/sign-in" />
        <Stack.Screen name="(auth)/sign-up" />
        <Stack.Screen name="(auth)/verify-email" />
        <Stack.Screen name="(auth)/reset-password" />
      </Stack.Protected>
      <Stack.Protected guard={signedIn && !approved} redirectTo={home}>
        <Stack.Screen name="(pending)/waiting" />
      </Stack.Protected>
      <Stack.Protected guard={approved} redirectTo={home}>
        <Stack.Screen name="(app)/index" />
      </Stack.Protected>
    </Stack>
  );
}
