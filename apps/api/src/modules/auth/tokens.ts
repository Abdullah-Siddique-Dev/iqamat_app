import { createHash } from 'node:crypto';
import { jwtVerify, SignJWT } from 'jose';
import { z } from 'zod';

const ACCESS_TTL = '15m';
export const REFRESH_DAYS = 30;
const ISSUER = 'iqamat-api';

export interface TokenSecrets {
  access: string;
  refresh: string;
}

const accessClaimsSchema = z.object({ sub: z.uuid(), sid: z.uuid() });
export type AccessClaims = z.infer<typeof accessClaimsSchema>;

/** Refresh tokens are found by this hash. They are long and random, so a plain hash is enough. */
export const hashToken = (token: string): Buffer => createHash('sha256').update(token).digest();

/** Signs and checks tokens. No role and no status inside: those are read from the database (architecture.md §4). */
export function createTokens(secrets: TokenSecrets) {
  const accessKey = new TextEncoder().encode(secrets.access);
  const refreshKey = new TextEncoder().encode(secrets.refresh);
  const options = (audience: string) => ({ issuer: ISSUER, audience, algorithms: ['HS256'] });
  const sign = (audience: string, claims: { sub: string; sid: string; jti?: string }, ttl: string, key: Uint8Array) =>
    new SignJWT(claims)
      .setProtectedHeader({ alg: 'HS256' })
      .setIssuer(ISSUER)
      .setAudience(audience)
      .setIssuedAt()
      .setExpirationTime(ttl)
      .sign(key);

  return {
    signAccess: (userId: string, sessionId: string) =>
      sign('access', { sub: userId, sid: sessionId }, ACCESS_TTL, accessKey),
    signRefresh: (userId: string, sessionId: string, tokenId: string) =>
      sign('refresh', { sub: userId, sid: sessionId, jti: tokenId }, `${REFRESH_DAYS}d`, refreshKey),

    /** Null for anything not signed by us, expired, or of the other kind. */
    async readAccess(token: string): Promise<AccessClaims | null> {
      try {
        return accessClaimsSchema.parse((await jwtVerify(token, accessKey, options('access'))).payload);
      } catch {
        return null;
      }
    },
    async isRefresh(token: string): Promise<boolean> {
      try {
        await jwtVerify(token, refreshKey, options('refresh'));
        return true;
      } catch {
        return false;
      }
    },
  };
}
export type TokenService = ReturnType<typeof createTokens>;
