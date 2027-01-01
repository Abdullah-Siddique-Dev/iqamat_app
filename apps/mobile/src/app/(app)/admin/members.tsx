import { ROLE_KEYS, type RoleKey } from '@iqamat/contracts';
import { useEffect, useState } from 'react';
import { usePeople } from '@/api/admin';
import { ChoiceGroup } from '@/components/ChoiceGroup';
import { PagedList } from '@/components/PagedList';
import { PersonItem } from '@/components/PersonItem';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { strings } from '@/i18n/en';

const ALL = 'all';
const OPTIONS = [
  { value: ALL, label: strings.members.allRoles } as const,
  ...ROLE_KEYS.map((value) => ({ value, label: strings.roles[value] })),
];

/** Waits until typing stops, so a name costs one request and not one per letter. */
function useSettled(value: string): string {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), 300);
    return () => clearTimeout(timer);
  }, [value]);
  return settled;
}

export default function MembersScreen() {
  const [search, setSearch] = useState('');
  const [role, setRole] = useState<RoleKey | typeof ALL>(ALL);
  const people = usePeople({
    status: 'approved',
    search: useSettled(search.trim()),
    roleKey: role === ALL ? undefined : role,
  });
  return (
    <Screen kind="page" title={strings.members.title}>
      <TextField
        label={strings.members.search}
        value={search}
        onChangeText={setSearch}
        maxLength={100}
        autoCapitalize="none"
        autoCorrect={false}
      />
      <ChoiceGroup label={strings.members.role} options={OPTIONS} selected={role} onSelect={setRole} />
      <PagedList query={people} empty={strings.members.empty}>
        {(person) => <PersonItem person={person} />}
      </PagedList>
    </Screen>
  );
}
