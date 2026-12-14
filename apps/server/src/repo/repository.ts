import {
  computeFeeTotals,
  type FeeRecord,
  initialRegistrationState,
  mergeTotals,
  registrationBlock,
  REGISTRATION_BLOCK_TEXT,
  type Comment,
  type EventCreateData,
  type EventDetails,
  type EventDocument,
  type EventListQuery,
  type EventStats,
  type EventSummary,
  type Me,
  type Organization,
  type OrganizationStats,
  type OrganizationSummary,
  type OrgRole,
  type Participant,
  type PaymentInfo,
  type PlatformKind,
  type PublicProfile,
  type PublicUser,
  type Registration,
  type UserProfile,
} from '@echamps/shared';
import { transaction, type Db } from '../db/database';
import { conflict, forbidden, notFound, badRequest } from '../util/errors';
import { newId, nowIso } from '../util/ids';
import type { FileStorage } from '../storage';
import type { EventRow, EventViewRow, MemberRow, OrgRow, PaymentRow, RegistrationRow, UserRow } from './rows';

type Params = Record<string, string | number | null>;

export interface PlatformUserInput {
  platform: PlatformKind;
  externalId: string;
  firstName: string;
  lastName: string | null;
  username: string | null;
  photoUrl: string | null;
}

export interface ProfileData {
  firstName: string;
  lastName: string | null;
  city: string | null;
  sport: string | null;
  club: string | null;
  bio: string | null;
}

export interface OrganizationData {
  name: string;
  description: string | null;
  city: string | null;
  contact: string | null;
  inn: string | null;
  logoUrl: string | null;
}

const EVENT_VIEW_SELECT = `
SELECT e.*,
  o.name AS org_name, o.city AS org_city, o.logo_url AS org_logo,
  (SELECT COUNT(*) FROM registrations r WHERE r.event_id = e.id AND r.status != 'cancelled') AS participants_count,
  EXISTS (SELECT 1 FROM favorites f WHERE f.event_id = e.id AND f.user_id = :viewer) AS is_favorite,
  mr.id AS my_reg_id, mr.status AS my_reg_status, mr.payment_status AS my_reg_payment
FROM events e
JOIN organizations o ON o.id = e.org_id
LEFT JOIN registrations mr ON mr.event_id = e.id AND mr.user_id = :viewer AND mr.status != 'cancelled'`;

/**
 * Слой доступа к данным. Все методы синхронные (node:sqlite),
 * бизнес-правила общие с клиентом и лежат в @echamps/shared.
 */
export class Repository {
  constructor(
    private readonly db: Db,
    private readonly storage: FileStorage,
  ) {}

  // ---------- Файлы: в базе храним имя файла, наружу отдаём URL ----------

