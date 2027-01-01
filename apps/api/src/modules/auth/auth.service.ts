import { randomUUID } from 'node:crypto';
import type {
  CardOption,
  EmailOnly,
  Me,
  ResetPassword,
  Session,
  SignIn,
  SignUp,
  Tokens,
  VerifyEmail,
} from '@iqamat/contracts';
import type { Logger } from 'pino';
import type { Db } from '../../db/db';
import type { Pool } from '../../db/pool';
import { withTx } from '../../db/tx';
import { AppError, unauthenticated } from '../../http/errors';
import type { Mail, Mailer } from '../../mail/mailer';
import { accountExistsMail, resetPasswordMail, verifyEmailMail } from './auth.mails';
import * as repo from './auth.repository';
import { CODE_MINUTES, type CodePurpose, displayCode, hashCode, newCode } from './codes';
import { checkPassword, hashPassword, isOutdatedHash } from './passwords';
import { hashToken, type TokenService } from './tokens';

export interface AuthDeps {
  pool: Pool;
  logger: Logger;
  mailer: Mailer;
  tokens: TokenService;
  codeSecret: string;
}

const invalidCredentials = () => new AppError(401, 'invalid_credentials', 'The email or password is wrong');
const invalidCode = () => new AppError(400, 'invalid_code', 'The code is wrong or has expired');
const toMe = ({ id, email, fullName, status, roleKey }: Me): Me => ({ id, email, fullName, status, roleKey });

export function createAuthService({ pool, logger, mailer, tokens, codeSecret }: AuthDeps) {
  /** Not awaited: the time an email takes would reveal whether the account exists. People can ask for a new code. */
  function deliver(mail: Mail | null): void {
    if (mail) mailer.send(mail).catch((error: unknown) => logger.error({ err: error }, 'email not sent'));
  }

  /** Null when a code went out less than a minute ago. That one still works. */
  async function issueCode(db: Db, userId: string, purpose: CodePurpose): Promise<string | null> {
    if (await repo.wasCodeSentLately(db, userId, purpose)) return null;
    const code = newCode();
    const hash = hashCode(codeSecret, purpose, userId, code);
    await repo.saveCode(db, { userId, purpose, hash, minutes: CODE_MINUTES[purpose] });
    return displayCode(code);
  }

  async function issueTokens(db: Db, userId: string, sessionId: string): Promise<Tokens> {
    const id = randomUUID();
    const refreshToken = await tokens.signRefresh(userId, sessionId, id);
    await repo.saveRefreshToken(db, { id, userId, familyId: sessionId, hash: hashToken(refreshToken) });
    return { accessToken: await tokens.signAccess(userId, sessionId), refreshToken };
  }

  const openSession = async (db: Db, user: Me): Promise<Session> => ({
    ...(await issueTokens(db, user.id, randomUUID())),
    user: toMe(user),
  });

  async function accountWithPassword({ email, password }: SignIn): Promise<repo.Account> {
    const account = await repo.findAccount(pool, email);
    const correct = await checkPassword(account?.passwordHash ?? null, password);
    if (!account || !correct) throw invalidCredentials();
    return account;
  }

  return {
    cardOptions: (): Promise<CardOption[]> => repo.listCardOptions(pool),

    /** Answers the same whether or not the email already has an account. */
    async signUp(input: SignUp): Promise<void> {
      const passwordHash = await hashPassword(input.password);
      const mail = await withTx(pool, async (tx) => {
        if (!(await repo.isActiveCard(tx, input.requestedCardId))) {
          throw new AppError(422, 'validation_failed', 'Some fields are not valid', [
            { path: 'requestedCardId', message: 'card_unavailable' },
          ]);
        }
        const userId = await repo.saveSignUp(tx, input);
        if (!userId) return accountExistsMail(input.email);
        await repo.savePassword(tx, userId, passwordHash);
        const code = await issueCode(tx, userId, 'verify_email');
        return code ? verifyEmailMail(input.email, code, CODE_MINUTES.verify_email) : null;
      });
      deliver(mail);
    },

    async resendVerification({ email }: EmailOnly): Promise<void> {
      const account = await repo.findAccount(pool, email);
      if (!account || account.emailVerified) return;
      const code = await withTx(pool, (tx) => issueCode(tx, account.id, 'verify_email'));
      deliver(code ? verifyEmailMail(account.email, code, CODE_MINUTES.verify_email) : null);
    },

    async verifyEmail(input: VerifyEmail): Promise<Session> {
      const account = await accountWithPassword(input);
      return withTx(pool, async (tx) => {
        if (!account.emailVerified) {
          const hash = hashCode(codeSecret, 'verify_email', account.id, input.code);
          if (!(await repo.useCode(tx, account.id, 'verify_email', hash))) throw invalidCode();
          await repo.confirmEmail(tx, account.id);
        }
        return openSession(tx, account);
      });
    },

    async signIn(input: SignIn): Promise<Session> {
      const account = await accountWithPassword(input);
      if (!account.emailVerified) throw new AppError(403, 'email_not_verified', 'Confirm your email first');
      if (account.passwordHash && isOutdatedHash(account.passwordHash)) {
        await repo.savePassword(pool, account.id, await hashPassword(input.password));
      }
      return openSession(pool, account);
    },

    /** Each refresh token works once. A second use means it was copied, so the whole session ends. */
    async refresh(refreshToken: string): Promise<Tokens> {
      if (!(await tokens.isRefresh(refreshToken))) throw unauthenticated();
      const result = await withTx(pool, async (tx) => {
        const row = await repo.lockRefreshToken(tx, hashToken(refreshToken));
        if (!row?.live) return null;
        if (row.used) {
          await repo.revokeSession(tx, row.familyId);
          return null; // not thrown here: that would roll the revocation back
        }
        await repo.markRefreshTokenUsed(tx, row.id);
        return issueTokens(tx, row.userId, row.familyId);
      });
      if (!result) throw unauthenticated();
      return result;
    },

    signOut: (refreshToken: string): Promise<void> => repo.revokeSessionOfToken(pool, hashToken(refreshToken)),

    async requestPasswordReset({ email }: EmailOnly): Promise<void> {
      const account = await repo.findAccount(pool, email);
      if (!account) return;
      const code = await withTx(pool, (tx) => issueCode(tx, account.id, 'reset_password'));
      deliver(code ? resetPasswordMail(account.email, code, CODE_MINUTES.reset_password) : null);
    },

    async resetPassword({ email, code, newPassword }: ResetPassword): Promise<void> {
      const passwordHash = await hashPassword(newPassword);
      await withTx(pool, async (tx) => {
        const account = await repo.findAccount(tx, email);
        if (!account) throw invalidCode();
        const hash = hashCode(codeSecret, 'reset_password', account.id, code);
        if (!(await repo.useCode(tx, account.id, 'reset_password', hash))) throw invalidCode();
        await repo.savePassword(tx, account.id, passwordHash);
        await repo.confirmEmail(tx, account.id); // the code proves the person reads this mailbox
        await repo.revokeAllSessions(tx, account.id);
      });
    },

    sessionUser: async (accessToken: string): Promise<Me | null> => {
      const claims = await tokens.readAccess(accessToken);
      return claims && repo.findSessionUser(pool, claims.sub, claims.sid);
    },
  };
}
export type AuthService = ReturnType<typeof createAuthService>;
