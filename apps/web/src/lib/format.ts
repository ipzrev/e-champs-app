import { formatMoney } from '@echamps/shared';

const dayMonth = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long' });
const dayMonthShort = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short' });
const weekday = new Intl.DateTimeFormat('ru-RU', { weekday: 'short' });
const time = new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit' });
const full = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });

const sameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/** «12 октября, сб · 09:00» */
export function formatEventDate(startsAt: string, endsAt?: string | null): string {
  const s = new Date(startsAt);
  const base = `${dayMonth.format(s)}, ${weekday.format(s)} · ${time.format(s)}`;
  if (!endsAt) return base;
  const e = new Date(endsAt);
  if (sameDay(s, e)) return `${base}–${time.format(e)}`;
  return `${dayMonth.format(s)} – ${dayMonth.format(e)}`;
}

/** «12 окт» */
export function formatShortDate(iso: string): string {
  return dayMonthShort.format(new Date(iso)).replace('.', '');
}

export function formatFullDate(iso: string): string {
  return full.format(new Date(iso));
}

export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  return `${dayMonth.format(d)}, ${time.format(d)}`;
}

/** «2 часа назад», «вчера», «12 окт» */
export function formatRelative(iso: string, now = Date.now()): string {
  const diff = Math.round((now - Date.parse(iso)) / 1000);
  if (diff < 60) return 'только что';
  if (diff < 3600) return `${Math.floor(diff / 60)} мин назад`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} ч назад`;
  if (diff < 172800) return 'вчера';
  return formatShortDate(iso);
}

/** Склонение: plural(5, ['участник', 'участника', 'участников']) */
export function plural(n: number, forms: [string, string, string]): string {
  const a = Math.abs(n) % 100;
  const b = a % 10;
  if (a > 10 && a < 20) return forms[2];
  if (b > 1 && b < 5) return forms[1];
  if (b === 1) return forms[0];
  return forms[2];
}

export function formatFee(kopecks: number, currency = 'RUB'): string {
  return kopecks === 0 ? 'Бесплатно' : formatMoney(kopecks, currency);
}

export function formatBytes(size: number): string {
  if (size < 1024) return `${size} Б`;
  if (size < 1024 * 1024) return `${Math.round(size / 1024)} КБ`;
  return `${(size / 1024 / 1024).toFixed(1).replace('.', ',')} МБ`;
}

export function fullName(u: { firstName: string; lastName: string | null }): string {
  return [u.firstName, u.lastName].filter(Boolean).join(' ');
}

export function initials(u: { firstName: string; lastName: string | null }): string {
  return ((u.firstName[0] ?? '') + (u.lastName?.[0] ?? '')).toUpperCase();
}

/** Значение для <input type="datetime-local"> из ISO и обратно (в часовом поясе устройства). */
export function toLocalInput(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function fromLocalInput(value: string): string | null {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export function isPast(iso: string): boolean {
  return Date.parse(iso) < Date.now();
}
