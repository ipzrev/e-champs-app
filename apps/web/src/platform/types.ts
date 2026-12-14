import type { PlatformKind } from '@echamps/shared';

export type InvoiceStatus = 'paid' | 'cancelled' | 'failed' | 'pending' | 'unsupported';

export interface PlatformUser {
  id: number | string;
  first_name?: string;
  last_name?: string;
  username?: string;
  photo_url?: string;
}

export interface Insets {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

/** Единый интерфейс возможностей Telegram, MAX и обычного браузера. */
export interface Platform {
  kind: PlatformKind;
  /** Подписанная строка initData для сервера; пустая в браузере. */
  initData: string;
  user: PlatformUser | null;
  startParam: string | null;
  colorScheme: 'light' | 'dark';
  /** Есть ли у клиента своя кнопка «Назад» в шапке. */
  hasNativeBack: boolean;
  /** Отступ сверху под системные элементы клиента (полноэкранный режим). */
  insets(): Insets;
  init(theme: { bg: string; bottomBar: string }): void;
  setTheme(theme: { bg: string; bottomBar: string }): void;
  onThemeChange(cb: (scheme: 'light' | 'dark') => void): () => void;
  backButton: {
    show(): void;
    hide(): void;
    onClick(cb: () => void): () => void;
  };
  haptic: {
    impact(style?: 'light' | 'medium' | 'heavy' | 'soft' | 'rigid'): void;
    notify(type: 'success' | 'warning' | 'error'): void;
    selection(): void;
  };
  openLink(url: string): void;
  /** Нативное скачивание (Telegram ≥ 8.0, MAX). Возвращает false, если не поддерживается. */
  downloadFile(url: string, fileName: string): boolean;
  openInvoice(url: string): Promise<InvoiceStatus>;
  share(url: string, text: string): boolean;
  setClosingConfirmation(enabled: boolean): void;
}
