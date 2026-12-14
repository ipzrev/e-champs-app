import { toProviderAmount, type PaymentFlow, type PlatformKind } from '@echamps/shared';
import type { Config } from '../config';
import { TelegramApi, type FetchLike } from '../bots/telegramApi';
import { unavailable } from '../util/errors';

export type ProviderName = 'telegram' | 'yookassa' | 'mock';

export interface CheckoutContext {
  paymentId: string;
  amount: number;
  currency: string;
  eventTitle: string;
  returnUrl: string;
}

export interface CheckoutResult {
  flow: PaymentFlow;
  url: string | null;
  providerPaymentId: string | null;
}

export interface RemoteState {
  state: 'pending' | 'paid' | 'cancelled';
  amount: number;
}

export interface PaymentProvider {
  readonly name: ProviderName;
  createCheckout(ctx: CheckoutContext): Promise<CheckoutResult>;
  /** Запросить актуальный статус у провайдера (для провайдеров с редиректом). */
  fetchState?(providerPaymentId: string): Promise<RemoteState>;
}

/** Telegram Payments: счёт открывается внутри Telegram через WebApp.openInvoice. */
export class TelegramPaymentProvider implements PaymentProvider {
  readonly name = 'telegram' as const;
  constructor(
    private readonly api: TelegramApi,
    private readonly providerToken: string,
  ) {}

  async createCheckout(ctx: CheckoutContext): Promise<CheckoutResult> {
    const url = await this.api.createInvoiceLink({
      title: 'Стартовый взнос',
      description: truncate(`Участие: ${ctx.eventTitle}`, 255),
      payload: ctx.paymentId,
      providerToken: this.providerToken,
      currency: ctx.currency,
      amount: ctx.amount,
      label: truncate(ctx.eventTitle, 32),
    });
    return { flow: 'telegram_invoice', url, providerPaymentId: null };
  }
}

/** ЮKassa: страница оплаты по ссылке; работает в MAX, Telegram и браузере. */
export class YooKassaProvider implements PaymentProvider {
  readonly name = 'yookassa' as const;
  private readonly auth: string;
  constructor(
    shopId: string,
    secretKey: string,
    private readonly fetchImpl: FetchLike = fetch,
  ) {
    this.auth = `Basic ${Buffer.from(`${shopId}:${secretKey}`).toString('base64')}`;
  }

  async createCheckout(ctx: CheckoutContext): Promise<CheckoutResult> {
    const res = await this.fetchImpl('https://api.yookassa.ru/v3/payments', {
      method: 'POST',
      headers: {
        Authorization: this.auth,
        'Idempotence-Key': ctx.paymentId,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        amount: { value: toProviderAmount(ctx.amount), currency: ctx.currency },
        capture: true,
        confirmation: { type: 'redirect', return_url: ctx.returnUrl },
        description: truncate(`Стартовый взнос: ${ctx.eventTitle}`, 128),
        metadata: { payment_id: ctx.paymentId },
      }),
    });
    const body = (await res.json()) as {
      id?: string;
      confirmation?: { confirmation_url?: string };
      description?: string;
    };
    if (!res.ok || !body.id || !body.confirmation?.confirmation_url) {
      throw unavailable(`ЮKassa: ${body.description ?? res.status}`, 'provider_error');
    }
    return { flow: 'redirect', url: body.confirmation.confirmation_url, providerPaymentId: body.id };
  }

  async fetchState(providerPaymentId: string): Promise<RemoteState> {
    const res = await this.fetchImpl(`https://api.yookassa.ru/v3/payments/${encodeURIComponent(providerPaymentId)}`, {
      headers: { Authorization: this.auth },
    });
    if (!res.ok) throw unavailable(`ЮKassa: статус ${res.status}`, 'provider_error');
    const body = (await res.json()) as { status: string; paid?: boolean; amount: { value: string } };
    const amount = Math.round(Number(body.amount.value) * 100);
    const state = body.status === 'succeeded' ? 'paid' : body.status === 'canceled' ? 'cancelled' : 'pending';
    return { state, amount };
  }
}

/** Тестовые платежи — только для разработки и стендов (PAYMENTS_MOCK=true). */
export class MockPaymentProvider implements PaymentProvider {
  readonly name = 'mock' as const;
  async createCheckout(): Promise<CheckoutResult> {
    return { flow: 'mock', url: null, providerPaymentId: null };
  }
}

export interface PaymentProviders {
  telegram: TelegramPaymentProvider | null;
  yookassa: YooKassaProvider | null;
  mock: MockPaymentProvider | null;
  /** Выбор провайдера для платформы, из которой пришёл пользователь. */
  forPlatform(platform: PlatformKind): PaymentProvider;
  byName(name: ProviderName): PaymentProvider | null;
}

export function createPaymentProviders(config: Config, fetchImpl: FetchLike = fetch): PaymentProviders {
  const telegram =
    config.TELEGRAM_BOT_TOKEN && config.TELEGRAM_PAYMENT_PROVIDER_TOKEN
      ? new TelegramPaymentProvider(
          new TelegramApi(config.TELEGRAM_BOT_TOKEN, fetchImpl),
          config.TELEGRAM_PAYMENT_PROVIDER_TOKEN,
        )
      : null;
  const yookassa =
    config.YOOKASSA_SHOP_ID && config.YOOKASSA_SECRET_KEY
      ? new YooKassaProvider(config.YOOKASSA_SHOP_ID, config.YOOKASSA_SECRET_KEY, fetchImpl)
      : null;
  const mock = config.PAYMENTS_MOCK ? new MockPaymentProvider() : null;
  return {
    telegram,
    yookassa,
    mock,
    forPlatform(platform) {
      if (platform === 'telegram' && telegram) return telegram;
      if (yookassa) return yookassa;
      if (mock) return mock;
      throw unavailable('Приём оплаты не настроен. Обратитесь к организатору.', 'payments_disabled');
    },
    byName(name) {
      return name === 'telegram' ? telegram : name === 'yookassa' ? yookassa : mock;
    },
  };
}

function truncate(s: string, max: number): string {
  return s.length <= max ? s : `${s.slice(0, max - 1)}…`;
}
