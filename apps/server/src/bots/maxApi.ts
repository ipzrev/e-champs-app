import type { FetchLike } from './telegramApi';

const BASE = 'https://platform-api.max.ru';

/**
 * Тонкий клиент MAX Bot API (https://dev.max.ru/docs-api).
 * Клавиатура в MAX передаётся вложением типа inline_keyboard.
 */
export class MaxApi {
  constructor(
    private readonly token: string,
    private readonly fetchImpl: FetchLike = fetch,
  ) {}

  private async request<T>(method: 'GET' | 'POST' | 'DELETE', path: string, body?: unknown): Promise<T> {
    const res = await this.fetchImpl(`${BASE}${path}`, {
      method,
      headers: { Authorization: this.token, 'content-type': 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const text = await res.text();
    if (!res.ok) throw new Error(`MAX ${method} ${path}: ${res.status} ${text}`);
    return (text ? JSON.parse(text) : {}) as T;
  }

  /** Отправить пользователю сообщение с кнопкой запуска мини-приложения бота. */
  sendOpenAppMessage(userId: number | string, text: string, buttonText: string, botName: string) {
    return this.request('POST', `/messages?user_id=${encodeURIComponent(String(userId))}`, {
      text,
      attachments: [
        {
          type: 'inline_keyboard',
          payload: { buttons: [[{ type: 'open_app', text: buttonText, web_app: botName }]] },
        },
      ],
    });
  }

  sendText(userId: number | string, text: string) {
    return this.request('POST', `/messages?user_id=${encodeURIComponent(String(userId))}`, { text });
  }

  subscribe(url: string, updateTypes: string[]) {
    return this.request('POST', '/subscriptions', { url, update_types: updateTypes });
  }

  me() {
    return this.request<{ user_id: number; name: string; username?: string }>('GET', '/me');
  }
}
