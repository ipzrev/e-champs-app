export type FetchLike = typeof fetch;

/** Тонкий клиент Telegram Bot API. */
export class TelegramApi {
  constructor(
    private readonly token: string,
    private readonly fetchImpl: FetchLike = fetch,
  ) {}

  async call<T = unknown>(method: string, params: Record<string, unknown> = {}): Promise<T> {
    const res = await this.fetchImpl(`https://api.telegram.org/bot${this.token}/${method}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(params),
    });
    const body = (await res.json()) as { ok: boolean; result?: T; description?: string };
    if (!body.ok) throw new Error(`Telegram ${method}: ${body.description ?? res.status}`);
    return body.result as T;
  }

  sendMessage(chatId: number | string, text: string, extra: Record<string, unknown> = {}) {
    return this.call('sendMessage', { chat_id: chatId, text, ...extra });
  }

  createInvoiceLink(params: {
    title: string;
    description: string;
    payload: string;
    providerToken: string;
    currency: string;
    amount: number;
    label: string;
  }): Promise<string> {
    return this.call<string>('createInvoiceLink', {
      title: params.title,
      description: params.description,
      payload: params.payload,
      provider_token: params.providerToken,
      currency: params.currency,
      prices: [{ label: params.label, amount: params.amount }],
    });
  }

  answerPreCheckoutQuery(id: string, ok: boolean, errorMessage?: string) {
    return this.call('answerPreCheckoutQuery', {
      pre_checkout_query_id: id,
      ok,
      ...(ok ? {} : { error_message: errorMessage ?? 'Оплата недоступна' }),
    });
  }
}
