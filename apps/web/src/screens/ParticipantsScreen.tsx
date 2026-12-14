import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { useEvent, useParticipants } from '@/hooks/queries';
import { formatShortDate, fullName, plural } from '@/lib/format';
import { Screen } from '@/components/Screen';
import { Icon } from '@/components/Icon';
import { Avatar, EmptyState, ErrorState, RegistrationPill, Skeleton } from '@/components/ui';

export function ParticipantsScreen() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const event = useEvent(id);
  const participants = useParticipants(id);
  const [query, setQuery] = useState('');

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    const all = participants.data ?? [];
    return q ? all.filter((p) => `${fullName(p.user)} ${p.user.city ?? ''}`.toLowerCase().includes(q)) : all;
  }, [participants.data, query]);

  const count = participants.data?.length ?? 0;

  return (
    <Screen title="Участники" back>
      {event.data && (
        <p className="subtitle">
          {event.data.title} · {count} {plural(count, ['участник', 'участника', 'участников'])}
        </p>
      )}
      <div className="search" role="search" style={{ marginBottom: 24 }}>
        <Icon name="search" size={18} />
        <input type="search" placeholder="Имя или город" aria-label="Поиск участников" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>
      {participants.isError ? (
        <ErrorState error={participants.error} onRetry={() => void participants.refetch()} />
      ) : !participants.data ? (
        <div className="list">
          {[0, 1, 2, 3].map((i) => (
            <div className="row" key={i}>
              <Skeleton width={40} height={40} radius={20} />
              <div style={{ flex: 1 }}>
                <Skeleton width="50%" height={16} />
              </div>
            </div>
          ))}
        </div>
      ) : list.length === 0 ? (
        <EmptyState icon="users" title={query ? 'Никого не нашли' : 'Участников пока нет'} />
      ) : (
        <div className="list">
          {list.map((p, i) => (
            <button type="button" className="row" key={p.registrationId} onClick={() => navigate(`/user/${p.user.id}`)}>
              <span className="row__value" style={{ width: 24, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
                {i + 1}
              </span>
              <Avatar user={p.user} size={40} />
              <span className="row__main">
                <span className="row__title" style={{ display: 'block' }}>
                  {fullName(p.user)}
                </span>
                <span className="row__sub" style={{ display: 'block' }}>
                  {[p.user.city, `заявка ${formatShortDate(p.registeredAt)}`].filter(Boolean).join(' · ')}
                </span>
              </span>
              {p.paymentStatus !== null && <RegistrationPill status={p.status} paymentStatus={p.paymentStatus} />}
            </button>
          ))}
        </div>
      )}
    </Screen>
  );
}
