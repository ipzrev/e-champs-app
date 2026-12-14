import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { formatMoney } from '@echamps/shared';
import { useMe, useOrganizationStats } from '@/hooks/queries';
import { formatShortDate } from '@/lib/format';
import { Screen } from '@/components/Screen';
import { FeeSummary } from '@/components/FeeSummary';
import { Button, EmptyState, ErrorState, Section, Skeleton } from '@/components/ui';
import { Icon } from '@/components/Icon';

export function StatsScreen() {
  const navigate = useNavigate();
  const me = useMe();
  const orgs = me.data?.organizations ?? [];
  const [orgId, setOrgId] = useState<string | null>(orgs[0]?.id ?? null);
  useEffect(() => {
    if (!orgId && orgs[0]) setOrgId(orgs[0].id);
  }, [orgId, orgs]);
  const stats = useOrganizationStats(orgId);

  if (orgs.length === 0) {
    return (
      <Screen title="Статистика">
        <EmptyState
          icon="chart"
          title="Статистика для организаторов"
          text="Создайте организацию и мероприятие — здесь появятся участники и взносы: кто оплатил, кто нет и сколько собрано."
          action={
            <Button icon="plus" onClick={() => navigate('/org/new')}>
              Создать организацию
            </Button>
          }
        />
      </Screen>
    );
  }

  return (
    <Screen title="Статистика">
      {orgs.length > 1 && (
        <div className="chips" style={{ marginBottom: 24 }} role="group" aria-label="Организация">
          {orgs.map((o) => (
            <button key={o.id} type="button" className="chip" aria-pressed={o.id === orgId} onClick={() => setOrgId(o.id)}>
              {o.name}
            </button>
          ))}
        </div>
      )}

      {stats.isError ? (
        <ErrorState error={stats.error} onRetry={() => void stats.refetch()} />
      ) : !stats.data ? (
        <>
          <Skeleton height={152} radius={24} />
          <div style={{ height: 16 }} />
          <Skeleton height={96} radius={24} />
        </>
      ) : (
        <>
          <FeeSummary totals={stats.data.totals} />
          <Section title="По мероприятиям">
            {stats.data.events.length === 0 ? (
              <div className="card">
                <EmptyState
                  icon="flag"
                  title="Мероприятий пока нет"
                  action={
                    <Button size="md" icon="plus" onClick={() => navigate('/create')}>
                      Создать мероприятие
                    </Button>
                  }
                />
              </div>
            ) : (
              <div className="list">
                {stats.data.events.map(({ event, totals }) => {
                  const payable = totals.paid + totals.unpaid;
                  return (
                    <button type="button" className="row" key={event.id} onClick={() => navigate(`/event/${event.id}/stats`)}>
                      <span className="row__main">
                        <span className="row__title" style={{ display: 'block' }}>
                          {event.title}
                        </span>
                        <span className="row__sub" style={{ display: 'block' }}>
                          {formatShortDate(event.startsAt)} · {totals.participants}
                          {event.capacity ? ` из ${event.capacity}` : ''} уч.
                          {event.status === 'cancelled' ? ' · отменено' : ''}
                        </span>
                        {payable > 0 && (
                          <span className="progress" style={{ display: 'block', marginTop: 8 }} aria-hidden="true">
                            <span className="progress__bar" style={{ display: 'block', width: `${(totals.paid / payable) * 100}%` }} />
                          </span>
                        )}
                      </span>
                      <span style={{ textAlign: 'right', flex: 'none' }}>
                        <span style={{ display: 'block', fontWeight: 700 }}>
                          {event.feeAmount === 0 ? 'Бесплатно' : formatMoney(totals.collected)}
                        </span>
                        {event.feeAmount > 0 && (
                          <span className="row__sub" style={{ display: 'block' }}>
                            {totals.paid} из {payable} опл.
                          </span>
                        )}
                      </span>
                      <Icon name="chevronRight" size={18} className="row__chevron" />
                    </button>
                  );
                })}
              </div>
            )}
          </Section>
        </>
      )}
    </Screen>
  );
}
