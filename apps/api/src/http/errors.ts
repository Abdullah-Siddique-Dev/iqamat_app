import type { ErrorCode, FieldIssue } from '@iqamat/contracts';

/** An error whose message is safe to show to the client. */
export class AppError extends Error {
  constructor(
    readonly status: number,
    readonly code: ErrorCode,
    message: string,
    readonly details?: FieldIssue[],
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export const notFound = () => new AppError(404, 'not_found', 'Not found');
export const unauthenticated = () => new AppError(401, 'unauthenticated', 'Sign in again');
export const forbidden = () => new AppError(403, 'forbidden', 'You are not allowed to do this');
