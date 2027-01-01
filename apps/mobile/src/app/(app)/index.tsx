import { type Href, useRouter } from 'expo-router';
import { useOverview } from '@/api/admin';
import { useMe } from '@/api/auth';
import { errorText } from '@/api/errorText';
import { Body } from '@/components/Body';
import { ListItem } from '@/components/ListItem';
import { Notice } from '@/components/Notice';
import { Screen } from '@/components/Screen';
import { strings } from '@/i18n/en';

/** Home until Phase 9 builds the dashboards: only what the person can open. */
export default function HomeScreen() {
  const router = useRouter();
  const { data: me } = useMe(true);
  const overview = useOverview();
  if (!me) return null; // the root layout shows this screen only for a loaded, approved person

  const { can } = me;
  const waiting = overview.data;
  const entries: { show: boolean; title: string; href: Href; count?: number | null }[] = [
    { show: true, title: strings.myCard.title, href: '/my-card' },
    { show: true, title: strings.account.title, href: '/account' },
    { show: can.decideSignUps, title: strings.signUps.title, href: '/admin/sign-ups', count: waiting?.signUps },
    { show: can.listMembers, title: strings.members.title, href: '/admin/members' },
    { show: can.setCards, title: strings.cardRequests.title, href: '/admin/card-requests', count: waiting?.cardRequests },
    {
      show: can.decideRoleRequests || can.requestRoleChanges,
      title: strings.roleRequests.title,
      href: '/admin/role-requests',
      count: waiting?.roleRequests,
    },
    {
      show: can.deleteUsers,
      title: strings.deletionRequests.title,
      href: '/admin/deletion-requests',
      count: waiting?.deletionRequests,
    },
    { show: can.renameCards, title: strings.editCards.title, href: '/admin/cards' },
    { show: can.viewHistory, title: strings.history.title, href: '/admin/history' },
  ];
  return (
    <Screen title={strings.home.welcome(me.fullName)}>
      {me.roleKey && <Body>{strings.roles[me.roleKey]}</Body>}
      {overview.error && <Notice kind="error" text={errorText(overview.error)} />}
      {entries
        .filter((entry) => entry.show)
        .map(({ title, href, count }) => (
          <ListItem key={title} title={title} count={count ?? undefined} onPress={() => router.push(href)} />
        ))}
    </Screen>
  );
}
