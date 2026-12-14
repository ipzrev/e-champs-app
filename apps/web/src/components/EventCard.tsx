import type { EventSummary } from '@echamps/shared';
import { formatEventDate, formatFee, plural } from '@/lib/format';
import { platform } from '@/platform';
import { Icon } from './Icon';
import { RegistrationPill } from './ui';

export function Poster({ url, title, width }: { url: string | null; title: string; width?: number | string }) {
  return (
    <div className="poster" style={width ? { width } : undefined}>
      {url ? (
        <img src={url} alt={`Афиша: ${title}`} loading="lazy" decoding="async" />
      ) : (
        <div className="poster__empty">
          <Icon name="image" size={28} />
        </div>
      )}
    </div>
  );
}

export function EventCard({
  event,
  onOpen,
  onToggleFavorite,
}: {
  event: EventSummary;
  onOpen: () => void;
  onToggleFavorite: (on: boolean) => void;
}) {
  const places =
    event.capacity !== null
      ? `${event.participantsCount} из ${event.capacity}`
      : `${event.participantsCount} ${plural(event.participantsCount, ['участник', 'участника', 'участников'])}`;
  return (
    <div className="event-card-wrap">
      <button type="button" className="event-card" onClick={onOpen}>
        <Poster url={event.posterUrl} title={event.title} />
        <span className="event-card__body">
          <span className="event-card__sport">{event.sport}</span>
          <span className="event-card__title">{event.title}</span>
          <span className="event-card__meta">
            {formatEventDate(event.startsAt)}
            <br />
            {event.city}
          </span>
          <span className="event-card__foot">
            <span className="event-card__fee">{formatFee(event.feeAmount, event.currency)}</span>
            <span className="inline-stats">
              <Icon name="users" size={14} />
              {places}
            </span>
            {event.status === 'cancelled' && <span className="pill pill--danger">Отменено</span>}
            {event.myRegistration && (
              <RegistrationPill status={event.myRegistration.status} paymentStatus={event.myRegistration.paymentStatus} />
            )}
          </span>
        </span>
      </button>
      <button
        type="button"
        className="event-card__fav"
        aria-pressed={event.isFavorite}
        aria-label={event.isFavorite ? 'Убрать из избранного' : 'В избранное'}
        onClick={() => {
          platform.haptic.impact('light');
          onToggleFavorite(!event.isFavorite);
        }}
      >
        <Icon key={String(event.isFavorite)} name="heart" size={24} filled={event.isFavorite} className={event.isFavorite ? 'like-pop' : undefined} />
      </button>
    </div>
  );
}

export function EventCardSkeleton() {
  return (
    <div className="event-card" aria-hidden="true">
      <div className="poster skeleton" style={{ width: 96 }} />
      <div className="event-card__body" style={{ gap: 8 }}>
        <div className="skeleton" style={{ width: 64, height: 16 }} />
        <div className="skeleton" style={{ width: '90%', height: 24 }} />
        <div className="skeleton" style={{ width: '70%', height: 16 }} />
        <div className="skeleton" style={{ width: '40%', height: 16, marginTop: 'auto' }} />
      </div>
    </div>
  );
}
