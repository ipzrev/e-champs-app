import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { formatMoney, type Registration } from '@echamps/shared';
import { useRegistrations } from '@/hooks/queries';
import { usePayment } from '@/hooks/usePayment';
import { formatEventDate, isPast, plural } from '@/lib/format';
import { Screen } from '@/components/Screen';
import { Poster } from '@/components/EventCard';
import { Button, EmptyState, ErrorState, RegistrationPill, Segmented } from '@/components/ui';

function RegistrationCard({ reg, onPay, paying }: { reg: Registration; onPay: () => void; paying: boolean }) {
  const navigate = useNavigate();
  const needsPay = reg.status !== 'cancelled' && reg.paymentStatus === 'unpaid' && reg.event.status !== 'cancelled';
  return (
    <div className="card reg-card">
      <button type="button" className="event-card" onClick={() => navigate(`/event/${reg.event.id}`)}>
        <Poster url={reg.event.posterUrl} title={reg.event.title} width={76} />
        <span className="event-card__body" style={{ paddingRight: 0 }}>
          <span className="event-card__title" style={{ marginTop: 0 }}>
            {reg.event.title}
          </span>
          <span className="event-card__meta">
            {formatEventDate(reg.event.startsAt)}
            <br />
            {reg.event.city}
          </span>
          <span className="event-card__foot">
            <RegistrationPill status={reg.status} paymentStatus={reg.paymentStatus} />
            {reg.event.status === 'cancelled' && <span className="pill pill--danger">Мероприятие отменено</span>}
          </span>
        </span>
      </button>
      {needsPay && (
        <div className="reg-card__pay">
          <span style={{ flex: 1 }}>
            <span className="action-bar__label" style={{ display: 'block' }}>
              Стартовый взнос
            </span>
            <b>{formatMoney(reg.amount)}</b>
          </span>
          <Button size="md" loading={paying} onClick={onPay}>
            Оплатить взнос
          </Button>
        </div>
      )}
    </div>
  );
}

export function RegistrationsScreen() {
  const navigate = useNavigate();
  const regs = useRegistrations();
  const [tab, setTab] = useState<'upcoming' | 'past'>('upcoming');
  const [payingId, setPayingId] = useState<string | null>(null);
  const payment = usePayment();

  const { upcoming, past, due } = useMemo(() => {
    const all = regs.data ?? [];
    const upcomingList = all
      .filter((r) => r.status !== 'cancelled' && !isPast(r.event.endsAt ?? r.event.startsAt))
      .sort((a, b) => a.event.startsAt.localeCompare(b.event.startsAt));
    const pastList = all.filter((r) => !upcomingList.includes(r));
    const dueList = upcomingList.filter((r) => r.paymentStatus === 'unpaid' && r.event.status !== 'cancelled');
    return { upcoming: upcomingList, past: pastList, due: dueList };
  }, [regs.data]);

  const pay = async (id: string) => {
    setPayingId(id);
    await payment.pay(id);
    setPayingId(null);
  };

  const list = tab === 'upcoming' ? upcoming : past;
  const dueSum = due.reduce((s, r) => s + r.amount, 0);

  return (
    <Screen title="Мои заявки">
      {due.length > 0 && (
        <div className="card summary-card" style={{ marginBottom: 16 }}>
          <div className="summary-card__top" style={{ marginBottom: 0 }}>
            <div>
              <div className="summary-card__big">{formatMoney(dueSum)}</div>
              <div className="summary-card__caption">
                К оплате · {due.length} {plural(due.length, ['взнос', 'взноса', 'взносов'])}
              </div>
            </div>
            {due.length === 1 && (
              <Button size="md" loading={payingId === due[0]!.id} onClick={() => void pay(due[0]!.id)}>
                Оплатить
              </Button>
            )}
          </div>
        </div>
      )}

      <Segmented
        label="Период"
        value={tab}
        onChange={setTab}
        options={[
          { value: 'upcoming', label: `Предстоящие${upcoming.length ? ` · ${upcoming.length}` : ''}` },
          { value: 'past', label: 'Архив' },
        ]}
      />

      <div style={{ marginTop: 16 }}>
        {regs.isError ? (
          <ErrorState error={regs.error} onRetry={() => void regs.refetch()} />
        ) : !regs.data ? (
          <div className="skeleton" style={{ height: 120, borderRadius: 22 }} />
        ) : list.length === 0 ? (
          <EmptyState
            icon="ticket"
            title={tab === 'upcoming' ? 'Нет активных заявок' : 'Здесь пока пусто'}
            text={tab === 'upcoming' ? 'Найдите старт по душе и подайте заявку за пару касаний.' : 'Завершённые и отменённые заявки появятся здесь.'}
            action={
              tab === 'upcoming' && (
                <Button variant="tinted" size="md" onClick={() => navigate('/', { replace: true })}>
                  Смотреть старты
                </Button>
              )
            }
          />
        ) : (
          list.map((r) => <RegistrationCard key={r.id} reg={r} paying={payingId === r.id} onPay={() => void pay(r.id)} />)
        )}
      </div>
      {payment.sheet}
    </Screen>
  );
}
