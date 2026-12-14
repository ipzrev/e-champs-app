import { z } from 'zod';

const bool = z
  .union([z.boolean(), z.string()])
  .optional()
  .transform((v) => v === true || v === 'true' || v === '1');

const optional = z
  .string()
  .optional()
  .transform((v) => (v && v.trim() !== '' ? v.trim() : undefined));

const schema = z.object({
  NODE_ENV: z.string().default('production'),
  PORT: z.coerce.number().int().default(8080),
  HOST: z.string().default('0.0.0.0'),
  /** Публичный HTTPS-адрес этого сервера, например https://api.echamps.ru */
  PUBLIC_URL: z.string().url().default('http://localhost:8080'),
  /** Адрес мини-приложения (фронтенда), например https://user.github.io/echamps/ */
  WEB_APP_URL: z.string().url().default('http://localhost:5173'),
  /** Разрешённые источники CORS через запятую; по умолчанию — origin WEB_APP_URL. */
  CORS_ORIGINS: optional,
  /** Путь к собранному фронтенду, если сервер должен отдавать его сам. */
  WEB_DIST: optional,
  DATABASE_PATH: z.string().default('./data/echamps.sqlite'),
  UPLOAD_DIR: z.string().default('./data/uploads'),
  INIT_DATA_MAX_AGE: z.coerce.number().int().default(86400),

  TELEGRAM_BOT_TOKEN: optional,
  TELEGRAM_WEBHOOK_SECRET: optional,
  TELEGRAM_PAYMENT_PROVIDER_TOKEN: optional,

  MAX_BOT_TOKEN: optional,
  MAX_WEBHOOK_SECRET: optional,
  MAX_BOT_USERNAME: optional,

  YOOKASSA_SHOP_ID: optional,
  YOOKASSA_SECRET_KEY: optional,

  PAYMENTS_MOCK: bool,
  DEV_AUTH: bool,
});

export type Config = z.output<typeof schema> & { corsOrigins: string[] };

export function loadConfig(env: Record<string, string | undefined> = process.env): Config {
  const parsed = schema.safeParse(env);
  if (!parsed.success) {
    const details = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Некорректная конфигурация: ${details}`);
  }
  const c = parsed.data;
  if (c.DEV_AUTH && c.NODE_ENV === 'production') {
    throw new Error('DEV_AUTH нельзя включать при NODE_ENV=production');
  }
  const corsOrigins = (c.CORS_ORIGINS ?? new URL(c.WEB_APP_URL).origin)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return { ...c, corsOrigins };
}
