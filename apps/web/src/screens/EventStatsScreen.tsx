import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { formatMoney, type Participant } from '@echamps/shared';
import { useEventStats } from '@/hooks/queries';
import { formatDateTime, formatEventDate, fullName } from '@/lib/format';
import { platform, anchorDownload } from '@/platform';
import { Screen } from '@/components/Screen';
import { FeeSummary } from '@/components/FeeSummary';
import { Icon } from '@/components/Icon';
import { Avatar, Button, EmptyState, ErrorState, RegistrationPill, Section, Skeleton } from '@/components/ui';
import { useToast } from '@/components/Toast';

type Filter = 'all' | 'paid' | 'unpaid' | 'free';

const STATUS_TEXT: Record<string, string> = { paid: 'оплачено', unpaid: 'не оплачено', free: 'бесплатно' };

function toCsv(rows: Participant[], amount: number): string {
  const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const head = ['№', 'Участник', 'Город', 'Дата заявки', 'Статус оплаты', 'Сумма, ₽', 'Дата оплаты'];
  const lines = rows.map((p, i) =>
    [
      String(i + 1),
      fullName(p.user),
      p.user.city ?? '',
      formatDateTime(p.registeredAt),
      STATUS_TEXT[p.paymentStatus ?? ''] ?? '',
      p.paymentStatus === 'free' ? '0' : (amount / 100).toFixed(2).replace('.', ','),
      p.paidAt ? formatDateTime(p.paidAt) : '',
    ].map(esc).join(';'),
  );
  return '﻿' + [head.map(esc).join(';'), ...lines].join('\r\n');
}

export function EventStatsScreen() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const stats = useEventStats(id);
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (stats.data?.participants ?? []).filter(
      (p) => (filter === 'all' || p.paymentStatus === filter) && (!q || fullName(p.user).toLowerCase().includes(q)),
    );
  }, [stats.data, filter, query]);

  const exportList = async () => {
    if (!stats.data) return;
    const csv = toCsv(stats.data.participants, stats.data.event.feeAmount);
    if (platform.kind === 'web') {
      const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
      anchorDownload(url, `Участники — ${stats.data.event.title}.csv`);
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } else {
      try {
        await navigator.clipboard.writeText(csv.replace(/^﻿/, ''));
        toast.show('Список скопирован — вставьте его в таблицу', 'success');
      } catch {
        toast.show('Не удалось скопировать список', 'error');
      }
    }
  };

  if (stats.isError) {
    return (
      <Screen title="Статистика" back>
        <ErrorState error={stats.error} onRetry={() => void stats.refetch()} />
      </Screen>
    );
  }
  if (!stats.data) {
    return (
      <Screen title="Статистика" back>
        <Skeleton height={152} radius={24} />
      </Screen>
    );
  }

  const { event, totals } = stats.data;
  const filters: { value: Filter; label: string; count: number }[] = [
    { value: 'all', label: 'Все', count: totals.participants },
    { value: 'paid', label: 'Оплатили', count: totals.paid },
    { value: 'unpaid', label: 'Не оплатили', count: totals.unpaid },
    ...(totals.free ? [{ value: 'free' as const, label: 'Бесплатно', count: totals.free }] : []),
  ];

  return (
    <Screen title="Взносы и участники" back>
      <button
        type="button"
        className="subtitle"
        style={{ border: 0, background: 'none', padding: 0, textAlign: 'left', color: 'var(--text-2)', display: 'block' }}
        onClick={() => navigate(`/event/${event.id}`)}
      >
        {event.title} · {formatEventDate(event.startsAt)}
      </button>

      {event.feeAmount > 0 ? (
        <FeeSummary totals={totals} />
      ) : (
        <div className="card card--pad">
          <div className="summary-card__big">{totals.participants}</div>
          <div className="summary-card__caption">участников · бесплатное мероприятие</div>
        </div>
      )}

      <Section
        title="Участники"
        action={
          totals.participants > 0 && (
            <button type="button" className="section__link" onClick={() => void exportList()}>
              {platform.kind === 'web' ? 'Скачать CSV' : 'Скопировать'}
            </button>
          )
        }
      >
        <div className="chips" style={{ marginBottom: 16 }} role="group" aria-label="Статус оплаты">
          {filters.map((f) => (
            <button key={f.value} type="button" className="chip" aria-pressed={filter === f.value} onClick={() => setFilter(f.value)}>
              {f.label} · {f.count}
            </button>
          ))}
        </div>
        <div className="search" role="search" style={{ marginBottom: 16 }}>
          <Icon name="search" size={18} />
          <input type="search" placeholder="Поиск по имени" aria-label="Поиск по имени" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        {rows.length === 0 ? (
          <div className="card">
            <EmptyState icon="users" title="Никого нет" text="Попробуйте другой фильтр." />
          </div>
        ) : (
          <div className="list">
            {rows.map((p) => (
              <button type="button" className="row" key={p.registrationId} onClick={() => navigate(`/user/${p.user.id}`)}>
                <Avatar user={p.user} size={40} />
                <span className="row__main">
                  <span className="row__title" style={{ display: 'block' }}>
                    {fullName(p.user)}
                  </span>
                  <span className="row__sub" style={{ display: 'block' }}>
                    {p.paidAt ? `оплачено ${formatDateTime(p.paidAt)}` : `заявка ${formatDateTime(p.registeredAt)}`}
                  </span>
                </span>
                <span style={{ textAlign: 'right' }}>
                  <RegistrationPill status={p.status} paymentStatus={p.paymentStatus} />
                  {p.paymentStatus !== 'free' && (
                    <span className="row__sub" style={{ display: 'block', marginTop: 8 }}>
                      {formatMoney(event.feeAmount)}
                    </span>
                  )}
                </span>
              </button>
            ))}
          </div>
        )}
      </Section>
      {totals.unpaid > 0 && (
        <p className="section__footer">
          Неоплаченные заявки не подтверждают участие. Напомните участникам об оплате — они увидят кнопку «Оплатить» в разделе «Заявки».
        </p>
      )}
      <div style={{ height: 24 }} />
      <Button variant="secondary" size="md" icon="flag" onClick={() => navigate(`/event/${event.id}`)}>
        Страница мероприятия
      </Button>
    </Screen>
  );
}
