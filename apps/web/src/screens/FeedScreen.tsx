import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { SPORTS, type EventScope, type EventSummary } from '@echamps/shared';
import { isDemo } from '@/api';
import { useEvents, useToggleFavorite } from '@/hooks/queries';
import { Screen } from '@/components/Screen';
import { EventCard, EventCardSkeleton } from '@/components/EventCard';
import { Icon } from '@/components/Icon';
import { Logo } from '@/components/Logo';
import { Button, EmptyState, ErrorState, Segmented } from '@/components/ui';
import { useToast } from '@/components/Toast';

const SCOPES: { value: Extract<EventScope, 'all' | 'favorites' | 'registered'>; label: string }[] = [
  { value: 'all', label: 'Все' },
  { value: 'favorites', label: 'Избранное' },
  { value: 'registered', label: 'Мои старты' },
];

const monthFmt = new Intl.DateTimeFormat('ru-RU', { month: 'long', year: 'numeric' });

function groupByMonth(list: EventSummary[]) {
  const groups: { label: string; items: EventSummary[] }[] = [];
  for (const e of list) {
    const label = monthFmt.format(new Date(e.startsAt)).replace(' г.', '');
    const last = groups[groups.length - 1];
    if (last?.label === label) last.items.push(e);
    else groups.push({ label, items: [e] });
  }
  return groups;
}

const BANNER_KEY = 'echamps.demoBannerHidden';

export function FeedScreen() {
  const navigate = useNavigate();
  const toast = useToast();
  const [scope, setScope] = useState<(typeof SCOPES)[number]['value']>('all');
  const [sport, setSport] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [q, setQ] = useState('');
  const [bannerHidden, setBannerHidden] = useState(() => localStorage.getItem(BANNER_KEY) === '1');

  useEffect(() => {
    const t = setTimeout(() => setQ(query.trim()), 250);
    return () => clearTimeout(t);
  }, [query]);

  const events = useEvents({ scope, sport: sport ?? undefined, q: q || undefined });
  const fav = useToggleFavorite();
  const groups = useMemo(() => groupByMonth(events.data ?? []), [events.data]);

  const toggleFav = (id: string, on: boolean) =>
    fav.mutate({ id, on }, { onError: (err) => toast.error(err), onSuccess: () => on && toast.show('Добавлено в избранное', 'success') });

  return (
    <Screen
      title="Старты"
      left={<Logo height={24} />}
    >
      {isDemo && !bannerHidden && (
        <div className="banner">
          <span className="banner__icon">
            <Icon name="info" size={20} />
          </span>
          <span style={{ flex: 1 }}>
            Демо-режим: данные и файлы хранятся только на этом устройстве. Подключите сервер, чтобы делиться
            мероприятиями с участниками.
          </span>
          <button
            type="button"
            className="comment__delete"
            aria-label="Скрыть"
            onClick={() => {
              localStorage.setItem(BANNER_KEY, '1');
              setBannerHidden(true);
            }}
          >
            <Icon name="x" size={16} />
          </button>
        </div>
      )}

      <div className="search" role="search">
        <Icon name="search" size={18} />
        <input
          type="search"
          inputMode="search"
          enterKeyHint="search"
          placeholder="Название, город, организатор"
          aria-label="Поиск мероприятий"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        {query && (
          <button type="button" className="search__clear" aria-label="Очистить поиск" onClick={() => setQuery('')}>
            <Icon name="x" size={12} strokeWidth={3} />
          </button>
        )}
      </div>

      <div style={{ marginTop: 16 }}>
        <Segmented label="Какие мероприятия показать" value={scope} options={SCOPES} onChange={setScope} />
      </div>

      <div className="chips" style={{ marginTop: 16 }} role="group" aria-label="Вид спорта">
        <button type="button" className="chip" aria-pressed={sport === null} onClick={() => setSport(null)}>
          Все виды
        </button>
        {SPORTS.map((s) => (
          <button key={s} type="button" className="chip" aria-pressed={sport === s} onClick={() => setSport(sport === s ? null : s)}>
            {s}
          </button>
        ))}
      </div>

      {events.isError ? (
        <ErrorState error={events.error} onRetry={() => void events.refetch()} />
      ) : !events.data ? (
        <div style={{ marginTop: 32 }}>
          <EventCardSkeleton />
          <div style={{ height: 16 }} />
          <EventCardSkeleton />
          <div style={{ height: 16 }} />
          <EventCardSkeleton />
        </div>
      ) : events.data.length === 0 ? (
        scope === 'favorites' ? (
          <EmptyState icon="heart" title="Пока пусто" text="Отмечайте сердечком старты, за которыми хотите следить." />
        ) : scope === 'registered' ? (
          <EmptyState
            icon="ticket"
            title="Вы ещё не участвуете"
            text="Выберите старт в ленте и подайте заявку — она появится здесь."
            action={
              <Button variant="tinted" size="md" onClick={() => setScope('all')}>
                Смотреть все старты
              </Button>
            }
          />
        ) : (
          <EmptyState
            icon="flag"
            title={q || sport ? 'Ничего не нашлось' : 'Мероприятий пока нет'}
            text={
              q || sport
                ? 'Попробуйте изменить запрос или фильтр.'
                : 'Опубликуйте первый старт: афиша, взнос, документы и регистрация участников — всё в одном месте.'
            }
            action={
              !q && !sport && (
                <Button icon="plus" onClick={() => navigate('/create')}>
                  Создать мероприятие
                </Button>
              )
            }
          />
        )
      ) : (
        groups.map((g) => (
          <section key={g.label} aria-label={g.label}>
            <h2 className="month-head">{g.label}</h2>
            {g.items.map((e) => (
              <EventCard
                key={e.id}
                event={e}
                onOpen={() => navigate(`/event/${e.id}`)}
                onToggleFavorite={(on) => toggleFav(e.id, on)}
              />
            ))}
          </section>
        ))
      )}
    </Screen>
  );
}
