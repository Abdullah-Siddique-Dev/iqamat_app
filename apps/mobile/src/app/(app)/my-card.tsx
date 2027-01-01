import type { MyCard } from '@iqamat/contracts';
import { useState } from 'react';
import { useMyCard, useRequestCard } from '@/api/admin';
import { useCardOptions } from '@/api/auth';
import { errorText } from '@/api/errorText';
import { Button } from '@/components/Button';
import { CardPicker } from '@/components/CardPicker';
import { Loaded } from '@/components/Loaded';
import { Notice } from '@/components/Notice';
import { Panel } from '@/components/Panel';
import { Screen } from '@/components/Screen';
import { day } from '@/i18n/dates';
import { strings } from '@/i18n/en';

export default function MyCardScreen() {
  const card = useMyCard();
  return (
    <Screen kind="page" title={strings.myCard.title}>
      <Loaded query={card}>
        {(mine) => (
          <>
            <Panel title={mine.cardName ?? strings.myCard.none} note={strings.myCard.about} />
            {mine.lastRequest && (
              <Panel
                title={strings.myCard.lastRequest(mine.lastRequest.cardName)}
                note={[strings.requestStatus[mine.lastRequest.status], mine.lastRequest.remarks].filter(Boolean).join('. ')}
              />
            )}
            <NextCard mine={mine} />
          </>
        )}
      </Loaded>
    </Screen>
  );
}

function NextCard({ mine }: { mine: MyCard }) {
  const cards = useCardOptions();
  const ask = useRequestCard();
  const [cardId, setCardId] = useState<number>();
  if (mine.lastRequest?.status === 'pending') return null;
  if (mine.requestFrom) return <Notice kind="info" text={strings.myCard.wait(day(mine.requestFrom))} />;
  return (
    <Panel title={strings.myCard.ask} note={strings.myCard.askNote}>
      <Loaded query={cards}>
        {(options) => (
          <>
            {ask.error && <Notice kind="error" text={errorText(ask.error)} />}
            <CardPicker
              label={strings.myCard.newCard}
              cards={options.filter((option) => option.id !== mine.cardId)}
              selectedId={cardId}
              onSelect={setCardId}
            />
            <Button
              label={strings.myCard.send}
              onPress={() => cardId !== undefined && ask.mutate(cardId)}
              busy={ask.isPending}
              disabled={cardId === undefined}
            />
          </>
        )}
      </Loaded>
    </Panel>
  );
}
