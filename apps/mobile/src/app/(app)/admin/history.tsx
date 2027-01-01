import type { HistoryEntry, PermissionKey, RoleKey } from '@iqamat/contracts';
import { useHistory } from '@/api/admin';
import { PagedList } from '@/components/PagedList';
import { Panel } from '@/components/Panel';
import { Screen } from '@/components/Screen';
import { moment } from '@/i18n/dates';
import { strings } from '@/i18n/en';

const roleName = (key: string | null | undefined) => (key ? (strings.roles[key as RoleKey] ?? key) : strings.roleRequests.noRole);
const cardName = (name: string | null | undefined) => name ?? strings.myCard.none;

function whatChanged({ action, details: { from, to, card } }: HistoryEntry): string | null {
  switch (action) {
    case 'user_approved':
      return `${roleName(to)} · ${cardName(card)}`;
    case 'role_changed':
    case 'role_request_rejected':
      return `${roleName(from)} → ${roleName(to)}`;
    case 'card_changed':
    case 'card_request_rejected':
    case 'card_edited':
      return `${cardName(from)} → ${cardName(to)}`;
    case 'permission_granted':
    case 'permission_revoked':
      return strings.permissions[to as PermissionKey] ?? to ?? null;
    case 'user_deleted':
      return roleName(from);
    case 'user_rejected':
      return null;
  }
}

function heading({ action, subjectName }: HistoryEntry): string {
  const what = strings.history.actions[action];
  if (action === 'user_deleted') return what; // the name went with the account
  return `${what}: ${subjectName ?? strings.history.deleted}`;
}

export default function HistoryScreen() {
  const history = useHistory();
  return (
    <Screen kind="page" title={strings.history.title}>
      <PagedList query={history} empty={strings.history.empty}>
        {(entry) => (
          <Panel
            title={heading(entry)}
            note={[
              whatChanged(entry),
              entry.requested && strings.history.requestedBy(entry.requestedByName ?? strings.history.deleted),
              strings.history.by(entry.actorName ?? strings.history.deletedOrSystem),
              moment(entry.createdAt),
            ]
              .filter(Boolean)
              .join('\n')}
          />
        )}
      </PagedList>
    </Screen>
  );
}
