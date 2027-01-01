import { verifyEmailSchema } from '@iqamat/contracts';
import { Redirect, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useResendCode, useVerifyEmail } from '@/api/auth';
import { errorText } from '@/api/errorText';
import { Body } from '@/components/Body';
import { Button } from '@/components/Button';
import { Notice } from '@/components/Notice';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { useForm } from '@/forms/useForm';
import { strings } from '@/i18n/en';
import { unconfirmed } from '@/session/unconfirmed';

export default function VerifyEmailScreen() {
  const router = useRouter();
  const [credentials] = useState(unconfirmed.get);
  const form = useForm(verifyEmailSchema.pick({ code: true }), { code: '' });
  const verify = useVerifyEmail();
  const resend = useResendCode();
  useEffect(() => unconfirmed.clear, []); // forget the password when this screen closes

  if (!credentials) return <Redirect href="/sign-in" />; // signing in leads back here with the password

  const submit = () => {
    const input = form.check();
    if (!input) return;
    resend.reset();
    verify.mutate({ ...credentials, ...input });
  };
  const sendAgain = () => {
    verify.reset();
    resend.mutate({ email: credentials.email });
  };

  const error = verify.error ?? resend.error;
  return (
    <Screen title={strings.verify.title}>
      <Body>{strings.verify.sentTo(credentials.email)}</Body>
      {error && <Notice kind="error" text={errorText(error)} />}
      {resend.isSuccess && <Notice kind="info" text={strings.verify.resent} />}
      <TextField
        label={strings.fields.code}
        hint={strings.fields.codeHint}
        value={form.values.code}
        onChangeText={(value) => form.set('code', value)}
        error={form.errors.code}
        autoCapitalize="characters"
        autoCorrect={false}
        autoComplete="one-time-code"
        onSubmitEditing={submit}
      />
      <Button label={strings.verify.submit} onPress={submit} busy={verify.isPending} />
      <Button kind="link" label={strings.verify.resend} onPress={sendAgain} busy={resend.isPending} />
      <Button kind="link" label={strings.verify.back} onPress={() => router.dismissTo('/sign-in')} />
    </Screen>
  );
}
