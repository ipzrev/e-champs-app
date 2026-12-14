import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import {
  eventCreateSchema,
  kopecksToRubles,
  parseRublesInput,
  SPORTS,
  type EventDetails,
  type Sport,
} from '@echamps/shared';
import { useCreateEvent, useEvent, useMe, useUpdateEvent } from '@/hooks/queries';
import { fromLocalInput, toLocalInput } from '@/lib/format';
import { platform } from '@/platform';
import { Screen } from '@/components/Screen';
import { PosterPicker } from '@/components/PosterPicker';
import { SelectField, TextArea, TextField } from '@/components/fields';
import { Button, EmptyState, Section, Skeleton } from '@/components/ui';
import { useToast } from '@/components/Toast';

interface FormState {
  organizationId: string;
  title: string;
  sport: Sport;
  description: string;
  startsAt: string;
  endsAt: string;
  city: string;
  venue: string;
  fee: string;
  capacity: string;
  deadline: string;
  posterUrl: string | null;
}

type Errors = Partial<Record<keyof FormState, string>>;

function defaultStart(): string {
  const d = new Date(Date.now() + 14 * 86400000);
  d.setHours(9, 0, 0, 0);
  return toLocalInput(d.toISOString());
}

function fromEvent(e: EventDetails): FormState {
  return {
    organizationId: e.organization.id,
    title: e.title,
    sport: (SPORTS as readonly string[]).includes(e.sport) ? (e.sport as Sport) : 'Другое',
    description: e.description,
    startsAt: toLocalInput(e.startsAt),
    endsAt: toLocalInput(e.endsAt),
    city: e.city,
    venue: e.venue ?? '',
    fee: e.feeAmount ? String(kopecksToRubles(e.feeAmount)).replace('.', ',') : '',
    capacity: e.capacity ? String(e.capacity) : '',
    deadline: toLocalInput(e.registrationDeadline),
    posterUrl: e.posterUrl,
  };
}

/** Создание и редактирование мероприятия (модальный экран, без таб-бара). */
export function EventFormScreen() {
  const { id } = useParams();
  const editing = Boolean(id);
  const existing = useEvent(id ?? '');
  const me = useMe();

  if (editing && !existing.data) {
    return (
      <Screen title="Редактирование" back noTabbar>
        <Skeleton height={140} radius={22} />
      </Screen>
    );
  }
  const orgs = me.data?.organizations ?? [];
  if (!editing && orgs.length === 0) return <NeedOrganization />;
  return <EventForm event={editing ? existing.data! : null} organizations={orgs.map((o) => ({ value: o.id, label: o.name }))} />;
}

function NeedOrganization() {
  const navigate = useNavigate();
  return (
    <Screen title="Новое мероприятие" back noTabbar>
      <EmptyState
        icon="building"
        title="Сначала — организация"
        text="Мероприятия публикуются от имени организации: клуба, федерации или компании. Это займёт минуту."
        action={
          <Button onClick={() => navigate('/org/new', { replace: true })} icon="plus">
            Создать организацию
          </Button>
        }
      />
    </Screen>
  );
}

