import {
  commentCreateSchema,
  computeFeeTotals,
  documentMetaSchema,
  eventCreateSchema,
  eventUpdateSchema,
  firstIssue,
  initialRegistrationState,
  mergeTotals,
  organizationCreateSchema,
  profileUpdateSchema,
  registrationBlock,
  REGISTRATION_BLOCK_TEXT,
  type Comment,
  type EventDetails,
  type EventSummary,
  type Organization,
  type OrganizationSummary,
  type Participant,
  type PublicUser,
  type Registration,
  type UserProfile,
} from '@echamps/shared';
import type { z } from 'zod';
import type { Platform } from '@/platform';
import { ApiError, type ApiClient, type MeResponse } from '../client';
import { kv } from './idb';
import { seedDemo } from './seed';
import { DEMO_STATE_VERSION, type DemoState, type DEvent, type DOrg, type DUser } from './state';

const STATE_KEY = 'state';
const FILE_PREFIX = 'idb:';
const LATENCY = 160;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const uid = (prefix: string) => `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
const nowIso = () => new Date().toISOString();

function parse<S extends z.ZodTypeAny>(schema: S, data: unknown): z.output<S> {
  const r = schema.safeParse(data);
  if (!r.success) throw new ApiError(firstIssue(r.error), 400, 'validation');
  return r.data;
}

const notFound = (m: string) => new ApiError(m, 404, 'not_found');
const forbidden = (m = 'Недостаточно прав') => new ApiError(m, 403, 'forbidden');
const conflict = (m: string, code = 'conflict') => new ApiError(m, 409, code);

/**
 * Демо-режим: полноценная реализация API в браузере. Данные и файлы — в IndexedDB
 * на устройстве пользователя. Повторяет правила сервера (общие функции из @echamps/shared).
 */
export class DemoApi implements ApiClient {
  readonly mode = 'demo' as const;
  private state!: DemoState;
  private readonly urls = new Map<string, string>();
  private ready: Promise<void>;

  constructor(private readonly platform: Platform) {
    this.ready = this.load();
  }

  private async load() {
    for (const key of await kv.keys()) {
      if (typeof key === 'string' && key.startsWith('file:')) {
        const blob = await kv.get<Blob>(key);
        if (blob) this.urls.set(key.slice(5), URL.createObjectURL(blob));
      }
    }
    const saved = await kv.get<DemoState>(STATE_KEY);
    if (saved && saved.version === DEMO_STATE_VERSION) {
      this.state = saved;
      return;
    }
    this.state = seedDemo(this.platform.user);
    await this.persist();
  }

  /** Сбросить демо-данные к исходным. */
  async reset() {
    await kv.clear();
    for (const u of this.urls.values()) URL.revokeObjectURL(u);
    this.urls.clear();
    this.ready = this.load();
    await this.ready;
  }

  private async saveFile(blob: Blob): Promise<string> {
    const id = uid('file');
    await kv.set(`file:${id}`, blob);
    this.urls.set(id, URL.createObjectURL(blob));
    return `${FILE_PREFIX}${id}`;
  }

  private fileUrl(ref: string | null): string | null {
    if (!ref) return null;
    if (!ref.startsWith(FILE_PREFIX)) return ref;
    return this.urls.get(ref.slice(FILE_PREFIX.length)) ?? null;
  }

  /** Обратное преобразование: object URL → ссылка на файл в хранилище. */
  private fileRef(url: string | null | undefined): string | null {
    if (!url) return null;
    if (url.startsWith(FILE_PREFIX)) return url;
    for (const [id, u] of this.urls) if (u === url) return `${FILE_PREFIX}${id}`;
    throw new ApiError('Изображение нужно загрузить через приложение', 400, 'validation');
  }

  private persist() {
    return kv.set(STATE_KEY, this.state);
  }

  /** Обёртка: дождаться загрузки, сымитировать сеть, сохранить изменения. */
  private async op<T>(fn: () => T, write = false): Promise<T> {
    await this.ready;
    await sleep(LATENCY);
    const result = fn();
    if (write) await this.persist();
    return structuredClone(result);
  }

  // ---------- Справочные преобразования ----------

  private get currentUser(): DUser {
    return this.state.users.find((u) => u.id === this.state.meId)!;
  }

  private userRow(id: string): DUser {
    const u = this.state.users.find((x) => x.id === id);
    if (!u) throw notFound('Пользователь не найден');
    return u;
  }

  private pub(u: DUser): PublicUser {
    return {
      id: u.id,
      firstName: u.firstName,
      lastName: u.lastName,
      username: u.username,
      photoUrl: this.fileUrl(u.photoUrl),
      city: u.city,
      sport: u.sport,
    };
  }

  private profile(u: DUser): UserProfile {
    return { ...this.pub(u), club: u.club, bio: u.bio, platform: this.platform.kind, createdAt: u.createdAt };
  }

  private orgRow(id: string): DOrg {
    const o = this.state.orgs.find((x) => x.id === id);
    if (!o) throw notFound('Организация не найдена');
    return o;
  }

  private role(orgId: string, userId = this.state.meId) {
    return this.state.members.find((m) => m.orgId === orgId && m.userId === userId)?.role ?? null;
  }

  private orgSummary(o: DOrg): OrganizationSummary {
    return { id: o.id, name: o.name, city: o.city, logoUrl: this.fileUrl(o.logoUrl) };
  }

  private toOrg(o: DOrg): Organization {
    return {
      ...this.orgSummary(o),
      description: o.description,
      contact: o.contact,
      inn: o.inn,
      ownerId: o.ownerId,
      createdAt: o.createdAt,
      eventsCount: this.state.events.filter((e) => e.orgId === o.id && e.status === 'published').length,
      myRole: this.role(o.id),
    };
  }

  private eventRow(id: string): DEvent {
    const e = this.state.events.find((x) => x.id === id);
    if (!e) throw notFound('Мероприятие не найдено');
    return e;
  }

  private activeRegs(eventId: string) {
    return this.state.registrations.filter((r) => r.eventId === eventId && r.status !== 'cancelled');
  }

  private summary(e: DEvent): EventSummary {
    const mine = this.activeRegs(e.id).find((r) => r.userId === this.state.meId);
    return {
      id: e.id,
      title: e.title,
      sport: e.sport,
      startsAt: e.startsAt,
      endsAt: e.endsAt,
      city: e.city,
      venue: e.venue,
      posterUrl: this.fileUrl(e.posterUrl),
      feeAmount: e.feeAmount,
      currency: e.currency,
      capacity: e.capacity,
      registrationDeadline: e.registrationDeadline,
      participantsCount: this.activeRegs(e.id).length,
      status: e.status,
      isFavorite: this.state.favorites.some((f) => f.eventId === e.id && f.userId === this.state.meId),
      organization: this.orgSummary(this.orgRow(e.orgId)),
      myRegistration: mine ? { id: mine.id, status: mine.status, paymentStatus: mine.paymentStatus } : null,
    };
  }

  private details(e: DEvent): EventDetails {
    const regs = this.activeRegs(e.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return {
      ...this.summary(e),
      description: e.description,
      documents: this.state.documents
        .filter((d) => d.eventId === e.id)
        .map((d) => ({
          id: d.id,
          title: d.title,
          url: this.fileUrl(d.fileUrl) ?? '',
          mime: d.mime,
          size: d.size,
          createdAt: d.createdAt,
        })),
      participantsPreview: regs.slice(0, 8).map((r) => this.pub(this.userRow(r.userId))),
      commentsCount: this.state.comments.filter((c) => c.eventId === e.id).length,
      canManage: this.role(e.orgId) !== null,
    };
  }

  private registration(r: DemoState['registrations'][number]): Registration {
    return {
      id: r.id,
      status: r.status,
      paymentStatus: r.paymentStatus,
      amount: r.amount,
      createdAt: r.createdAt,
      paidAt: r.paidAt,
      event: this.summary(this.eventRow(r.eventId)),
    };
  }

  private participantList(eventId: string, withPayment: boolean): Participant[] {
    return this.activeRegs(eventId)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map((r) => ({
        registrationId: r.id,
        user: this.pub(this.userRow(r.userId)),
        status: r.status,
        paymentStatus: withPayment ? r.paymentStatus : null,
        registeredAt: r.createdAt,
        paidAt: r.paidAt,
      }));
  }

  private requireManager(eventId: string): DEvent {
    const e = this.eventRow(eventId);
    if (!this.role(e.orgId)) throw forbidden('Управлять мероприятием может только организатор');
    return e;
  }

  // ---------- Профиль ----------

  me = () =>
    this.op((): MeResponse => {
      const meId = this.state.meId;
      const mine = this.state.registrations.filter((r) => r.userId === meId && r.status !== 'cancelled');
      return {
        user: this.profile(this.currentUser),
        organizations: this.state.orgs.filter((o) => this.role(o.id)).map((o) => this.toOrg(o)),
        stats: {
          registrations: mine.length,
          upcoming: mine.filter((r) => Date.parse(this.eventRow(r.eventId).startsAt) >= Date.now()).length,
          favorites: this.state.favorites.filter((f) => f.userId === meId).length,
        },
        platform: this.platform.kind,
        startParam: this.platform.startParam,
      };
    });

  updateProfile: ApiClient['updateProfile'] = (input) =>
    this.op(() => {
      const { photoUrl, ...data } = parse(profileUpdateSchema, input);
      Object.assign(this.currentUser, data);
      if (photoUrl !== undefined) this.currentUser.photoUrl = photoUrl ? this.fileRef(photoUrl) : null;
      return this.profile(this.currentUser);
    }, true);

  user: ApiClient['user'] = (id) =>
    this.op(() => {
      const u = this.userRow(id);
      return {
        user: { ...this.pub(u), club: u.club, bio: u.bio },
        organizations: this.state.orgs.filter((o) => this.role(o.id, id)).map((o) => this.orgSummary(o)),
        startsCount: this.state.registrations.filter((r) => r.userId === id && r.status !== 'cancelled').length,
      };
    });

  // ---------- Организации ----------

  createOrganization: ApiClient['createOrganization'] = (input) =>
    this.op(() => {
      const data = parse(organizationCreateSchema, input);
      const org: DOrg = {
        id: uid('org'),
        ...data,
        logoUrl: this.fileRef(data.logoUrl),
        ownerId: this.state.meId,
        createdAt: nowIso(),
      };
      this.state.orgs.push(org);
      this.state.members.push({ orgId: org.id, userId: this.state.meId, role: 'owner' });
      return this.toOrg(org);
    }, true);

  updateOrganization: ApiClient['updateOrganization'] = (id, input) =>
    this.op(() => {
      const o = this.orgRow(id);
      if (!this.role(id)) throw forbidden('Вы не состоите в этой организации');
      const data = parse(organizationCreateSchema, input);
      Object.assign(o, data, { logoUrl: this.fileRef(data.logoUrl) });
      return this.toOrg(o);
    }, true);

  organization: ApiClient['organization'] = (id) => this.op(() => this.toOrg(this.orgRow(id)));

  organizationStats: ApiClient['organizationStats'] = (id) =>
    this.op(() => {
      const o = this.orgRow(id);
      if (!this.role(id)) throw forbidden('Вы не состоите в этой организации');
      const rows = this.state.events
        .filter((e) => e.orgId === id)
        .sort((a, b) => b.startsAt.localeCompare(a.startsAt))
        .map((e) => ({
          event: {
            id: e.id,
            title: e.title,
            startsAt: e.startsAt,
            feeAmount: e.feeAmount,
            capacity: e.capacity,
            status: e.status,
          },
          totals: computeFeeTotals(this.state.registrations.filter((r) => r.eventId === e.id)),
        }));
      return { organization: this.orgSummary(o), totals: mergeTotals(rows.map((r) => r.totals)), events: rows };
    });

  // ---------- Файлы ----------

  uploadPoster: ApiClient['uploadPoster'] = async (file) => {
    await this.ready;
    const ref = await this.saveFile(file);
    return this.fileUrl(ref)!;
  };

  uploadLogo: ApiClient['uploadLogo'] = this.uploadPoster;

  uploadAvatar: ApiClient['uploadAvatar'] = this.uploadPoster;

  // ---------- Мероприятия ----------

  events: ApiClient['events'] = (query) =>
    this.op(() => {
      const scope = query.scope ?? 'all';
      const meId = this.state.meId;
      const since = Date.now() - 12 * 3600000;
      const q = query.q?.trim().toLowerCase();
      let list = this.state.events.filter((e) => {
        if (scope === 'favorites' && !this.state.favorites.some((f) => f.eventId === e.id && f.userId === meId))
          return false;
        if (scope === 'registered' && !this.activeRegs(e.id).some((r) => r.userId === meId)) return false;
        if (scope === 'organization' && e.orgId !== query.orgId) return false;
        if (scope === 'all' && e.status !== 'published') return false;
        if (query.orgId && e.orgId !== query.orgId) return false;
        if (!query.includePast && scope !== 'registered' && scope !== 'organization') {
          if (Date.parse(e.endsAt ?? e.startsAt) < since) return false;
        }
        if (query.sport && e.sport !== query.sport) return false;
        if (q) {
          const org = this.orgRow(e.orgId).name;
          const hay = [e.title, e.city, e.venue ?? '', e.sport, org].join(' ').toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });
      list = list.sort((a, b) =>
        scope === 'registered' ? b.startsAt.localeCompare(a.startsAt) : a.startsAt.localeCompare(b.startsAt),
      );
      return list.map((e) => this.summary(e));
    });

  event: ApiClient['event'] = (id) => this.op(() => this.details(this.eventRow(id)));

  createEvent: ApiClient['createEvent'] = (input) =>
    this.op(() => {
      const data = parse(eventCreateSchema, input);
      if (!this.role(data.organizationId)) throw forbidden('Вы не состоите в этой организации');
      const e: DEvent = {
        id: uid('evt'),
        orgId: data.organizationId,
        title: data.title,
        sport: data.sport,
        description: data.description,
        startsAt: new Date(data.startsAt).toISOString(),
        endsAt: data.endsAt ? new Date(data.endsAt).toISOString() : null,
        city: data.city,
        venue: data.venue,
        posterUrl: this.fileRef(data.posterUrl),
        feeAmount: data.feeAmount,
        currency: 'RUB',
        capacity: data.capacity,
        registrationDeadline: data.registrationDeadline ? new Date(data.registrationDeadline).toISOString() : null,
        status: 'published',
        createdBy: this.state.meId,
        createdAt: nowIso(),
      };
      this.state.events.push(e);
      return this.details(e);
    }, true);

  updateEvent: ApiClient['updateEvent'] = (id, input) =>
    this.op(() => {
      const e = this.requireManager(id);
      const patch = parse(eventUpdateSchema, input);
      const regs = this.state.registrations.filter((r) => r.eventId === id);
      if (patch.feeAmount !== undefined && patch.feeAmount !== e.feeAmount && regs.some((r) => r.paymentStatus === 'paid')) {
        throw conflict('Нельзя изменить взнос: уже есть оплаченные заявки');
      }
      const prevFee = e.feeAmount;
      if (patch.title !== undefined) e.title = patch.title;
      if (patch.sport !== undefined) e.sport = patch.sport;
      if (patch.description !== undefined) e.description = patch.description;
      if (patch.startsAt !== undefined) e.startsAt = new Date(patch.startsAt).toISOString();
      if (patch.endsAt !== undefined) e.endsAt = patch.endsAt ? new Date(patch.endsAt).toISOString() : null;
      if (patch.city !== undefined) e.city = patch.city;
      if (patch.venue !== undefined) e.venue = patch.venue;
      if (patch.posterUrl !== undefined) e.posterUrl = this.fileRef(patch.posterUrl);
      if (patch.feeAmount !== undefined) e.feeAmount = patch.feeAmount;
      if (patch.capacity !== undefined) e.capacity = patch.capacity;
      if (patch.registrationDeadline !== undefined)
        e.registrationDeadline = patch.registrationDeadline ? new Date(patch.registrationDeadline).toISOString() : null;
      if (patch.status !== undefined) e.status = patch.status;
      if (e.endsAt && e.endsAt < e.startsAt) throw new ApiError('Окончание раньше начала', 400, 'validation');
      for (const r of regs) {
        if (e.feeAmount === 0 && prevFee > 0 && r.status === 'pending_payment') {
          Object.assign(r, { status: 'confirmed', paymentStatus: 'free', amount: 0 });
        } else if (e.feeAmount !== prevFee && r.paymentStatus === 'unpaid') {
          r.amount = e.feeAmount;
        }
      }
      return this.details(e);
    }, true);

  setFavorite: ApiClient['setFavorite'] = (id, on) =>
    this.op(() => {
      this.eventRow(id);
      const meId = this.state.meId;
      this.state.favorites = this.state.favorites.filter((f) => !(f.eventId === id && f.userId === meId));
      if (on) this.state.favorites.push({ userId: meId, eventId: id });
      return { isFavorite: on };
    }, true);

  participants: ApiClient['participants'] = (eventId) =>
    this.op(() => {
      const e = this.eventRow(eventId);
      return this.participantList(eventId, this.role(e.orgId) !== null);
    });

  eventStats: ApiClient['eventStats'] = (eventId) =>
    this.op(() => {
      const e = this.requireManager(eventId);
      return {
        event: this.summary(e),
        totals: computeFeeTotals(this.state.registrations.filter((r) => r.eventId === eventId)),
        participants: this.participantList(eventId, true),
      };
    });

  // ---------- Документы ----------

  uploadDocument: ApiClient['uploadDocument'] = async (eventId, file, title) => {
    await this.ready;
    this.requireManager(eventId);
    const meta = parse(documentMetaSchema, { title: title || file.name.replace(/\.[^.]+$/, '') });
    const ref = await this.saveFile(file);
    const doc = {
      id: uid('doc'),
      eventId,
      title: meta.title,
      fileUrl: ref,
      mime: file.type || 'application/octet-stream',
      size: file.size,
      createdAt: nowIso(),
    };
    this.state.documents.push(doc);
    await this.persist();
    return { id: doc.id, title: doc.title, url: this.fileUrl(ref)!, mime: doc.mime, size: doc.size, createdAt: doc.createdAt };
  };

  deleteDocument: ApiClient['deleteDocument'] = (id) =>
    this.op(() => {
      const d = this.state.documents.find((x) => x.id === id);
      if (!d) throw notFound('Документ не найден');
      this.requireManager(d.eventId);
      this.state.documents = this.state.documents.filter((x) => x.id !== id);
    }, true);

  // ---------- Комментарии ----------

  comments: ApiClient['comments'] = (eventId) =>
    this.op(() => {
      const e = this.eventRow(eventId);
      const manager = this.role(e.orgId) !== null;
      return this.state.comments
        .filter((c) => c.eventId === eventId)
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
        .map(
          (c): Comment => ({
            id: c.id,
            user: this.pub(this.userRow(c.userId)),
            text: c.text,
            createdAt: c.createdAt,
            canDelete: manager || c.userId === this.state.meId,
          }),
        );
    });

  addComment: ApiClient['addComment'] = (eventId, text) =>
    this.op(() => {
      this.eventRow(eventId);
      const data = parse(commentCreateSchema, { text });
      const c = { id: uid('cmt'), eventId, userId: this.state.meId, text: data.text, createdAt: nowIso() };
      this.state.comments.push(c);
      return { id: c.id, user: this.pub(this.currentUser), text: c.text, createdAt: c.createdAt, canDelete: true };
    }, true);

  deleteComment: ApiClient['deleteComment'] = (id) =>
    this.op(() => {
      const c = this.state.comments.find((x) => x.id === id);
      if (!c) throw notFound('Комментарий не найден');
      if (c.userId !== this.state.meId && !this.role(this.eventRow(c.eventId).orgId)) throw forbidden();
      this.state.comments = this.state.comments.filter((x) => x.id !== id);
    }, true);

  // ---------- Заявки и оплата ----------

  register: ApiClient['register'] = (eventId) =>
    this.op(() => {
      const e = this.eventRow(eventId);
      const active = this.activeRegs(eventId);
      const block = registrationBlock({
        status: e.status,
        startsAt: e.startsAt,
        registrationDeadline: e.registrationDeadline,
        capacity: e.capacity,
        participantsCount: active.length,
        hasActiveRegistration: active.some((r) => r.userId === this.state.meId),
      });
      if (block) throw conflict(REGISTRATION_BLOCK_TEXT[block], `registration_${block}`);
      const state = initialRegistrationState(e.feeAmount);
      const r = {
        id: uid('reg'),
        eventId,
        userId: this.state.meId,
        ...state,
        amount: e.feeAmount,
        createdAt: nowIso(),
        paidAt: null,
      };
      this.state.registrations.push(r);
      return this.registration(r);
    }, true);

  registrations: ApiClient['registrations'] = () =>
    this.op(() =>
      this.state.registrations
        .filter((r) => r.userId === this.state.meId)
        .map((r) => this.registration(r))
        .sort((a, b) => b.event.startsAt.localeCompare(a.event.startsAt)),
    );

  cancelRegistration: ApiClient['cancelRegistration'] = (id) =>
    this.op(() => {
      const r = this.state.registrations.find((x) => x.id === id);
      if (!r) throw notFound('Заявка не найдена');
      const manager = this.role(this.eventRow(r.eventId).orgId) !== null;
      if (r.userId !== this.state.meId && !manager) throw forbidden();
      if (r.paymentStatus === 'paid' && !manager) {
        throw conflict('Заявка оплачена. Для отмены и возврата взноса свяжитесь с организатором');
      }
      r.status = 'cancelled';
      return this.registration(r);
    }, true);

  createPayment: ApiClient['createPayment'] = (registrationId) =>
    this.op(() => {
      const r = this.state.registrations.find((x) => x.id === registrationId);
      if (!r || r.userId !== this.state.meId) throw notFound('Заявка не найдена');
      if (r.status === 'cancelled') throw conflict('Заявка отменена');
      if (r.paymentStatus !== 'unpaid') throw conflict('Заявка не требует оплаты');
      const p = {
        id: uid('pay'),
        registrationId,
        userId: this.state.meId,
        amount: r.amount,
        currency: 'RUB',
        state: 'pending' as const,
        createdAt: nowIso(),
      };
      this.state.payments.push(p);
      return { paymentId: p.id, flow: 'mock' as const, url: null, amount: p.amount, currency: p.currency };
    }, true);

  payment: ApiClient['payment'] = (id) =>
    this.op(() => {
      const p = this.state.payments.find((x) => x.id === id);
      if (!p) throw notFound('Платёж не найден');
      return { id: p.id, registrationId: p.registrationId, state: p.state, amount: p.amount, currency: p.currency };
    });

  confirmMockPayment: ApiClient['confirmMockPayment'] = (id) =>
    this.op(() => {
      const p = this.state.payments.find((x) => x.id === id);
      if (!p) throw notFound('Платёж не найден');
      const r = this.state.registrations.find((x) => x.id === p.registrationId)!;
      if (p.state !== 'paid') {
        p.state = 'paid';
        r.paymentStatus = 'paid';
        r.paidAt = nowIso();
        if (r.status !== 'cancelled') r.status = 'confirmed';
      }
      return { id: p.id, registrationId: p.registrationId, state: p.state, amount: p.amount, currency: p.currency };
    }, true);
}
