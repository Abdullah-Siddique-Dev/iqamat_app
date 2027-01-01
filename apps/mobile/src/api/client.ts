import { type ErrorCode, errorResponseSchema, type FieldIssue, tokensResponseSchema } from '@iqamat/contracts';
import type { z } from 'zod';
import { session } from '@/session/session';
import { apiUrl } from './config';

const TIMEOUT_MS = 15_000;

/** The server answered with an error. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: ErrorCode | 'unknown',
    message: string,
    readonly details: FieldIssue[] = [],
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/** The server did not answer: no internet, wrong address or timeout. */
export class NetworkError extends Error {
  constructor() {
    super('The server could not be reached');
    this.name = 'NetworkError';
  }
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  signal?: AbortSignal;
}

async function send(path: string, { method = 'GET', body, signal }: RequestOptions, token?: string): Promise<unknown> {
  const url = `${apiUrl()}/api/v1${path}`;
  const controller = new AbortController();
  const abort = () => controller.abort();
  const timer = setTimeout(abort, TIMEOUT_MS);
  signal?.addEventListener('abort', abort);
  try {
    let response: Response;
    let answer: unknown;
    try {
      response = await fetch(url, {
        method,
        headers: {
          Accept: 'application/json',
          ...(body !== undefined && { 'Content-Type': 'application/json' }),
          ...(token && { Authorization: `Bearer ${token}` }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: controller.signal,
      });
      answer = response.status === 204 ? null : await response.json().catch(() => null);
    } catch {
      throw new NetworkError();
    }
    if (response.ok) return answer;
    const parsed = errorResponseSchema.safeParse(answer);
    if (!parsed.success) throw new ApiError(response.status, 'unknown', `HTTP ${response.status}`);
    const { code, message, details } = parsed.data.error;
    throw new ApiError(response.status, code, message, details);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}

let renewing: Promise<string> | null = null;

/** One renewal at a time: a refresh token works once, and using it twice ends the session. */
function renewAccessToken(): Promise<string> {
  renewing ??= (async () => {
    const refreshToken = await session.refreshToken();
    try {
      if (!refreshToken) throw new ApiError(401, 'unauthenticated', 'Signed out');
      const answer = await send('/auth/refresh', { method: 'POST', body: { refreshToken } });
      const tokens = tokensResponseSchema.parse(answer).data;
      await session.start(tokens);
      return tokens.accessToken;
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) await session.end();
      throw error;
    }
  })().finally(() => {
    renewing = null;
  });
  return renewing;
}

/** For the endpoints that work without an account. */
export async function publicRequest<T>(path: string, schema: z.ZodType<T>, options: RequestOptions = {}): Promise<T> {
  return schema.parse(await send(path, options));
}

/** As the signed-in person. Renews an expired access token once. */
export async function request<T>(path: string, schema: z.ZodType<T>, options: RequestOptions = {}): Promise<T> {
  const token = session.accessToken() ?? (await renewAccessToken());
  try {
    return schema.parse(await send(path, options, token));
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 401) throw error;
    return schema.parse(await send(path, options, await renewAccessToken()));
  }
}

/** Signs out on this phone at once. The server is told if it can be reached. */
export async function signOut(): Promise<void> {
  await renewing?.catch(() => undefined);
  const refreshToken = await session.refreshToken();
  await session.end();
  if (refreshToken) await send('/auth/sign-out', { method: 'POST', body: { refreshToken } }).catch(() => undefined);
}
