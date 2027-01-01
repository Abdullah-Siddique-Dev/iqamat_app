import { usePeople } from '@/api/admin';
import { Body } from '@/components/Body';
import { PagedList } from '@/components/PagedList';
import { PersonItem } from '@/components/PersonItem';
import { Screen } from '@/components/Screen';
import { strings } from '@/i18n/en';

export default function DeletionRequestsScreen() {
  const people = usePeople({ status: 'approved', deletionRequested: 'true' });
  return (
    <Screen kind="page" title={strings.deletionRequests.title}>
      <Body>{strings.deletionRequests.about}</Body>
      <PagedList query={people} empty={strings.deletionRequests.empty}>
        {(person) => <PersonItem person={person} />}
      </PagedList>
    </Screen>
  );
}
