import type { Mail } from '../../mail/mailer';

const APP = 'Iqamat e Islam';
const IGNORE = 'If you did not ask for this, ignore this email.';

export const verifyEmailMail = (to: string, code: string, minutes: number): Mail => ({
  to,
  subject: `${APP}: confirm your email`,
  text: `Your confirmation code is ${code}\n\nEnter it in the app within ${minutes} minutes.\n${IGNORE}`,
});

export const resetPasswordMail = (to: string, code: string, minutes: number): Mail => ({
  to,
  subject: `${APP}: reset your password`,
  text: `Your password reset code is ${code}\n\nEnter it in the app within ${minutes} minutes.\n${IGNORE}`,
});

export const accountExistsMail = (to: string): Mail => ({
  to,
  subject: `${APP}: you already have an account`,
  text: `Somebody tried to sign up with this email, but it already has an account.\n\nSign in, or use "Forgot password" in the app.\n${IGNORE}`,
});
