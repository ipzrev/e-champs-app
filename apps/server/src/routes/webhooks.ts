import { timingSafeEqual } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { formatMoney } from '@echamps/shared';
import type { AppDeps } from '../app';
import { forbidden } from '../util/errors';

function safeEqual(a: string | undefined, b: string | undefined): boolean {
  if (!a || !b) return false;
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

interface TelegramUpdate {
  message?: {
    chat: { id: number };
    text?: string;
    successful_payment?: {
      currency: string;
      total_amount: number;
      invoice_payload: string;
      telegram_payment_charge_id: string;
      provider_payment_charge_id: string;
    };
  };
  pre_checkout_query?: { id: string; currency: string; total_amount: number; invoice_payload: string };
}

interface MaxUpdate {
  update_type: string;
  user?: { user_id: number };
  message?: { sender?: { user_id: number }; body?: { text?: string } };
}

export async function webhookRoutes(app: FastifyInstance, deps: AppDeps) {
  const { repo, config, telegram, max, payments } = deps;

  const webAppUrlFor = (startParam: string | null) => {
    if (!startParam) return config.WEB_APP_URL;
    const u = new URL(config.WEB_APP_URL);
    u.searchParams.set('startapp', startParam);
    return u.toString();
  };

  // ---------- Telegram ----------
  app.post('/webhooks/telegram', async (req, reply) => {
    if (!telegram) return reply.code(404).send();
    if (!safeEqual(req.headers['x-telegram-bot-api-secret-token'] as string | undefined, config.TELEGRAM_WEBHOOK_SECRET)) {
      throw forbidden('Неверный секрет вебхука');
    }
    const update = req.body as TelegramUpdate;

    const q = update.pre_checkout_query;
    if (q) {
      try {
        const p = repo.paymentRow(q.invoice_payload);
        const reg = repo.registrationRow(p.registration_id);
        const ok =
          p.state === 'pending' &&
          p.provider === 'telegram' &&
          p.amount === q.total_amount &&
          p.currency === q.currency &&
          reg.status !== 'cancelled' &&
          reg.payment_status === 'unpaid';
        await telegram.answerPreCheckoutQuery(q.id, ok, ok ? undefined : 'Заявка уже оплачена или отменена');
      } catch {
        await telegram.answerPreCheckoutQuery(q.id, false, 'Платёж не найден');
      }
      return { ok: true };
    }

    const msg = update.message;
    if (msg?.successful_payment) {
      const sp = msg.successful_payment;
      let p;
      try {
        p = repo.markPaymentPaid(sp.invoice_payload, sp.total_amount, sp.telegram_payment_charge_id);
      } catch (err) {
        // Деньги списаны, но платёж не сопоставился — нужен ручной разбор, повтор вебхука не поможет
        req.log.error({ err, payment: sp }, 'telegram: не удалось провести успешный платёж');
        return { ok: true };
      }
      const { event } = repo.paymentContext(p);
      await telegram
        .sendMessage(msg.chat.id, `Взнос ${formatMoney(p.amount)} оплачен. Вы участник «${event.title}». До встречи на старте!`)
        .catch((err) => req.log.warn({ err }, 'telegram: не удалось отправить подтверждение'));
      return { ok: true };
    }

    if (msg?.text?.startsWith('/start')) {
      const param = msg.text.split(' ')[1] ?? null;
      await telegram.sendMessage(
        msg.chat.id,
        'e-Champs — спортивные мероприятия: старты, регистрация, взносы и документы в одном приложении.',
        {
          reply_markup: {
            inline_keyboard: [[{ text: 'Открыть e-Champs', web_app: { url: webAppUrlFor(param) } }]],
          },
        },
      );
    }
    return { ok: true };
  });

  // ---------- MAX ----------
  app.post<{ Params: { secret: string } }>('/webhooks/max/:secret', async (req, reply) => {
    if (!max) return reply.code(404).send();
    if (!safeEqual(req.params.secret, config.MAX_WEBHOOK_SECRET)) throw forbidden('Неверный секрет вебхука');
    const update = req.body as MaxUpdate;
    const userId =
      update.update_type === 'bot_started'
        ? update.user?.user_id
        : update.update_type === 'message_created'
          ? update.message?.sender?.user_id
          : undefined;
    if (userId) {
      const text = 'e-Champs — спортивные мероприятия: старты, регистрация, взносы и документы в одном приложении.';
      try {
        if (config.MAX_BOT_USERNAME) {
          await max.sendOpenAppMessage(userId, text, 'Открыть e-Champs', config.MAX_BOT_USERNAME);
        } else {
          await max.sendText(userId, `${text}\nОткройте приложение кнопкой в профиле бота.`);
        }
      } catch (err) {
        req.log.warn({ err }, 'max: не удалось отправить сообщение');
      }
    }
    return { ok: true };
  });

  // ---------- ЮKassa ----------
  // Уведомлению не доверяем: статус всегда перепроверяется запросом к API ЮKassa.
  app.post('/webhooks/yookassa', async (req) => {
    const provider = payments.yookassa;
    const body = req.body as { object?: { id?: string } };
    const providerId = body?.object?.id;
    if (!provider || !providerId) return { ok: true };
    const p = repo.findPaymentByProviderId('yookassa', providerId);
    if (!p || p.state !== 'pending') return { ok: true };
    const remote = await provider.fetchState(providerId);
    if (remote.state === 'paid') repo.markPaymentPaid(p.id, remote.amount);
    else if (remote.state === 'cancelled') repo.markPaymentState(p.id, 'cancelled');
    return { ok: true };
  });
}