  private fileUrl(value: string | null): string | null {
    if (!value) return null;
    if (/^https?:\/\//.test(value)) return value;
    return this.storage.publicUrl(value);
  }

  // ---------- Пользователи ----------

  upsertPlatformUser(input: PlatformUserInput): UserRow {
    const existing = this.db
      .prepare('SELECT * FROM users WHERE platform = ? AND external_id = ?')
      .get(input.platform, input.externalId) as UserRow | undefined;
    if (existing) {
      // Своё фото пользователя не перезаписываем фото из мессенджера
      const photo = existing.photo_custom ? existing.photo_url : (input.photoUrl ?? existing.photo_url);
      if (existing.profile_edited) {
        this.db.prepare('UPDATE users SET username = ?, photo_url = ? WHERE id = ?').run(input.username, photo, existing.id);
      } else {
        this.db
          .prepare('UPDATE users SET first_name = ?, last_name = ?, username = ?, photo_url = ? WHERE id = ?')
          .run(input.firstName, input.lastName, input.username, photo, existing.id);
      }
      return this.userRow(existing.id);
    }
    const id = newId('usr');
    this.db
      .prepare(
        `INSERT INTO users (id, platform, external_id, first_name, last_name, username, photo_url, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        id,
        input.platform,
        input.externalId,
        input.firstName,
        input.lastName,
        input.username,
        input.photoUrl,
        nowIso(),
      );
    return this.userRow(id);
  }

  userRow(id: string): UserRow {
    const row = this.db.prepare('SELECT * FROM users WHERE id = ?').get(id) as UserRow | undefined;
    if (!row) throw notFound('Пользователь не найден');
    return row;
  }

  findUserByExternal(platform: PlatformKind, externalId: string): UserRow | undefined {
    return this.db
      .prepare('SELECT * FROM users WHERE platform = ? AND external_id = ?')
      .get(platform, externalId) as UserRow | undefined;
  }

  toPublicUser(u: UserRow): PublicUser {
    return {
      id: u.id,
      firstName: u.first_name,
      lastName: u.last_name,
      username: u.username,
      photoUrl: this.fileUrl(u.photo_url),
      city: u.city,
      sport: u.sport,
    };
  }

  toProfile(u: UserRow): UserProfile {
    return { ...this.toPublicUser(u), club: u.club, bio: u.bio, platform: u.platform, createdAt: u.created_at };
  }

  /** photoFile: имя загруженного файла; null — убрать своё фото; undefined — не менять. */
  updateProfile(userId: string, data: ProfileData, photoFile?: string | null): UserProfile {
    this.db
      .prepare(
        `UPDATE users SET first_name = ?, last_name = ?, city = ?, sport = ?, club = ?, bio = ?, profile_edited = 1
         WHERE id = ?`,
      )
      .run(data.firstName, data.lastName, data.city, data.sport, data.club, data.bio, userId);
    if (photoFile !== undefined) {
      this.db
        .prepare('UPDATE users SET photo_url = ?, photo_custom = ? WHERE id = ?')
        .run(photoFile, photoFile ? 1 : 0, userId);
    }
    return this.toProfile(this.userRow(userId));
  }

  me(userId: string): Me {
    const user = this.toProfile(this.userRow(userId));
    const now = nowIso();
    const s = this.db
      .prepare(
        `SELECT
          (SELECT COUNT(*) FROM registrations WHERE user_id = :u AND status != 'cancelled') AS registrations,
          (SELECT COUNT(*) FROM registrations r JOIN events e ON e.id = r.event_id
             WHERE r.user_id = :u AND r.status != 'cancelled' AND e.starts_at >= :now) AS upcoming,
          (SELECT COUNT(*) FROM favorites WHERE user_id = :u) AS favorites`,
      )
      .get({ u: userId, now }) as Me['stats'];
    return { user, organizations: this.listUserOrganizations(userId), stats: { ...s } };
  }

  publicProfile(userId: string): PublicProfile {
    const u = this.userRow(userId);
    const orgs = this.db
      .prepare(
        `SELECT o.* FROM organizations o JOIN org_members m ON m.org_id = o.id
         WHERE m.user_id = ? ORDER BY o.created_at`,
      )
      .all(userId) as unknown as OrgRow[];
    const starts = this.db
      .prepare(`SELECT COUNT(*) AS n FROM registrations WHERE user_id = ? AND status != 'cancelled'`)
      .get(userId) as { n: number };
    return {
      user: { ...this.toPublicUser(u), club: u.club, bio: u.bio },
      organizations: orgs.map((o) => this.orgSummary(o)),
      startsCount: starts.n,
    };
  }

  // ---------- Организации ----------

  private orgSummary(o: Pick<OrgRow, 'id' | 'name' | 'city' | 'logo_url'>): OrganizationSummary {
    return { id: o.id, name: o.name, city: o.city, logoUrl: this.fileUrl(o.logo_url) };
  }

  private toOrganization(o: OrgRow, viewerId: string | null): Organization {
    const count = this.db
      .prepare(`SELECT COUNT(*) AS n FROM events WHERE org_id = ? AND status = 'published'`)
      .get(o.id) as { n: number };
    return {
      ...this.orgSummary(o),
      description: o.description,
      contact: o.contact,
      inn: o.inn,
      ownerId: o.owner_id,
      createdAt: o.created_at,
      eventsCount: count.n,
      myRole: viewerId ? this.orgRole(o.id, viewerId) : null,
    };
  }

  createOrganization(userId: string, data: OrganizationData): Organization {
    const id = newId('org');
    const now = nowIso();
    transaction(this.db, () => {
      this.db
        .prepare(
          `INSERT INTO organizations (id, name, description, city, contact, inn, logo_url, owner_id, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(id, data.name, data.description, data.city, data.contact, data.inn, data.logoUrl, userId, now);
      this.db
        .prepare(`INSERT INTO org_members (org_id, user_id, role, created_at) VALUES (?, ?, 'owner', ?)`)
        .run(id, userId, now);
    });
    return this.getOrganization(id, userId);
  }

  updateOrganization(orgId: string, userId: string, data: OrganizationData): Organization {
    this.requireOrgRole(orgId, userId);
    this.db
      .prepare(
        `UPDATE organizations SET name = ?, description = ?, city = ?, contact = ?, inn = ?, logo_url = ? WHERE id = ?`,
      )
      .run(data.name, data.description, data.city, data.contact, data.inn, data.logoUrl, orgId);
    return this.getOrganization(orgId, userId);
  }

  orgRow(orgId: string): OrgRow {
    const o = this.db.prepare('SELECT * FROM organizations WHERE id = ?').get(orgId) as OrgRow | undefined;
    if (!o) throw notFound('Организация не найдена');
    return o;
  }

  getOrganization(orgId: string, viewerId: string | null): Organization {
    return this.toOrganization(this.orgRow(orgId), viewerId);
  }

  listUserOrganizations(userId: string): Organization[] {
    const rows = this.db
      .prepare(
        `SELECT o.* FROM organizations o JOIN org_members m ON m.org_id = o.id
         WHERE m.user_id = ? ORDER BY o.created_at`,
      )
      .all(userId) as unknown as OrgRow[];
    return rows.map((o) => this.toOrganization(o, userId));
  }

  orgRole(orgId: string, userId: string): OrgRole | null {
    const m = this.db
      .prepare('SELECT * FROM org_members WHERE org_id = ? AND user_id = ?')
      .get(orgId, userId) as MemberRow | undefined;
    return m?.role ?? null;
  }

  requireOrgRole(orgId: string, userId: string): OrgRole {
    this.orgRow(orgId);
    const role = this.orgRole(orgId, userId);
    if (!role) throw forbidden('Вы не состоите в этой организации');
    return role;
  }

  // ---------- Мероприятия ----------

  private eventRow(id: string): EventRow {
    const e = this.db.prepare('SELECT * FROM events WHERE id = ?').get(id) as EventRow | undefined;
    if (!e) throw notFound('Мероприятие не найдено');
    return e;
  }

  private toSummary(r: EventViewRow): EventSummary {
    return {
      id: r.id,
      title: r.title,
      sport: r.sport,
      startsAt: r.starts_at,
      endsAt: r.ends_at,
      city: r.city,
      venue: r.venue,
      posterUrl: this.fileUrl(r.poster_url),
      feeAmount: r.fee_amount,
      currency: r.currency,
      capacity: r.capacity,
      registrationDeadline: r.registration_deadline,
      participantsCount: r.participants_count,
      status: r.status,
      isFavorite: Boolean(r.is_favorite),
      organization: { id: r.org_id, name: r.org_name, city: r.org_city, logoUrl: this.fileUrl(r.org_logo) },
      myRegistration: r.my_reg_id
        ? { id: r.my_reg_id, status: r.my_reg_status!, paymentStatus: r.my_reg_payment! }
        : null,
    };
  }

  private viewRow(eventId: string, viewerId: string): EventViewRow {
    const r = this.db.prepare(`${EVENT_VIEW_SELECT} WHERE e.id = :id`).get({ viewer: viewerId, id: eventId }) as
      | EventViewRow
      | undefined;
    if (!r) throw notFound('Мероприятие не найдено');
    return r;
  }

  getEventSummary(eventId: string, viewerId: string): EventSummary {
    return this.toSummary(this.viewRow(eventId, viewerId));
  }

  listEvents(viewerId: string, query: EventListQuery): EventSummary[] {
    const where: string[] = [];
    const params: Params = { viewer: viewerId };
    const scope = query.scope ?? 'all';
    if (scope === 'favorites') {
      where.push('EXISTS (SELECT 1 FROM favorites f2 WHERE f2.event_id = e.id AND f2.user_id = :viewer)');
    } else if (scope === 'registered') {
      where.push('mr.id IS NOT NULL');
    } else if (scope === 'organization') {
      if (!query.orgId) throw badRequest('Не указана организация');
      where.push('e.org_id = :org');
      params.org = query.orgId;
    } else {
      where.push(`e.status = 'published'`);
    }
    if (query.orgId && scope !== 'organization') {
      where.push('e.org_id = :org');
      params.org = query.orgId;
    }
    if (!query.includePast && scope !== 'registered' && scope !== 'organization') {
      where.push('COALESCE(e.ends_at, e.starts_at) >= :since');
      params.since = new Date(Date.now() - 12 * 3600 * 1000).toISOString();
    }
    if (query.sport) {
      where.push('e.sport = :sport');
      params.sport = query.sport;
    }
    if (query.q) {
      where.push(`(e.search_text LIKE :q ESCAPE '\\' OR lower(o.name) LIKE :q ESCAPE '\\')`);
      params.q = `%${query.q.toLowerCase().replace(/[\\%_]/g, (m) => `\\${m}`)}%`;
    }
    const sql = `${EVENT_VIEW_SELECT} ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
      ORDER BY e.starts_at ${scope === 'registered' ? 'DESC' : 'ASC'} LIMIT 200`;
    const rows = this.db.prepare(sql).all(params) as unknown as EventViewRow[];
    return rows.map((r) => this.toSummary(r));
  }

  canManageEvent(eventId: string, userId: string): boolean {
    const e = this.eventRow(eventId);
    return this.orgRole(e.org_id, userId) !== null;
  }

  requireEventManager(eventId: string, userId: string): EventRow {
    const e = this.eventRow(eventId);
    if (!this.orgRole(e.org_id, userId)) throw forbidden('Управлять мероприятием может только организатор');
    return e;
  }

  getEventDetails(eventId: string, viewerId: string): EventDetails {
    const row = this.viewRow(eventId, viewerId);
    const preview = this.db
      .prepare(
        `SELECT u.* FROM registrations r JOIN users u ON u.id = r.user_id
         WHERE r.event_id = ? AND r.status != 'cancelled' ORDER BY r.created_at DESC LIMIT 8`,
      )
      .all(eventId) as unknown as UserRow[];
    const comments = this.db.prepare('SELECT COUNT(*) AS n FROM comments WHERE event_id = ?').get(eventId) as {
      n: number;
    };
    return {
      ...this.toSummary(row),
      description: row.description,
      documents: this.listDocuments(eventId),
      participantsPreview: preview.map((u) => this.toPublicUser(u)),
      commentsCount: comments.n,
      canManage: this.orgRole(row.org_id, viewerId) !== null,
    };
  }

  private searchText(e: { title: string; city: string; venue: string | null; sport: string }): string {
    return [e.title, e.city, e.venue ?? '', e.sport].join(' ').toLowerCase();
  }

  createEvent(userId: string, data: EventCreateData, posterFile: string | null): EventDetails {
    this.requireOrgRole(data.organizationId, userId);
    const id = newId('evt');
    const now = nowIso();
    this.db
      .prepare(
        `INSERT INTO events (id, org_id, title, sport, description, starts_at, ends_at, city, venue, poster_url,
           fee_amount, currency, capacity, registration_deadline, status, search_text, created_by, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'RUB', ?, ?, 'published', ?, ?, ?, ?)`,
      )
      .run(
        id,
        data.organizationId,
        data.title,
        data.sport,
        data.description,
        new Date(data.startsAt).toISOString(),
        data.endsAt ? new Date(data.endsAt).toISOString() : null,
        data.city,
        data.venue,
        posterFile,
        data.feeAmount,
        data.capacity,
        data.registrationDeadline ? new Date(data.registrationDeadline).toISOString() : null,
        this.searchText(data),
        userId,
        now,
        now,
      );
    return this.getEventDetails(id, userId);
  }

  updateEvent(
    eventId: string,
    userId: string,
    patch: Partial<Omit<EventCreateData, 'organizationId'>> & { status?: 'published' | 'cancelled' },
    posterFile: string | null | undefined,
  ): EventDetails {
    const e = this.requireEventManager(eventId, userId);
    const hasPaid = (
      this.db
        .prepare(`SELECT COUNT(*) AS n FROM registrations WHERE event_id = ? AND payment_status = 'paid'`)
        .get(eventId) as { n: number }
    ).n;
    if (patch.feeAmount !== undefined && patch.feeAmount !== e.fee_amount && hasPaid > 0) {
      throw conflict('Нельзя изменить взнос: уже есть оплаченные заявки');
    }
    const next = {
      title: patch.title ?? e.title,
      sport: patch.sport ?? e.sport,
      description: patch.description ?? e.description,
      starts_at: patch.startsAt ? new Date(patch.startsAt).toISOString() : e.starts_at,
      ends_at: patch.endsAt !== undefined ? (patch.endsAt ? new Date(patch.endsAt).toISOString() : null) : e.ends_at,
      city: patch.city ?? e.city,
      venue: patch.venue !== undefined ? patch.venue : e.venue,
      poster_url: posterFile !== undefined ? posterFile : e.poster_url,
      fee_amount: patch.feeAmount ?? e.fee_amount,
      capacity: patch.capacity !== undefined ? patch.capacity : e.capacity,
      registration_deadline:
        patch.registrationDeadline !== undefined
          ? patch.registrationDeadline
            ? new Date(patch.registrationDeadline).toISOString()
            : null
          : e.registration_deadline,
      status: patch.status ?? e.status,
    };
    if (next.ends_at && next.ends_at < next.starts_at) throw badRequest('Окончание раньше начала');
    this.db
      .prepare(
        `UPDATE events SET title = ?, sport = ?, description = ?, starts_at = ?, ends_at = ?, city = ?, venue = ?,
           poster_url = ?, fee_amount = ?, capacity = ?, registration_deadline = ?, status = ?, search_text = ?,
           updated_at = ? WHERE id = ?`,
      )
      .run(
        next.title,
        next.sport,
        next.description,
        next.starts_at,
        next.ends_at,
        next.city,
        next.venue,
        next.poster_url,
        next.fee_amount,
        next.capacity,
        next.registration_deadline,
        next.status,
        this.searchText({ title: next.title, city: next.city, venue: next.venue, sport: next.sport }),
        nowIso(),
        eventId,
      );
    // Неоплаченные заявки на платное мероприятие при снятии взноса становятся бесплатными
    if (next.fee_amount === 0 && e.fee_amount > 0) {
      this.db
        .prepare(
          `UPDATE registrations SET status = 'confirmed', payment_status = 'free', amount = 0
           WHERE event_id = ? AND status = 'pending_payment'`,
        )
        .run(eventId);
    } else if (next.fee_amount !== e.fee_amount) {
      this.db
        .prepare(`UPDATE registrations SET amount = ? WHERE event_id = ? AND payment_status = 'unpaid'`)
        .run(next.fee_amount, eventId);
    }
    return this.getEventDetails(eventId, userId);
  }

  eventPosterFile(eventId: string): string | null {
    return this.eventRow(eventId).poster_url;
  }

  // ---------- Избранное ----------

  setFavorite(userId: string, eventId: string, on: boolean): void {
    this.eventRow(eventId);
    if (on) {
      this.db
        .prepare('INSERT OR IGNORE INTO favorites (user_id, event_id, created_at) VALUES (?, ?, ?)')
        .run(userId, eventId, nowIso());
    } else {
      this.db.prepare('DELETE FROM favorites WHERE user_id = ? AND event_id = ?').run(userId, eventId);
    }
  }

  // ---------- Документы ----------

  listDocuments(eventId: string): EventDocument[] {
    const rows = this.db
      .prepare('SELECT * FROM event_documents WHERE event_id = ? ORDER BY created_at')
      .all(eventId) as unknown as {
      id: string;
      title: string;
      file_name: string;
      mime: string;
      size: number;
      created_at: string;
    }[];
    return rows.map((d) => ({
      id: d.id,
      title: d.title,
      url: this.storage.publicUrl(d.file_name),
      mime: d.mime,
      size: d.size,
      createdAt: d.created_at,
    }));
  }

  addDocument(eventId: string, userId: string, doc: { title: string; fileName: string; mime: string; size: number }) {
    this.requireEventManager(eventId, userId);
    const id = newId('doc');
    this.db
      .prepare(
        'INSERT INTO event_documents (id, event_id, title, file_name, mime, size, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      )
      .run(id, eventId, doc.title, doc.fileName, doc.mime, doc.size, nowIso());
    return this.listDocuments(eventId).find((d) => d.id === id)!;
  }

  deleteDocument(docId: string, userId: string): string {
    const d = this.db.prepare('SELECT * FROM event_documents WHERE id = ?').get(docId) as
      | { event_id: string; file_name: string }
      | undefined;
    if (!d) throw notFound('Документ не найден');
    this.requireEventManager(d.event_id, userId);
    this.db.prepare('DELETE FROM event_documents WHERE id = ?').run(docId);
    return d.file_name;
  }

  // ---------- Комментарии ----------

  listComments(eventId: string, viewerId: string): Comment[] {
    this.eventRow(eventId);
    const manager = this.canManageEvent(eventId, viewerId);
    const rows = this.db
      .prepare(
        `SELECT c.id AS c_id, c.text AS c_text, c.created_at AS c_created, u.*
         FROM comments c JOIN users u ON u.id = c.user_id
         WHERE c.event_id = ? ORDER BY c.created_at ASC LIMIT 500`,
      )
      .all(eventId) as unknown as (UserRow & { c_id: string; c_text: string; c_created: string })[];
    return rows.map((r) => ({
      id: r.c_id,
      user: this.toPublicUser(r),
      text: r.c_text,
      createdAt: r.c_created,
      canDelete: manager || r.id === viewerId,
    }));
  }

  addComment(eventId: string, userId: string, text: string): Comment {
    this.eventRow(eventId);
    const id = newId('cmt');
    const createdAt = nowIso();
    this.db
      .prepare('INSERT INTO comments (id, event_id, user_id, text, created_at) VALUES (?, ?, ?, ?, ?)')
      .run(id, eventId, userId, text, createdAt);
    return { id, user: this.toPublicUser(this.userRow(userId)), text, createdAt, canDelete: true };
  }

  deleteComment(commentId: string, userId: string): void {
    const c = this.db.prepare('SELECT * FROM comments WHERE id = ?').get(commentId) as
      | { event_id: string; user_id: string }
      | undefined;
    if (!c) throw notFound('Комментарий не найден');
    if (c.user_id !== userId && !this.canManageEvent(c.event_id, userId)) throw forbidden();
    this.db.prepare('DELETE FROM comments WHERE id = ?').run(commentId);
  }

  // ---------- Участники и заявки ----------

  listParticipants(eventId: string, viewerId: string): Participant[] {
    this.eventRow(eventId);
    const manager = this.canManageEvent(eventId, viewerId);
    return this.participantsQuery(eventId).map((p) => (manager ? p : { ...p, paymentStatus: null }));
  }

  private participantsQuery(eventId: string): Participant[] {
    const rows = this.db
      .prepare(
        `SELECT r.id AS reg_id, r.status AS reg_status, r.payment_status, r.created_at AS reg_created, r.paid_at,
                u.* FROM registrations r JOIN users u ON u.id = r.user_id
         WHERE r.event_id = ? AND r.status != 'cancelled' ORDER BY r.created_at ASC`,
      )
      .all(eventId) as unknown as (UserRow & {
      reg_id: string;
      reg_status: Participant['status'];
      payment_status: NonNullable<Participant['paymentStatus']>;
      reg_created: string;
      paid_at: string | null;
    })[];
    return rows.map((r) => ({
      registrationId: r.reg_id,
      user: this.toPublicUser(r),
      status: r.reg_status,
      paymentStatus: r.payment_status,
      registeredAt: r.reg_created,
      paidAt: r.paid_at,
    }));
  }

  registrationRow(id: string): RegistrationRow {
    const r = this.db.prepare('SELECT * FROM registrations WHERE id = ?').get(id) as RegistrationRow | undefined;
    if (!r) throw notFound('Заявка не найдена');
    return r;
  }

  private toRegistration(r: RegistrationRow, viewerId: string): Registration {
    return {
      id: r.id,
      status: r.status,
      paymentStatus: r.payment_status,
      amount: r.amount,
      createdAt: r.created_at,
      paidAt: r.paid_at,
      event: this.getEventSummary(r.event_id, viewerId),
    };
  }

  register(eventId: string, userId: string): Registration {
    const reg = transaction(this.db, () => {
      const e = this.eventRow(eventId);
      const count = (
        this.db
          .prepare(`SELECT COUNT(*) AS n FROM registrations WHERE event_id = ? AND status != 'cancelled'`)
          .get(eventId) as { n: number }
      ).n;
      const active = this.db
        .prepare(`SELECT id FROM registrations WHERE event_id = ? AND user_id = ? AND status != 'cancelled'`)
        .get(eventId, userId);
      const block = registrationBlock({
        status: e.status,
        startsAt: e.starts_at,
        registrationDeadline: e.registration_deadline,
        capacity: e.capacity,
        participantsCount: count,
        hasActiveRegistration: Boolean(active),
      });
      if (block) throw conflict(REGISTRATION_BLOCK_TEXT[block], `registration_${block}`);
      const id = newId('reg');
      const state = initialRegistrationState(e.fee_amount);
      this.db
        .prepare(
          `INSERT INTO registrations (id, event_id, user_id, status, payment_status, amount, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(id, eventId, userId, state.status, state.paymentStatus, e.fee_amount, nowIso());
      return this.registrationRow(id);
    });
    return this.toRegistration(reg, userId);
  }

  myRegistrations(userId: string): Registration[] {
    const rows = this.db
      .prepare(
        `SELECT r.* FROM registrations r JOIN events e ON e.id = r.event_id
         WHERE r.user_id = ? ORDER BY e.starts_at DESC`,
      )
      .all(userId) as unknown as RegistrationRow[];
    return rows.map((r) => this.toRegistration(r, userId));
  }

  getRegistration(id: string, userId: string): Registration {
    const r = this.registrationRow(id);
    if (r.user_id !== userId && !this.canManageEvent(r.event_id, userId)) throw forbidden();
    return this.toRegistration(r, userId);
  }

  cancelRegistration(id: string, userId: string): Registration {
    const r = this.registrationRow(id);
    const manager = this.canManageEvent(r.event_id, userId);
    if (r.user_id !== userId && !manager) throw forbidden();
    if (r.status === 'cancelled') return this.toRegistration(r, userId);
    if (r.payment_status === 'paid' && !manager) {
      throw conflict('Заявка оплачена. Для отмены и возврата взноса свяжитесь с организатором');
    }
    this.db
      .prepare(`UPDATE registrations SET status = 'cancelled', cancelled_at = ? WHERE id = ?`)
      .run(nowIso(), id);
    this.db
      .prepare(`UPDATE payments SET state = 'cancelled' WHERE registration_id = ? AND state = 'pending'`)
      .run(id);
    return this.toRegistration(this.registrationRow(id), userId);
  }

  // ---------- Платежи ----------

  createPayment(registrationId: string, userId: string, provider: PaymentRow['provider']): PaymentRow {
    const r = this.registrationRow(registrationId);
    if (r.user_id !== userId) throw forbidden('Оплатить можно только свою заявку');
    if (r.status === 'cancelled') throw conflict('Заявка отменена');
    if (r.payment_status !== 'unpaid') throw conflict('Заявка не требует оплаты');
    const e = this.eventRow(r.event_id);
    if (e.status === 'cancelled') throw conflict('Мероприятие отменено');
    const id = newId('pay');
    this.db
      .prepare(
        `INSERT INTO payments (id, registration_id, user_id, amount, currency, provider, state, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 'pending', ?)`,
      )
      .run(id, registrationId, userId, r.amount, e.currency, provider, nowIso());
    return this.paymentRow(id);
  }

  paymentRow(id: string): PaymentRow {
    const p = this.db.prepare('SELECT * FROM payments WHERE id = ?').get(id) as PaymentRow | undefined;
    if (!p) throw notFound('Платёж не найден');
    return p;
  }

  setProviderPaymentId(paymentId: string, providerPaymentId: string): void {
    this.db.prepare('UPDATE payments SET provider_payment_id = ? WHERE id = ?').run(providerPaymentId, paymentId);
  }

  toPaymentInfo(p: PaymentRow): PaymentInfo {
    return { id: p.id, registrationId: p.registration_id, state: p.state, amount: p.amount, currency: p.currency };
  }

  /** Отметить платёж оплаченным. Идемпотентно. Сумма сверяется с суммой платежа. */
  markPaymentPaid(paymentId: string, paidAmount: number, providerPaymentId?: string): PaymentRow {
    return transaction(this.db, () => {
      const p = this.paymentRow(paymentId);
      if (p.state === 'paid') return p;
      if (paidAmount !== p.amount) throw badRequest('Сумма оплаты не совпадает', 'amount_mismatch');
      const now = nowIso();
      this.db
        .prepare(
          `UPDATE payments SET state = 'paid', paid_at = ?, provider_payment_id = COALESCE(?, provider_payment_id)
           WHERE id = ?`,
        )
        .run(now, providerPaymentId ?? null, paymentId);
      this.db
        .prepare(
          `UPDATE registrations SET payment_status = 'paid', paid_at = ?,
             status = CASE WHEN status = 'cancelled' THEN status ELSE 'confirmed' END
           WHERE id = ?`,
        )
        .run(now, p.registration_id);
      return this.paymentRow(paymentId);
    });
  }

  markPaymentState(paymentId: string, state: 'failed' | 'cancelled'): void {
    this.db.prepare(`UPDATE payments SET state = ? WHERE id = ? AND state = 'pending'`).run(state, paymentId);
  }

  findPaymentByProviderId(provider: PaymentRow['provider'], providerPaymentId: string): PaymentRow | undefined {
    return this.db
      .prepare('SELECT * FROM payments WHERE provider = ? AND provider_payment_id = ?')
      .get(provider, providerPaymentId) as PaymentRow | undefined;
  }

  paymentContext(p: PaymentRow): { event: EventRow; user: UserRow } {
    const r = this.registrationRow(p.registration_id);
    return { event: this.eventRow(r.event_id), user: this.userRow(p.user_id) };
  }

  // ---------- Статистика ----------

  eventStats(eventId: string, userId: string): EventStats {
    this.requireEventManager(eventId, userId);
    const participants = this.participantsQuery(eventId);
    const records = this.db
      .prepare('SELECT status, payment_status AS paymentStatus, amount FROM registrations WHERE event_id = ?')
      .all(eventId) as unknown as FeeRecord[];
    return {
      event: this.getEventSummary(eventId, userId),
      totals: computeFeeTotals(records),
      participants,
    };
  }

  organizationStats(orgId: string, userId: string): OrganizationStats {
    this.requireOrgRole(orgId, userId);
    const org = this.orgRow(orgId);
    const events = this.db
      .prepare('SELECT * FROM events WHERE org_id = ? ORDER BY starts_at DESC')
      .all(orgId) as unknown as EventRow[];
    const rows = events.map((e) => {
      const records = this.db
        .prepare('SELECT status, payment_status AS paymentStatus, amount FROM registrations WHERE event_id = ?')
        .all(e.id) as unknown as FeeRecord[];
      return {
        event: {
          id: e.id,
          title: e.title,
          startsAt: e.starts_at,
          feeAmount: e.fee_amount,
          capacity: e.capacity,
          status: e.status,
        },
        totals: computeFeeTotals(records),
      };
    });
    return { organization: this.orgSummary(org), totals: mergeTotals(rows.map((r) => r.totals)), events: rows };
  }
}
