import { useCallback, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { formatMoney, type PaymentInit } from '@echamps/shared';
import { api } from '@/api';
import { platform } from '@/platform';
import { Sheet } from '@/components/Sheet';
import { Button } from '@/components/ui';
import { useToast } from '@/components/Toast';
import { invalidateEventData } from './queries';

type Stage = { kind: 'idle' } | { kind: 'mock'; init: PaymentInit } | { kind: 'waiting'; init: PaymentInit };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Оплата взноса. Сценарий выбирает сервер:
 *  - telegram_invoice: счёт открывается нативно (WebApp.openInvoice);
 *  - redirect: страница провайдера (ЮKassa) открывается ссылкой, статус опрашиваем;
 *  - mock: тестовая оплата в демо-режиме и на стенде.
 */
export function usePayment(eventId?: string) {
  const qc = useQueryClient();
  const toast = useToast();
  const [stage, setStage] = useState<Stage>({ kind: 'idle' });
  const [busy, setBusy] = useState(false);
  const polling = useRef(false);

  const succeed = useCallback(() => {
    invalidateEventData(qc, eventId);
    setStage({ kind: 'idle' });
    toast.show('Взнос оплачен. Вы в списке участников!', 'success');
  }, [qc, eventId, toast]);

  /** Опрос статуса: вебхук провайдера может прийти с задержкой. */
  const waitPaid = useCallback(async (paymentId: string, timeoutMs: number) => {
    const until = Date.now() + timeoutMs;
    polling.current = true;
    while (polling.current && Date.now() < until) {
      const info = await api.payment(paymentId).catch(() => null);
      if (info?.state === 'paid') return true;
      if (info && (info.state === 'cancelled' || info.state === 'failed')) return false;
      await sleep(2500);
    }
    return false;
  }, []);

  useEffect(() => () => void (polling.current = false), []);

  const pay = useCallback(
    async (registrationId: string) => {
      setBusy(true);
      try {
        const init = await api.createPayment(registrationId);
        if (init.flow === 'mock') {
          setStage({ kind: 'mock', init });
        } else if (init.flow === 'telegram_invoice' && init.url) {
          const status = await platform.openInvoice(init.url);
          if (status === 'paid' || status === 'pending') {
            if (await waitPaid(init.paymentId, 30000)) succeed();
            else toast.show('Платёж обрабатывается. Статус обновится автоматически', 'info');
            invalidateEventData(qc, eventId);
          } else if (status === 'failed') {
            toast.show('Платёж не прошёл. Попробуйте ещё раз', 'error');
          }
        } else if (init.flow === 'redirect' && init.url) {
          platform.openLink(init.url);
          setStage({ kind: 'waiting', init });
          if (await waitPaid(init.paymentId, 10 * 60 * 1000)) succeed();
        }
      } catch (err) {
        toast.error(err);
      } finally {
        setBusy(false);
      }
    },
    [qc, eventId, succeed, toast, waitPaid],
  );

  const close = () => {
    polling.current = false;
    setStage({ kind: 'idle' });
    invalidateEventData(qc, eventId);
  };

  const confirmMock = async () => {
    if (stage.kind !== 'mock') return;
    setBusy(true);
    try {
      await api.confirmMockPayment(stage.init.paymentId);
      succeed();
    } catch (err) {
      toast.error(err);
    } finally {
      setBusy(false);
    }
  };

  const checkNow = async () => {
    if (stage.kind !== 'waiting') return;
    const info = await api.payment(stage.init.paymentId).catch((e: unknown) => (toast.error(e), null));
    if (info?.state === 'paid') succeed();
    else if (info) toast.show('Оплата ещё не поступила', 'info');
  };

  const sheet = (
    <Sheet open={stage.kind !== 'idle'} onClose={close} title={stage.kind === 'mock' ? 'Тестовая оплата' : 'Ожидаем оплату'} labelledBy="pay-title">
      {stage.kind === 'mock' && (
        <>
          <p className="sheet__text">
            Платёжный провайдер не подключён, поэтому оплата проходит в тестовом режиме — деньги не списываются.
          </p>
          <div className="card card--pad" style={{ background: 'var(--surface-2)', boxShadow: 'none' }}>
            <div className="action-bar__label">К оплате</div>
            <div className="summary-card__big">{formatMoney(stage.init.amount, stage.init.currency)}</div>
          </div>
          <div className="sheet__actions">
            <Button block loading={busy} onClick={confirmMock}>
              Оплатить {formatMoney(stage.init.amount, stage.init.currency)}
            </Button>
            <Button block variant="secondary" onClick={close}>
              Отмена
            </Button>
          </div>
        </>
      )}
      {stage.kind === 'waiting' && (
        <>
          <p className="sheet__text">
            Мы открыли страницу оплаты. После оплаты вернитесь сюда — статус обновится автоматически.
          </p>
          <div className="sheet__actions">
            <Button block variant="tinted" onClick={() => stage.init.url && platform.openLink(stage.init.url)}>
              Открыть страницу оплаты
            </Button>
            <Button block onClick={checkNow}>
              Я оплатил — проверить
            </Button>
            <Button block variant="secondary" onClick={close}>
              Закрыть
            </Button>
          </div>
        </>
      )}
    </Sheet>
  );

  return { pay, busy, sheet };
}
