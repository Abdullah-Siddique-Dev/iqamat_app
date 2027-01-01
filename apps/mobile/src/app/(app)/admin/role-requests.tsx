import type { RoleRequest } from '@iqamat/contracts';
import { useDecideRole, useRoleRequests } from '@/api/admin';
import { useMe } from '@/api/auth';
import { errorText } from '@/api/errorText';
import { Body } from '@/components/Body';
import { Button } from '@/components/Button';
import { Loaded } from '@/components/Loaded';
import { Notice } from '@/components/Notice';
import { Panel } from '@/components/Panel';
import { Screen } from '@/components/Screen';
import { day } from '@/i18n/dates';
import { strings } from '@/i18n/en';

/** The MD decides here. The HR Head sees what became of their requests. */
export default function RoleRequestsScreen() {
  const requests = useRoleRequests();
  return (
    <Screen kind="page" title={strings.roleRequests.title}>
      <Loaded query={requests}>
        {(items) =>
          items.length === 0 ? (
            <Body>{strings.roleRequests.empty}</Body>
          ) : (
            items.map((item) => <Request key={item.id} item={item} />)
          )
        }
      </Loaded>
    </Screen>
  );
}

function Request({ item }: { item: RoleRequest }) {
  const { data: me } = useMe(true);
  const decide = useDecideRole();
  const now = item.currentRole ? strings.roles[item.currentRole] : strings.roleRequests.noRole;
  const note = [
    `${now} → ${strings.roles[item.requestedRole]}`,
    strings.roleRequests.from(item.requestedByName ?? strings.history.deleted, day(item.createdAt)),
  ];
  if (!me?.can.decideRoleRequests) {
    return <Panel title={item.personName} note={[...note, strings.requestStatus[item.status]].join('\n')} />;
  }
  return (
    <Panel title={item.personName} note={note.join('\n')}>
      {decide.error && <Notice kind="error" text={errorText(decide.error)} />}
      <Button
        label={strings.common.approve}
        onPress={() => decide.mutate({ id: item.id, approve: true })}
        busy={decide.isPending}
      />
      <Button
        kind="danger"
        label={strings.common.refuse}
        onPress={() => decide.mutate({ id: item.id, approve: false })}
        busy={decide.isPending}
      />
    </Panel>
  );
}
