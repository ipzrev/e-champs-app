import { useNavigate, useParams } from 'react-router';
import { useEvents, useOrganization, useToggleFavorite } from '@/hooks/queries';
import { plural } from '@/lib/format';
import { Screen } from '@/components/Screen';
import { EventCard } from '@/components/EventCard';
import { Avatar, Button, EmptyState, ErrorState, Row, Section, Skeleton } from '@/components/ui';
import { useToast } from '@/components/Toast';

export function OrganizationScreen() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const org = useOrganization(id);
  const events = useEvents({ scope: 'organization', orgId: id });
  const fav = useToggleFavorite();

  if (org.isError) {
    return (
      <Screen title="Организация" back largeTitle={false}>
        <ErrorState error={org.error} onRetry={() => void org.refetch()} />
      </Screen>
    );
  }
  if (!org.data) {
    return (
      <Screen title="Организация" back largeTitle={false}>
        <Skeleton height={160} radius={22} />
      </Screen>
    );
  }
  const o = org.data;
  const manager = o.myRole !== null;
  const now = Date.now();
  const upcoming = (events.data ?? []).filter((e) => Date.parse(e.endsAt ?? e.startsAt) >= now);
  const past = (events.data ?? []).filter((e) => Date.parse(e.endsAt ?? e.startsAt) < now);

  return (
    <Screen title={o.name} back largeTitle={false}>
      <div className="profile-head">
        <Avatar user={{ name: o.name, logoUrl: o.logoUrl }} size={88} square />
        <div className="profile-head__name">{o.name}</div>
        <div className="profile-head__meta">
          {[o.city, `${o.eventsCount} ${plural(o.eventsCount, ['мероприятие', 'мероприятия', 'мероприятий'])}`].filter(Boolean).join(' · ')}
        </div>
      </div>

      {o.description && (
        <div className="card card--pad description" style={{ marginTop: 16 }}>
          {o.description}
        </div>
      )}

      {(o.contact || o.inn) && (
        <Section>
          <div className="list">
            {o.contact && <Row icon="info" title="Контакт" value={o.contact} />}
            {o.inn && <Row icon="building" title="ИНН" value={o.inn} />}
          </div>
        </Section>
      )}

      {manager && (
        <Section title="Управление">
          <div className="list">
            <Row icon="plus" title="Создать мероприятие" chevron onClick={() => navigate('/create')} />
            <Row icon="chart" title="Статистика и взносы" chevron onClick={() => navigate('/stats')} />
            <Row icon="edit" title="Редактировать организацию" chevron onClick={() => navigate(`/org/${o.id}/edit`)} />
          </div>
        </Section>
      )}

      <Section title="Ближайшие мероприятия">
        {!events.data ? (
          <Skeleton height={150} radius={22} />
        ) : upcoming.length === 0 ? (
          <div className="card">
            <EmptyState
              icon="flag"
              title="Пока ничего не запланировано"
              action={
                manager && (
                  <Button size="md" icon="plus" onClick={() => navigate('/create')}>
                    Создать мероприятие
                  </Button>
                )
              }
            />
          </div>
        ) : (
          upcoming.map((e) => (
            <EventCard
              key={e.id}
              event={e}
              onOpen={() => navigate(`/event/${e.id}`)}
              onToggleFavorite={(on) => fav.mutate({ id: e.id, on }, { onError: (err) => toast.error(err) })}
            />
          ))
        )}
      </Section>

      {past.length > 0 && (
        <Section title="Прошедшие">
          {past.map((e) => (
            <EventCard
              key={e.id}
              event={e}
              onOpen={() => navigate(`/event/${e.id}`)}
              onToggleFavorite={(on) => fav.mutate({ id: e.id, on }, { onError: (err) => toast.error(err) })}
            />
          ))}
        </Section>
      )}
    </Screen>
  );
}