function EventForm({ event, organizations }: { event: EventDetails | null; organizations: { value: string; label: string }[] }) {
  const navigate = useNavigate();
  const toast = useToast();
  const create = useCreateEvent();
  const update = useUpdateEvent(event?.id ?? '');
  const [form, setForm] = useState<FormState>(() =>
    event
      ? fromEvent(event)
      : {
          organizationId: organizations[0]?.value ?? '',
          title: '',
          sport: 'Бег',
          description: '',
          startsAt: defaultStart(),
          endsAt: '',
          city: '',
          venue: '',
          fee: '',
          capacity: '',
          deadline: '',
          posterUrl: null,
        },
  );
  const [errors, setErrors] = useState<Errors>({});
  const initial = useMemo(() => JSON.stringify(form), []); // eslint-disable-line react-hooks/exhaustive-deps
  const dirty = JSON.stringify(form) !== initial;

  useEffect(() => {
    platform.setClosingConfirmation(dirty);
  }, [dirty]);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const submit = () => {
    const fee = parseRublesInput(form.fee);
    const capacity = form.capacity.trim() ? Number(form.capacity) : null;
    const nextErrors: Errors = {};
    if (fee === null) nextErrors.fee = 'Введите сумму, например 1500 или 1500,50';
    if (capacity !== null && (!Number.isInteger(capacity) || capacity < 1)) nextErrors.capacity = 'Целое число больше нуля';
    const payload = {
      organizationId: form.organizationId,
      title: form.title,
      sport: form.sport,
      description: form.description,
      startsAt: fromLocalInput(form.startsAt) ?? '',
      endsAt: fromLocalInput(form.endsAt),
      city: form.city,
      venue: form.venue || null,
      feeAmount: fee ?? 0,
      capacity,
      registrationDeadline: fromLocalInput(form.deadline),
      posterUrl: form.posterUrl,
    };
    const parsed = eventCreateSchema.safeParse(payload);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const path = issue.path[0];
        const key = (
          { startsAt: 'startsAt', endsAt: 'endsAt', registrationDeadline: 'deadline', feeAmount: 'fee', organizationId: 'organizationId' } as Record<
            string,
            keyof FormState
          >
        )[String(path)] ?? (path as keyof FormState);
        if (!nextErrors[key]) nextErrors[key] = issue.message;
      }
    }
    if (!event && Date.parse(payload.startsAt) < Date.now()) nextErrors.startsAt = 'Дата старта уже прошла';
    if (Object.keys(nextErrors).length) {
      setErrors(nextErrors);
      platform.haptic.notify('error');
      toast.show('Проверьте выделенные поля', 'error');
      return;
    }
    const done = (e: EventDetails) => {
      platform.setClosingConfirmation(false);
      toast.show(event ? 'Изменения сохранены' : 'Мероприятие опубликовано', 'success');
      navigate(`/event/${e.id}`, { replace: true });
    };
    if (event) {
      const { organizationId: _org, ...patch } = payload;
      update.mutate(patch, { onSuccess: done, onError: (e) => toast.error(e) });
    } else {
      create.mutate(payload, { onSuccess: done, onError: (e) => toast.error(e) });
    }
  };

  const busy = create.isPending || update.isPending;

  return (
    <Screen title={event ? 'Редактирование' : 'Новое мероприятие'} back noTabbar>
      <Section>
        <PosterPicker value={form.posterUrl} onChange={(url) => set('posterUrl', url)} title={form.title} />
      </Section>

      <Section title="Основное">
        <div className="list">
          {!event && organizations.length > 1 && (
            <SelectField
              label="Организатор"
              value={form.organizationId}
              options={organizations}
              onChange={(e) => set('organizationId', e.target.value)}
              error={errors.organizationId}
            />
          )}
          <TextField
            label="Название"
            placeholder="Например, Осенний полумарафон"
            value={form.title}
            maxLength={140}
            onChange={(e) => set('title', e.target.value)}
            error={errors.title}
          />
          <SelectField
            label="Вид спорта"
            value={form.sport}
            options={SPORTS.map((s) => ({ value: s, label: s }))}
            onChange={(e) => set('sport', e.target.value as Sport)}
          />
          <TextArea
            label="Описание"
            placeholder="Дистанции, программа, что взять с собой"
            value={form.description}
            maxLength={5000}
            onChange={(e) => set('description', e.target.value)}
          />
        </div>
      </Section>

      <Section title="Когда и где">
        <div className="list">
          <TextField label="Начало" type="datetime-local" value={form.startsAt} onChange={(e) => set('startsAt', e.target.value)} error={errors.startsAt} />
          <TextField
            label="Окончание"
            type="datetime-local"
            value={form.endsAt}
            onChange={(e) => set('endsAt', e.target.value)}
            error={errors.endsAt}
            hint="Необязательно"
          />
          <TextField label="Город" value={form.city} maxLength={80} onChange={(e) => set('city', e.target.value)} error={errors.city} autoComplete="address-level2" />
          <TextField label="Место старта" placeholder="Адрес или ориентир" value={form.venue} maxLength={200} onChange={(e) => set('venue', e.target.value)} />
        </div>
      </Section>

      <Section title="Участие" footer="Взнос оплачивается сразу после подачи заявки. Оставьте поле пустым, если участие бесплатное.">
        <div className="list">
          <TextField
            label="Стартовый взнос"
            inputMode="decimal"
            placeholder="0"
            value={form.fee}
            onChange={(e) => set('fee', e.target.value)}
            error={errors.fee}
            suffix="₽"
          />
          <TextField
            label="Количество мест"
            inputMode="numeric"
            placeholder="Без ограничения"
            value={form.capacity}
            onChange={(e) => set('capacity', e.target.value.replace(/\D/g, ''))}
            error={errors.capacity}
          />
          <TextField
            label="Приём заявок до"
            type="datetime-local"
            value={form.deadline}
            onChange={(e) => set('deadline', e.target.value)}
            error={errors.deadline}
            hint="Необязательно — по умолчанию до старта"
          />
        </div>
      </Section>

      {!event && (
        <p className="section__footer">Документы (положение, схема трассы) можно добавить на странице мероприятия после публикации.</p>
      )}

      <div className="form-dock">
        <Button block loading={busy} onClick={submit}>
          {event ? 'Сохранить' : 'Опубликовать'}
        </Button>
      </div>
    </Screen>
  );
}
