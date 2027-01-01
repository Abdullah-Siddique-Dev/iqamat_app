import { type CardOption, editCardSchema } from '@iqamat/contracts';
import { useState } from 'react';
import { useEditCard } from '@/api/admin';
import { useCardOptions } from '@/api/auth';
import { errorText } from '@/api/errorText';
import { Button } from '@/components/Button';
import { CardPicker } from '@/components/CardPicker';
import { Loaded } from '@/components/Loaded';
import { Notice } from '@/components/Notice';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { useForm } from '@/forms/useForm';
import { strings } from '@/i18n/en';

export default function CardsScreen() {
  const cards = useCardOptions();
  const [cardId, setCardId] = useState<number>();
  return (
    <Screen kind="page" title={strings.editCards.title}>
      <Loaded query={cards}>
        {(options) => {
          const card = options.find((option) => option.id === cardId);
          return (
            <>
              <CardPicker
                label={strings.person.cardTitle}
                cards={options}
                selectedId={cardId}
                onSelect={setCardId}
                hint={strings.editCards.hint}
              />
              {card && <CardForm key={card.id} card={card} />}
            </>
          );
        }}
      </Loaded>
    </Screen>
  );
}

function CardForm({ card }: { card: CardOption }) {
  const form = useForm(editCardSchema, { name: card.name, description: card.description ?? '' });
  const edit = useEditCard(card.id);
  const submit = () => {
    const input = form.check();
    if (input) edit.mutate(input, { onError: form.showServerErrors });
  };
  return (
    <>
      {edit.error && <Notice kind="error" text={errorText(edit.error)} />}
      {edit.isSuccess && <Notice kind="info" text={strings.editCards.saved} />}
      <TextField
        label={strings.editCards.name}
        value={form.values.name}
        onChangeText={(value) => form.set('name', value)}
        error={form.errors.name}
      />
      <TextField
        label={strings.editCards.description}
        value={form.values.description}
        onChangeText={(value) => form.set('description', value)}
        error={form.errors.description}
        multiline
      />
      <Button label={strings.editCards.save} onPress={submit} busy={edit.isPending} />
    </>
  );
}
