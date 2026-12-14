import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Проверка подписи initData мини-приложений.
 *
 * Telegram и MAX используют одинаковый алгоритм:
 *   secret_key = HMAC_SHA256(key = "WebAppData", message = bot_token)
 *   data_check_string = пары key=value (кроме hash), отсортированные по ключу, через "\n"
 *   hash = hex(HMAC_SHA256(key = secret_key, message = data_check_string))
 *
 * Telegram: https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app
 * MAX:      https://dev.max.ru/docs/webapps/validation
 */

export interface InitDataUser {
  id: number | string;
  first_name?: string;
  last_name?: string;
  username?: string;
  photo_url?: string;
  language_code?: string;
}

export interface ValidatedInitData {
  user: InitDataUser;
  authDate: number;
  startParam: string | null;
  fields: Record<string, string>;
}

export class InitDataError extends Error {
  constructor(
    message: string,
    readonly reason: 'format' | 'signature' | 'expired' | 'user',
  ) {
    super(message);
  }
}

export function parseInitData(raw: string): Map<string, string> {
  const params = new URLSearchParams(raw);
  const map = new Map<string, string>();
  for (const [key, value] of params) {
    if (map.has(key)) throw new InitDataError(`Поле ${key} повторяется`, 'format');
    map.set(key, value);
  }
  return map;
}

export function buildDataCheckString(fields: Map<string, string>): string {
  return [...fields.entries()]
    .filter(([k]) => k !== 'hash')
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, v]) => `${k}=${v}`)
    .join('\n');
}

export function signDataCheckString(dataCheckString: string, botToken: string): string {
  const secret = createHmac('sha256', 'WebAppData').update(botToken).digest();
  return createHmac('sha256', secret).update(dataCheckString).digest('hex');
}

export function validateInitData(
  raw: string,
  botToken: string,
  options: { maxAgeSeconds: number; now?: number },
): ValidatedInitData {
  if (!raw) throw new InitDataError('Пустой initData', 'format');
  const fields = parseInitData(raw);
  const hash = fields.get('hash');
  if (!hash || !/^[0-9a-f]{64}$/i.test(hash)) throw new InitDataError('Нет подписи', 'format');

  const expected = signDataCheckString(buildDataCheckString(fields), botToken);
  const a = Buffer.from(expected, 'hex');
  const b = Buffer.from(hash.toLowerCase(), 'hex');
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    throw new InitDataError('Неверная подпись initData', 'signature');
  }

  const authDate = Number(fields.get('auth_date'));
  if (!Number.isFinite(authDate) || authDate <= 0) throw new InitDataError('Нет auth_date', 'format');
  const now = Math.floor((options.now ?? Date.now()) / 1000);
  if (options.maxAgeSeconds > 0 && now - authDate > options.maxAgeSeconds) {
    throw new InitDataError('Сессия устарела, откройте приложение заново', 'expired');
  }

  const userRaw = fields.get('user');
  if (!userRaw) throw new InitDataError('Нет данных пользователя', 'user');
  let user: InitDataUser;
  try {
    user = JSON.parse(userRaw) as InitDataUser;
  } catch {
    throw new InitDataError('Некорректные данные пользователя', 'user');
  }
  if (user.id === undefined || user.id === null || user.id === '') {
    throw new InitDataError('Нет идентификатора пользователя', 'user');
  }

  return {
    user,
    authDate,
    startParam: fields.get('start_param') ?? null,
    fields: Object.fromEntries(fields),
  };
}

/** Подписать набор полей — используется в тестах и для локальной отладки. */
export function signInitData(fields: Record<string, string>, botToken: string): string {
  const map = new Map(Object.entries(fields));
  const hash = signDataCheckString(buildDataCheckString(map), botToken);
  const params = new URLSearchParams(fields);
  params.set('hash', hash);
  return params.toString();
}
