import type { CardRequest } from '@iqamat/contracts';
import { useState } from 'react';
import { useCardRequests, useDecideCard } from '@/api/admin';
import { errorText } from '@/api/errorText';
import { Body } from '@/components/Body';
import { Button } from '@/components/Button';
import { Loaded } from '@/components/Loaded';
import { Notice } from '@/components/Notice';
import { Panel } from '@/components/Panel';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { day } from '@/i18n/dates';
import { strings } from '@/i18n/en';

export default function CardRequestsScreen() {
  const requests = useCardRequests();
  return (
    <Screen kind="page" title={strings.cardRequests.title}>
      <Loaded query={requests}>
        {(items) =>
          items.length === 0 ? (
            <Body>{strings.cardRequests.empty}</Body>
          ) : (
            items.map((item) => <Request key={item.id} item={item} />)
          )
        }
      </Loaded>
    </Screen>
  );
}

function Request({ item }: { item: CardRequest }) {
  const decide = useDecideCard();
  const [remarks, setRemarks] = useState('');
  const answer = (approve: boolean) => decide.mutate({ id: item.id, approve, remarks });
  return (
    <Panel
      title={item.personName}
      note={`${item.currentCard ?? strings.myCard.none} → ${item.requestedCard}\n${day(item.createdAt)}`}
    >
      {decide.error && <Notice kind="error" text={errorText(decide.error)} />}
      <TextField label={strings.cardRequests.remarks} value={remarks} onChangeText={setRemarks} maxLength={500} />
      <Button label={strings.common.approve} onPress={() => answer(true)} busy={decide.isPending} />
      <Button kind="danger" label={strings.common.refuse} onPress={() => answer(false)} busy={decide.isPending} />
    </Panel>
  );
}
