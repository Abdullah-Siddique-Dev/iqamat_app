import { useAskDeletion, useDeletionRequest } from '@/api/admin';
import { useMe } from '@/api/auth';
import { signOut } from '@/api/client';
import { errorText } from '@/api/errorText';
import { Button } from '@/components/Button';
import { ConfirmButton } from '@/components/ConfirmButton';
import { Loaded } from '@/components/Loaded';
import { Notice } from '@/components/Notice';
import { Panel } from '@/components/Panel';
import { Screen } from '@/components/Screen';
import { day } from '@/i18n/dates';
import { strings } from '@/i18n/en';

export default function AccountScreen() {
  const { data: me } = useMe(true);
  if (!me) return null; // the root layout shows this screen only for a loaded, approved person
  return (
    <Screen kind="page" title={strings.account.title}>
      <Panel title={me.fullName} note={me.email} />
      <Button label={strings.common.signOut} onPress={() => void signOut()} />
      {me.roleKey === 'md' ? <Panel title={strings.account.delete} note={strings.account.mdStays} /> : <Deletion />}
    </Screen>
  );
}

function Deletion() {
  const request = useDeletionRequest();
  const ask = useAskDeletion();
  return (
    <Loaded query={request}>
      {({ requestedAt }) =>
        requestedAt ? (
          <Panel title={strings.account.delete} note={strings.account.asked(day(requestedAt))}>
            {ask.error && <Notice kind="error" text={errorText(ask.error)} />}
            <Button kind="link" label={strings.account.withdraw} onPress={() => ask.mutate(false)} busy={ask.isPending} />
          </Panel>
        ) : (
          <Panel title={strings.account.delete} note={strings.account.deleteNote}>
            <ConfirmButton
              danger
              label={strings.account.ask}
              title={strings.account.askTitle}
              text={strings.account.askText}
              change={{ ...ask, mutate: (_input, options) => ask.mutate(true, options) }}
            />
          </Panel>
        )
      }
    </Loaded>
  );
}
