import { useState } from 'react';
import { usePeople } from '@/api/admin';
import { ChoiceGroup } from '@/components/ChoiceGroup';
import { PagedList } from '@/components/PagedList';
import { PersonItem } from '@/components/PersonItem';
import { Screen } from '@/components/Screen';
import { strings } from '@/i18n/en';

const OPTIONS = (['pending', 'rejected'] as const).map((value) => ({ value, label: strings.userStatus[value] }));

export default function SignUpsScreen() {
  const [status, setStatus] = useState<'pending' | 'rejected'>('pending');
  const people = usePeople({ status });
  return (
    <Screen kind="page" title={strings.signUps.title}>
      <ChoiceGroup label={strings.signUps.show} options={OPTIONS} selected={status} onSelect={setStatus} />
      <PagedList query={people} empty={strings.signUps.empty[status]}>
        {(person) => <PersonItem person={person} />}
      </PagedList>
    </Screen>
  );
}
