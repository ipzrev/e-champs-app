import { platform } from '@/platform';

/**
 * Ссылка на мероприятие для пересылки.
 * Telegram: https://t.me/<бот>/<приложение>?startapp=<id> (VITE_TG_APP_LINK)
 * MAX: ссылка на бота с параметром запуска (VITE_MAX_APP_LINK)
 * Иначе — адрес веб-версии с ?startapp=<id>.
 */
export function eventShareLink(eventId: string): string {
  const tg = import.meta.env.VITE_TG_APP_LINK as string | undefined;
  const max = import.meta.env.VITE_MAX_APP_LINK as string | undefined;
  const base =
    platform.kind === 'telegram' && tg
      ? tg
      : platform.kind === 'max' && max
        ? max
        : `${location.origin}${location.pathname}`;
  const u = new URL(base);
  u.searchParams.set('startapp', eventId);
  return u.toString();
}

export async function shareEvent(eventId: string, title: string): Promise<'shared' | 'copied' | 'failed'> {
  const link = eventShareLink(eventId);
  if (platform.share(link, title)) return 'shared';
  try {
    await navigator.clipboard.writeText(link);
    return 'copied';
  } catch {
    return 'failed';
  }
}
