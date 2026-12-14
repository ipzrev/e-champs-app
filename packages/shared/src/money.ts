/** Деньги хранятся в копейках. */

export function rublesToKopecks(rubles: number): number {
  return Math.round(rubles * 100);
}

export function kopecksToRubles(kopecks: number): number {
  return kopecks / 100;
}

const formatters = new Map<string, Intl.NumberFormat>();

function formatter(currency: string, fraction: boolean): Intl.NumberFormat {
  const key = `${currency}:${fraction}`;
  let f = formatters.get(key);
  if (!f) {
    f = new Intl.NumberFormat('ru-RU', {
      style: 'currency',
      currency,
      minimumFractionDigits: fraction ? 2 : 0,
      maximumFractionDigits: fraction ? 2 : 0,
    });
    formatters.set(key, f);
  }
  return f;
}

/** 150000 → «1 500 ₽», 150050 → «1 500,50 ₽». */
export function formatMoney(kopecks: number, currency = 'RUB'): string {
  const fraction = kopecks % 100 !== 0;
  return formatter(currency, fraction).format(kopecks / 100).replace(/ /g, ' ');
}

/** Формат суммы для API ЮKassa: «1500.00». */
export function toProviderAmount(kopecks: number): string {
  const sign = kopecks < 0 ? '-' : '';
  const abs = Math.abs(kopecks);
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;
}

/** Разбор ввода пользователя «1 500,5» → 150050 копеек; null — если ввод некорректен. */
export function parseRublesInput(input: string): number | null {
  const normalized = input.replace(/\s| /g, '').replace(',', '.');
  if (normalized === '') return 0;
  if (!/^\d+(\.\d{0,2})?$/.test(normalized)) return null;
  return rublesToKopecks(Number(normalized));
}
