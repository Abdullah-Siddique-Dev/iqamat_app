import { signInSchema } from '@iqamat/contracts';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSignIn } from '@/api/auth';
import { ApiError } from '@/api/client';
import { errorText } from '@/api/errorText';
import { Button } from '@/components/Button';
import { Notice } from '@/components/Notice';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { useForm } from '@/forms/useForm';
import { strings } from '@/i18n/en';
import { unconfirmed } from '@/session/unconfirmed';

export default function SignInScreen() {
  const router = useRouter();
  const { passwordChanged } = useLocalSearchParams<{ passwordChanged?: string }>();
  const form = useForm(signInSchema, { email: '', password: '' });
  const signIn = useSignIn();

  const submit = () => {
    const credentials = form.check();
    if (!credentials) return;
    signIn.mutate(credentials, {
      onError: (error) => {
        if (!(error instanceof ApiError) || error.code !== 'email_not_verified') return;
        unconfirmed.set(credentials);
        router.push('/verify-email');
      },
    });
  };

  const forgot = () => {
    signIn.reset(); // "wrong password" must not greet the person who returns with a new one
    form.set('password', '');
    router.push('/reset-password');
  };

  const toVerify = signIn.error instanceof ApiError && signIn.error.code === 'email_not_verified';
  return (
    <Screen title={strings.signIn.title}>
      {signIn.isError && !toVerify && <Notice kind="error" text={errorText(signIn.error)} />}
      {!signIn.isError && passwordChanged && <Notice kind="info" text={strings.signIn.passwordChanged} />}
      <TextField
        label={strings.fields.email}
        value={form.values.email}
        onChangeText={(value) => form.set('email', value)}
        error={form.errors.email}
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
      />
      <TextField
        label={strings.fields.password}
        value={form.values.password}
        onChangeText={(value) => form.set('password', value)}
        error={form.errors.password}
        password
        autoCapitalize="none"
        autoComplete="current-password"
        onSubmitEditing={submit}
      />
      <Button label={strings.signIn.submit} onPress={submit} busy={signIn.isPending} />
      <Button kind="link" label={strings.signIn.signUp} onPress={() => router.push('/sign-up')} />
      <Button kind="link" label={strings.signIn.forgot} onPress={forgot} />
    </Screen>
  );
}
