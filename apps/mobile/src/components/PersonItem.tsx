import type { PersonSummary } from '@iqamat/contracts';
import { useRouter } from 'expo-router';
import { strings } from '@/i18n/en';
import { ListItem } from './ListItem';

/** A person in a list; opens everything that can be done for them. */
export function PersonItem({ person }: { person: PersonSummary }) {
  const router = useRouter();
  const role = person.roleKey && strings.roles[person.roleKey];
  return (
    <ListItem
      title={person.fullName}
      note={[role, person.cardName].filter(Boolean).join(' · ')}
      onPress={() => router.push({ pathname: '/admin/people/[id]', params: { id: person.id } })}
    />
  );
}
