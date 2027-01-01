import { useMe } from '@/api/auth';
import { signOut } from '@/api/client';
import { errorText } from '@/api/errorText';
import { Body } from '@/components/Body';
import { Button } from '@/components/Button';
import { Notice } from '@/components/Notice';
import { Screen } from '@/components/Screen';
import { strings } from '@/i18n/en';

/** The only screen before approval: status and sign-out (prd.md J4). */
export default function WaitingScreen() {
  const me = useMe(true);
  const rejected = me.data?.status === 'rejected';
  return (
    <Screen title={rejected ? strings.waiting.rejectedTitle : strings.waiting.title}>
      <Body>{rejected ? strings.waiting.rejectedBody : strings.waiting.body}</Body>
      {me.isRefetchError && <Notice kind="error" text={errorText(me.error)} />}
      {!rejected && <Button label={strings.waiting.check} onPress={() => void me.refetch()} busy={me.isFetching} />}
      <Button kind="link" label={strings.common.signOut} onPress={() => void signOut()} />
    </Screen>
  );
}
