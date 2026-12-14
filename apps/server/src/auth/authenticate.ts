import type { FastifyRequest } from 'fastify';
import type { PlatformKind } from '@echamps/shared';
import type { Config } from '../config';
import type { Repository } from '../repo/repository';
import type { UserRow } from '../repo/rows';
import { unauthorized } from '../util/errors';
import { InitDataError, validateInitData, type InitDataUser } from './initData';

export interface AuthContext {
  user: UserRow;
  platform: PlatformKind;
  startParam: string | null;
}

/**
 * Заголовок Authorization:
 *   tma <initData>  — Telegram Mini App
 *   max <initData>  — MAX
 *   dev <base64url(JSON пользователя)> — только при DEV_AUTH=true (локальная разработка)
 */
export function authenticate(req: FastifyRequest, config: Config, repo: Repository): AuthContext {
  const header = req.headers.authorization;
  if (!header) throw unauthorized('Откройте приложение через бота e-Champs в Telegram или MAX');
  const space = header.indexOf(' ');
  const scheme = header.slice(0, space).toLowerCase();
  const value = header.slice(space + 1).trim();

  if (scheme === 'tma' || scheme === 'max') {
    const platform: PlatformKind = scheme === 'tma' ? 'telegram' : 'max';
    const token = platform === 'telegram' ? config.TELEGRAM_BOT_TOKEN : config.MAX_BOT_TOKEN;
    if (!token) throw unauthorized(`Вход через ${platform === 'telegram' ? 'Telegram' : 'MAX'} не настроен`);
    try {
      const data = validateInitData(value, token, { maxAgeSeconds: config.INIT_DATA_MAX_AGE });
      return { user: upsert(repo, platform, data.user), platform, startParam: data.startParam };
    } catch (err) {
      if (err instanceof InitDataError) throw unauthorized(err.message, `init_data_${err.reason}`);
      throw err;
    }
  }

  if (scheme === 'dev' && config.DEV_AUTH) {
    let user: InitDataUser;
    try {
      user = JSON.parse(Buffer.from(value, 'base64url').toString('utf8')) as InitDataUser;
    } catch {
      throw unauthorized('Некорректный dev-токен');
    }
    return { user: upsert(repo, 'web', user), platform: 'web', startParam: null };
  }

  throw unauthorized('Неподдерживаемый способ входа');
}

function upsert(repo: Repository, platform: PlatformKind, u: InitDataUser): UserRow {
  const firstName = (u.first_name ?? '').trim() || (u.username ? `@${u.username}` : 'Участник');
  return repo.upsertPlatformUser({
    platform,
    externalId: String(u.id),
    firstName: firstName.slice(0, 64),
    lastName: u.last_name?.trim().slice(0, 64) || null,
    username: u.username ?? null,
    photoUrl: u.photo_url && /^https:\/\//.test(u.photo_url) ? u.photo_url : null,
  });
}
