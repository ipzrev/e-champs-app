import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, useParams } from 'react-router';
import { registrationBlock, REGISTRATION_BLOCK_TEXT, type EventDetails } from '@echamps/shared';
import { platform } from '@/platform';
import { useCancelRegistration, useEvent, useRegister, useToggleFavorite, useUpdateEvent } from '@/hooks/queries';
import { usePayment } from '@/hooks/usePayment';
import { formatDateTime, formatEventDate, formatFee, fullName, plural } from '@/lib/format';
import { shareEvent } from '@/lib/share';
import { BackButton, Screen } from '@/components/Screen';
import { GlassButton, GlassPanel } from '@/components/Glass';
import { Poster } from '@/components/EventCard';
import { Icon } from '@/components/Icon';
import { Sheet } from '@/components/Sheet';
import { DocumentsSection } from '@/components/Documents';
import { CommentsSection } from '@/components/Comments';
import { Avatar, Button, ErrorState, RegistrationPill, Row, Section, Skeleton } from '@/components/ui';
import { useToast } from '@/components/Toast';

function useDockAccessory() {
  const [el, setEl] = useState<HTMLElement | null>(null);
  useEffect(() => setEl(document.getElementById('dock-accessory')), []);
  return el;
}

export function EventScreen() {
  const { id = '' } = useParams();
  const event = useEvent(id);

  if (event.isError) {
    return (
      <Screen title="Мероприятие" back largeTitle={false}>
        <ErrorState error={event.error} onRetry={() => void event.refetch()} />
      </Screen>
    );
  }
  if (!event.data) {
    return (
      <Screen title="Мероприятие" back largeTitle={false}>
        <div className="skeleton" style={{ aspectRatio: '4 / 5', borderRadius: 24 }} />
        <div style={{ height: 24 }} />
        <Skeleton width="80%" height={32} />
        <div style={{ height: 16 }} />
        <Skeleton width="50%" height={24} />
      </Screen>
    );
  }
  return <EventView event={event.data} />;
}

