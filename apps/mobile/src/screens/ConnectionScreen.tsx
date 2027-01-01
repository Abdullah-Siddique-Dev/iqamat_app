import { signOut } from '@/api/client';
import { errorText } from '@/api/errorText';
import { Button } from '@/components/Button';
import { Notice } from '@/components/Notice';
import { Screen } from '@/components/Screen';
import { strings } from '@/i18n/en';

/** Signed in, but the account could not be loaded. Being offline must not sign anybody out. */
export function ConnectionScreen({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  return (
    <Screen title={strings.appName}>
      <Notice kind="error" text={errorText(error)} />
      <Button label={strings.common.retry} onPress={onRetry} />
      <Button kind="link" label={strings.common.signOut} onPress={() => void signOut()} />
    </Screen>
  );
}
