import { z } from 'zod';

const postgresUrl = z.url({ protocol: /^postgres(ql)?$/ });
const secret = z.string().min(32);

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']),
    PORT: z.coerce.number().int().min(1).max(65535),
    LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']),
    DATABASE_URL: postgresUrl,
    JWT_ACCESS_SECRET: secret,
    JWT_REFRESH_SECRET: secret,
    EMAIL_CODE_SECRET: secret,
    MAIL_TRANSPORT: z.enum(['file']),
    TRUST_PROXY_HOPS: z.coerce.number().int().min(0).default(0),
    CORS_ORIGINS: z
      .string()
      .default('')
      .transform((value) => value.split(',').map((origin) => origin.trim()).filter(Boolean)),
  })
  // 'file' delivers nothing. Real delivery waits for the email provider (memory.md Q7).
  .refine((env) => env.NODE_ENV !== 'production' || env.MAIL_TRANSPORT !== 'file', { path: ['MAIL_TRANSPORT'] })
  .refine((env) => new Set([env.JWT_ACCESS_SECRET, env.JWT_REFRESH_SECRET, env.EMAIL_CODE_SECRET]).size === 3, {
    path: ['JWT_ACCESS_SECRET, JWT_REFRESH_SECRET, EMAIL_CODE_SECRET (must differ)'],
  });

export type Env = z.infer<typeof envSchema>;

/** Names the broken variables. Never prints their values: they may be secrets. */
export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = envSchema.safeParse(source);
  if (result.success) return result.data;
  const names = [...new Set(result.error.issues.map((issue) => issue.path.join('.')))];
  throw new Error(`Missing or invalid environment variables: ${names.join(', ')}`);
}
