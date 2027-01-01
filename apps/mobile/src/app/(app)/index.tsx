import { useMe } from '@/api/auth';
import { signOut } from '@/api/client';
import { Body } from '@/components/Body';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { strings } from '@/i18n/en';

/** Placeholder home. Phase 9 builds the dashboards. */
export default function HomeScreen() {
  const { data: me } = useMe(true);
  if (!me) return null; // the root layout shows this screen only for a loaded, approved person
  return (
    <Screen title={strings.home.welcome(me.fullName)}>
      {me.roleKey && <Body>{strings.roles[me.roleKey]}</Body>}
      <Body>{strings.home.comingSoon}</Body>
      <Button kind="link" label={strings.common.signOut} onPress={() => void signOut()} />
    </Screen>
  );
}
