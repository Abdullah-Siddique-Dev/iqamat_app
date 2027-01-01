import { strings } from '@/i18n/en';
import { ApiError, NetworkError } from './client';

/** What to tell the person about a failed request. */
export function errorText(error: unknown): string {
  if (error instanceof NetworkError) return strings.errors.unreachable;
  const texts: Record<string, string> = strings.errors;
  return (error instanceof ApiError && texts[error.code]) || strings.errors.unexpected;
}
