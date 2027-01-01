import { signUpSchema } from '@iqamat/contracts';
import { useRouter } from 'expo-router';
import { useCardOptions, useSignUp } from '@/api/auth';
import { errorText } from '@/api/errorText';
import { Button } from '@/components/Button';
import { CardPicker } from '@/components/CardPicker';
import { Notice } from '@/components/Notice';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { useForm } from '@/forms/useForm';
import { strings } from '@/i18n/en';
import { LoadingScreen } from '@/screens/LoadingScreen';
import { unconfirmed } from '@/session/unconfirmed';

const empty: { fullName: string; email: string; password: string; requestedCardId: number | undefined } = {
  fullName: '',
  email: '',
  password: '',
  requestedCardId: undefined,
};

export default function SignUpScreen() {
  const router = useRouter();
  const cards = useCardOptions();
  const form = useForm(signUpSchema, empty);
  const signUp = useSignUp();

  const submit = () => {
    const input = form.check();
    if (!input) return;
    signUp.mutate(input, {
      onSuccess: () => {
        unconfirmed.set({ email: input.email, password: input.password });
        router.push('/verify-email');
      },
      onError: form.showServerErrors,
    });
  };

  if (cards.isPending) return <LoadingScreen />;
  if (!cards.data) {
    return (
      <Screen title={strings.signUp.title}>
        <Notice kind="error" text={`${strings.signUp.cardsFailed} ${errorText(cards.error)}`} />
        <Button label={strings.common.retry} onPress={() => void cards.refetch()} busy={cards.isFetching} />
        <Button kind="link" label={strings.signUp.signIn} onPress={() => router.dismissTo('/sign-in')} />
      </Screen>
    );
  }
  return (
    <Screen title={strings.signUp.title}>
      {signUp.isError && <Notice kind="error" text={errorText(signUp.error)} />}
      <TextField
        label={strings.fields.fullName}
        value={form.values.fullName}
        onChangeText={(value) => form.set('fullName', value)}
        error={form.errors.fullName}
        autoCapitalize="words"
        autoComplete="name"
      />
      <TextField
        label={strings.fields.gmail}
        value={form.values.email}
        onChangeText={(value) => form.set('email', value)}
        error={form.errors.email}
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
      />
      <TextField
        label={strings.fields.password}
        hint={strings.fields.passwordHint}
        value={form.values.password}
        onChangeText={(value) => form.set('password', value)}
        error={form.errors.password}
        password
        autoCapitalize="none"
        autoComplete="new-password"
      />
      <CardPicker
        label={strings.fields.card}
        cards={cards.data}
        selectedId={form.values.requestedCardId}
        onSelect={(id) => form.set('requestedCardId', id)}
        error={form.errors.requestedCardId}
        hint={strings.fields.cardHint}
      />
      <Button label={strings.signUp.submit} onPress={submit} busy={signUp.isPending} />
      <Button kind="link" label={strings.signUp.signIn} onPress={() => router.dismissTo('/sign-in')} />
    </Screen>
  );
}
