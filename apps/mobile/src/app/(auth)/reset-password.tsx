import { emailOnlySchema, resetPasswordSchema } from '@iqamat/contracts';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useRequestReset, useResetPassword } from '@/api/auth';
import { errorText } from '@/api/errorText';
import { Body } from '@/components/Body';
import { Button } from '@/components/Button';
import { Notice } from '@/components/Notice';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { useForm } from '@/forms/useForm';
import { strings } from '@/i18n/en';

export default function ResetPasswordScreen() {
  const [email, setEmail] = useState<string | null>(null);
  return email === null ? <AskEmail onSent={setEmail} /> : <ChoosePassword email={email} />;
}

function AskEmail({ onSent }: { onSent: (email: string) => void }) {
  const router = useRouter();
  const form = useForm(emailOnlySchema, { email: '' });
  const request = useRequestReset();
  const submit = () => {
    const input = form.check();
    if (input) request.mutate(input, { onSuccess: () => onSent(input.email) });
  };
  return (
    <Screen title={strings.reset.title}>
      <Body>{strings.reset.intro}</Body>
      {request.isError && <Notice kind="error" text={errorText(request.error)} />}
      <TextField
        label={strings.fields.email}
        value={form.values.email}
        onChangeText={(value) => form.set('email', value)}
        error={form.errors.email}
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        onSubmitEditing={submit}
      />
      <Button label={strings.reset.request} onPress={submit} busy={request.isPending} />
      <Button kind="link" label={strings.reset.back} onPress={() => router.dismissTo('/sign-in')} />
    </Screen>
  );
}

function ChoosePassword({ email }: { email: string }) {
  const router = useRouter();
  const form = useForm(resetPasswordSchema, { email, code: '', newPassword: '' });
  const reset = useResetPassword();
  const submit = () => {
    const input = form.check();
    if (!input) return;
    reset.mutate(input, {
      onSuccess: () => router.dismissTo({ pathname: '/sign-in', params: { passwordChanged: '1' } }),
      onError: form.showServerErrors,
    });
  };
  return (
    <Screen title={strings.reset.title}>
      <Body>{strings.reset.sent(email)}</Body>
      {reset.isError && <Notice kind="error" text={errorText(reset.error)} />}
      <TextField
        label={strings.fields.code}
        hint={strings.fields.codeHint}
        value={form.values.code}
        onChangeText={(value) => form.set('code', value)}
        error={form.errors.code}
        autoCapitalize="characters"
        autoCorrect={false}
        autoComplete="one-time-code"
      />
      <TextField
        label={strings.fields.newPassword}
        hint={strings.fields.passwordHint}
        value={form.values.newPassword}
        onChangeText={(value) => form.set('newPassword', value)}
        error={form.errors.newPassword}
        password
        autoCapitalize="none"
        autoComplete="new-password"
        onSubmitEditing={submit}
      />
      <Button label={strings.reset.submit} onPress={submit} busy={reset.isPending} />
      <Button kind="link" label={strings.reset.back} onPress={() => router.dismissTo('/sign-in')} />
    </Screen>
  );
}