function EventView({ event }: { event: EventDetails }) {
  const navigate = useNavigate();
  const toast = useToast();
  const dock = useDockAccessory();
  const fav = useToggleFavorite();
  const register = useRegister();
  const cancelReg = useCancelRegistration();
  const update = useUpdateEvent(event.id);
  const payment = usePayment(event.id);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [manageOpen, setManageOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [descOpen, setDescOpen] = useState(false);

  const my = event.myRegistration;
  const block = registrationBlock({
    status: event.status,
    startsAt: event.startsAt,
    registrationDeadline: event.registrationDeadline,
    capacity: event.capacity,
    participantsCount: event.participantsCount,
    hasActiveRegistration: Boolean(my),
  });
  const fill = event.capacity ? Math.min(1, event.participantsCount / event.capacity) : 0;
  const longDesc = event.description.length > 280 || event.description.split('\n').length > 5;

  const onRegister = () => {
    register.mutate(event.id, {
      onSuccess: (reg) => {
        setConfirmOpen(false);
        if (reg.paymentStatus === 'unpaid') void payment.pay(reg.id);
        else toast.show('Вы зарегистрированы!', 'success');
      },
      onError: (e) => toast.error(e),
    });
  };

  const onShare = async () => {
    platform.haptic.impact('light');
    const r = await shareEvent(event.id, event.title);
    if (r === 'copied') toast.show('Ссылка скопирована', 'success');
    if (r === 'failed') toast.show('Не удалось поделиться', 'error');
  };

  const cta = () => {
    if (my?.paymentStatus === 'unpaid') {
      return (
        <Button loading={payment.busy} onClick={() => void payment.pay(my.id)}>
          Оплатить
        </Button>
      );
    }
    if (my) {
      return (
        <Button variant="tinted" icon="check" onClick={() => setCancelOpen(true)}>
          Вы участник
        </Button>
      );
    }
    return (
      <Button disabled={Boolean(block)} onClick={() => setConfirmOpen(true)}>
        {event.feeAmount > 0 ? 'Участвовать' : 'Зарегистрироваться'}
      </Button>
    );
  };

  const hero = (
    <div className="hero">
      <Poster url={event.posterUrl} title={event.title} />
      <div className="hero__controls">
        {!platform.hasNativeBack && <BackButton />}
        <div className="hero__controls-right">
          <GlassButton aria-label="Поделиться" onClick={onShare}>
            <Icon name="share" size={24} />
          </GlassButton>
          <GlassButton
            aria-pressed={event.isFavorite}
            aria-label={event.isFavorite ? 'Убрать из избранного' : 'В избранное'}
            onClick={() => fav.mutate({ id: event.id, on: !event.isFavorite }, { onError: (e) => toast.error(e) })}
          >
            <Icon
              key={String(event.isFavorite)}
              name="heart"
              size={24}
              filled={event.isFavorite}
              className={event.isFavorite ? 'like-pop' : undefined}
            />
          </GlassButton>
        </div>
      </div>
    </div>
  );

  return (
    <Screen title={event.title} hero={hero} largeTitle={false}>
      <div className="event-head">
        <button type="button" className="org-link" onClick={() => navigate(`/org/${event.organization.id}`)}>
          <Avatar user={{ name: event.organization.name, logoUrl: event.organization.logoUrl }} size={32} square />
          <span>{event.organization.name}</span>
          <Icon name="chevronRight" size={16} />
        </button>
        <h1 className="event-title">{event.title}</h1>
        {event.status === 'cancelled' && (
          <div className="banner" style={{ background: 'var(--danger-soft)' }}>
            <span className="banner__icon" style={{ color: 'var(--danger)' }}>
              <Icon name="ban" size={20} />
            </span>
            Мероприятие отменено организатором.
          </div>
        )}
        {my && (
          <div className="banner">
            <span className="banner__icon">
              <Icon name="ticket" size={20} />
            </span>
            <span style={{ flex: 1 }}>
              {my.paymentStatus === 'unpaid'
                ? 'Заявка принята. Оплатите взнос, чтобы подтвердить участие.'
                : 'Вы в списке участников.'}
            </span>
            <RegistrationPill status={my.status} paymentStatus={my.paymentStatus} />
          </div>
        )}
      </div>

      <div className="list">
        <Row icon="calendar" title={formatEventDate(event.startsAt, event.endsAt)} sub={event.sport} />
        <Row icon="pin" title={event.city} sub={event.venue ?? undefined} />
        <Row icon="wallet" title={formatFee(event.feeAmount, event.currency)} sub="Стартовый взнос" />
        <Row
          icon="users"
          title={
            event.capacity
              ? `${event.participantsCount} из ${event.capacity} мест`
              : `${event.participantsCount} ${plural(event.participantsCount, ['участник', 'участника', 'участников'])}`
          }
          sub={
            event.capacity ? (
              <span className="capacity" style={{ display: 'block' }}>
                <span className="progress" style={{ display: 'block' }} aria-hidden="true">
                  <span className="progress__bar" style={{ display: 'block', width: `${fill * 100}%` }} />
                </span>
              </span>
            ) : (
              'Без ограничения мест'
            )
          }
        />
        {event.registrationDeadline && (
          <Row icon="clock" title={`Приём заявок до ${formatDateTime(event.registrationDeadline)}`} />
        )}
      </div>

      {event.canManage && (
        <Section title="Управление">
          <div className="list">
            <Row icon="chart" title="Статистика и взносы" chevron onClick={() => navigate(`/event/${event.id}/stats`)} />
            <Row icon="edit" title="Редактировать" chevron onClick={() => navigate(`/event/${event.id}/edit`)} />
            <Row
              icon={event.status === 'cancelled' ? 'refresh' : 'ban'}
              title={event.status === 'cancelled' ? 'Вернуть мероприятие' : 'Отменить мероприятие'}
              danger={event.status !== 'cancelled'}
              onClick={() => setManageOpen(true)}
            />
          </div>
        </Section>
      )}

      {event.description && (
        <Section title="О мероприятии">
          <div className="card card--pad">
            <p className={`description${longDesc && !descOpen ? ' description--clamped' : ''}`} style={{ margin: 0 }}>
              {event.description}
            </p>
            {longDesc && (
              <button type="button" className="section__link" onClick={() => setDescOpen((v) => !v)}>
                {descOpen ? 'Свернуть' : 'Читать полностью'}
              </button>
            )}
          </div>
        </Section>
      )}

      <Section title="Документы">
        <DocumentsSection eventId={event.id} documents={event.documents} canManage={event.canManage} />
      </Section>

      <Section
        title="Участники"
        action={
          event.participantsCount > 0 && (
            <button type="button" className="section__link" onClick={() => navigate(`/event/${event.id}/participants`)}>
              Все
            </button>
          )
        }
      >
        <button
          type="button"
          className="card card--pad"
          style={{ display: 'flex', alignItems: 'center', gap: 16, width: '100%', border: 0, textAlign: 'left', color: 'inherit' }}
          onClick={() => navigate(`/event/${event.id}/participants`)}
          disabled={event.participantsCount === 0}
        >
          {event.participantsCount === 0 ? (
            <span className="row__sub">Станьте первым участником.</span>
          ) : (
            <>
              <span className="avatar-stack">
                {event.participantsPreview.slice(0, 5).map((u) => (
                  <Avatar key={u.id} user={u} size={32} />
                ))}
              </span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <b>
                  {event.participantsCount} {plural(event.participantsCount, ['участник', 'участника', 'участников'])}
                </b>
                <span className="row__sub" style={{ display: 'block' }}>
                  {event.participantsPreview
                    .slice(0, 2)
                    .map((u) => fullName(u))
                    .join(', ')}
                  {event.participantsCount > 2 ? ' и другие' : ''}
                </span>
              </span>
              <Icon name="chevronRight" size={18} className="row__chevron" />
            </>
          )}
        </button>
      </Section>

      <Section title={`Комментарии${event.commentsCount ? ` · ${event.commentsCount}` : ''}`}>
        <CommentsSection eventId={event.id} />
      </Section>

      <div style={{ height: 80 }} />

      {dock &&
        createPortal(
          <GlassPanel className="action-bar">
            <div className="action-bar__info">
              <div className="action-bar__label">
                {block && !my ? REGISTRATION_BLOCK_TEXT[block] : my ? 'Ваша заявка' : 'Стартовый взнос'}
              </div>
              <div className="action-bar__value">
                {my?.paymentStatus === 'unpaid'
                  ? formatFee(event.feeAmount, event.currency)
                  : my
                    ? my.paymentStatus === 'paid'
                      ? 'Оплачено'
                      : 'Подтверждена'
                    : formatFee(event.feeAmount, event.currency)}
              </div>
            </div>
            {cta()}
          </GlassPanel>,
          dock,
        )}

      <Sheet open={confirmOpen} onClose={() => setConfirmOpen(false)} title="Регистрация" labelledBy="reg-title">
        <p className="sheet__text">
          {event.title} · {formatEventDate(event.startsAt)}
        </p>
        <div className="list">
          <Row icon="wallet" title={formatFee(event.feeAmount, event.currency)} sub={event.feeAmount > 0 ? 'Оплата сразу после подачи заявки' : 'Участие бесплатное'} />
          {event.documents[0] && <Row icon="file" title={event.documents[0].title} sub="Подавая заявку, вы принимаете условия положения" />}
        </div>
        <div className="sheet__actions">
          <Button block loading={register.isPending || payment.busy} onClick={onRegister}>
            {event.feeAmount > 0 ? `Подать заявку и оплатить ${formatFee(event.feeAmount, event.currency)}` : 'Подать заявку'}
          </Button>
        </div>
      </Sheet>

      <Sheet open={cancelOpen} onClose={() => setCancelOpen(false)} title="Ваше участие" labelledBy="part-title">
        <p className="sheet__text">
          {my?.paymentStatus === 'paid'
            ? 'Взнос оплачен. Чтобы отказаться от участия и вернуть взнос, свяжитесь с организатором.'
            : 'Вы можете отменить заявку, если планы изменились.'}
        </p>
        <div className="sheet__actions">
          {my && my.paymentStatus !== 'paid' && (
            <Button
              block
              variant="danger"
              loading={cancelReg.isPending}
              onClick={() =>
                cancelReg.mutate(my.id, {
                  onSuccess: () => {
                    setCancelOpen(false);
                    toast.show('Заявка отменена');
                  },
                  onError: (e) => toast.error(e),
                })
              }
            >
              Отменить заявку
            </Button>
          )}
          <Button block variant="secondary" onClick={() => setCancelOpen(false)}>
            Закрыть
          </Button>
        </div>
      </Sheet>

      <Sheet
        open={manageOpen}
        onClose={() => setManageOpen(false)}
        title={event.status === 'cancelled' ? 'Вернуть мероприятие?' : 'Отменить мероприятие?'}
        labelledBy="manage-title"
      >
        <p className="sheet__text">
          {event.status === 'cancelled'
            ? 'Мероприятие снова появится в ленте и откроется для заявок.'
            : event.participantsCount
              ? `Новые заявки перестанут приниматься, участники (${event.participantsCount}) увидят отметку об отмене. Оплаченные взносы возвращаются через личный кабинет платёжного провайдера — список оплативших есть в статистике.`
              : 'Новые заявки перестанут приниматься, мероприятие получит отметку об отмене.'}
        </p>
        <div className="sheet__actions">
          <Button
            block
            variant={event.status === 'cancelled' ? 'primary' : 'danger'}
            loading={update.isPending}
            onClick={() =>
              update.mutate(
                { status: event.status === 'cancelled' ? 'published' : 'cancelled' },
                {
                  onSuccess: () => {
                    setManageOpen(false);
                    toast.show(event.status === 'cancelled' ? 'Мероприятие опубликовано' : 'Мероприятие отменено', 'success');
                  },
                  onError: (e) => toast.error(e),
                },
              )
            }
          >
            {event.status === 'cancelled' ? 'Вернуть' : 'Отменить мероприятие'}
          </Button>
          <Button block variant="secondary" onClick={() => setManageOpen(false)}>
            Не сейчас
          </Button>
        </div>
      </Sheet>
      {payment.sheet}
    </Screen>
  );
}
