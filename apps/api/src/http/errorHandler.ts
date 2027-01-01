import type { ErrorResponse } from '@iqamat/contracts';
import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError } from 'zod';
import { AppError, notFound } from './errors';

export const notFoundHandler: RequestHandler = (_req, _res, next) => next(notFound());

function toAppError(error: unknown): AppError {
  if (error instanceof AppError) return error;
  if (error instanceof ZodError) {
    const details = error.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message }));
    return new AppError(422, 'validation_failed', 'Some fields are not valid', details);
  }
  // Errors raised by Express while reading the request
  const status = (error as { status?: unknown } | null)?.status;
  if (status === 413) return new AppError(413, 'payload_too_large', 'The request is too large');
  if (typeof status === 'number' && status >= 400 && status < 500) {
    return new AppError(400, 'bad_request', 'The request could not be read');
  }
  return new AppError(500, 'internal', 'Something went wrong');
}

// Express recognises an error handler by its four parameters.
export const errorHandler: ErrorRequestHandler = (error, req, res, next) => {
  const appError = toAppError(error);
  if (appError.status >= 500) req.log.error({ err: error }, 'request failed');
  if (res.headersSent) return next(error);
  const body: ErrorResponse = {
    error: { code: appError.code, message: appError.message, ...(appError.details && { details: appError.details }) },
  };
  res.status(appError.status).json(body);
};
