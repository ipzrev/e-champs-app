/**
 * Доменные типы, которыми обмениваются клиент и сервер.
 * Денежные суммы хранятся и передаются в копейках (целые числа).
 */

export type PlatformKind = 'telegram' | 'max' | 'web';

export interface PublicUser {
  id: string;
  firstName: string;
  lastName: string | null;
  username: string | null;
  photoUrl: string | null;
  city: string | null;
  sport: string | null;
}

export interface UserProfile extends PublicUser {
  club: string | null;
  bio: string | null;
  platform: PlatformKind;
  createdAt: string;
}

export type OrgRole = 'owner' | 'admin';

export interface OrganizationSummary {
  id: string;
  name: string;
  city: string | null;
  logoUrl: string | null;
}

export interface Organization extends OrganizationSummary {
  description: string | null;
  contact: string | null;
  inn: string | null;
  ownerId: string;
  createdAt: string;
  eventsCount: number;
  myRole: OrgRole | null;
}

export interface Me {
  user: UserProfile;
  organizations: Organization[];
  stats: {
    registrations: number;
    upcoming: number;
    favorites: number;
  };
}

export type EventStatus = 'published' | 'cancelled';

export type RegistrationStatus = 'pending_payment' | 'confirmed' | 'cancelled';

export type PaymentStatus = 'unpaid' | 'paid' | 'free';

export interface MyRegistrationRef {
  id: string;
  status: RegistrationStatus;
  paymentStatus: PaymentStatus;
}

export interface EventSummary {
  id: string;
  title: string;
  sport: string;
  startsAt: string;
  endsAt: string | null;
  city: string;
  venue: string | null;
  posterUrl: string | null;
  feeAmount: number;
  currency: string;
  capacity: number | null;
  registrationDeadline: string | null;
  participantsCount: number;
  status: EventStatus;
  isFavorite: boolean;
  organization: OrganizationSummary;
  myRegistration: MyRegistrationRef | null;
}

export interface EventDocument {
  id: string;
  title: string;
  url: string;
  mime: string;
  size: number;
  createdAt: string;
}

export interface EventDetails extends EventSummary {
  description: string;
  documents: EventDocument[];
  participantsPreview: PublicUser[];
  commentsCount: number;
  canManage: boolean;
}

export interface Participant {
  registrationId: string;
  user: PublicUser;
  status: RegistrationStatus;
  /** Видно только организаторам; для остальных — null. */
  paymentStatus: PaymentStatus | null;
  registeredAt: string;
  paidAt: string | null;
}

export interface Comment {
  id: string;
  user: PublicUser;
  text: string;
  createdAt: string;
  canDelete: boolean;
}

export interface Registration {
  id: string;
  status: RegistrationStatus;
  paymentStatus: PaymentStatus;
  amount: number;
  createdAt: string;
  paidAt: string | null;
  event: EventSummary;
}

export type PaymentFlow =
  /** Счёт Telegram Payments: открыть через WebApp.openInvoice(url). */
  | 'telegram_invoice'
  /** Страница оплаты провайдера (ЮKassa): открыть ссылку, затем опрашивать статус. */
  | 'redirect'
  /** Тестовая оплата для разработки и демо-режима. */
  | 'mock';

export interface PaymentInit {
  paymentId: string;
  flow: PaymentFlow;
  url: string | null;
  amount: number;
  currency: string;
}

export type PaymentState = 'pending' | 'paid' | 'failed' | 'cancelled';

export interface PaymentInfo {
  id: string;
  registrationId: string;
  state: PaymentState;
  amount: number;
  currency: string;
}

export interface FeeTotals {
  participants: number;
  paid: number;
  unpaid: number;
  free: number;
  /** Собрано, копейки. */
  collected: number;
  /** Ожидается к оплате от неоплативших, копейки. */
  outstanding: number;
  /** Всего по ставкам взносов, копейки. */
  expected: number;
}

export interface EventStatsRow {
  event: Pick<EventSummary, 'id' | 'title' | 'startsAt' | 'feeAmount' | 'capacity' | 'status'>;
  totals: FeeTotals;
}

export interface OrganizationStats {
  organization: OrganizationSummary;
  totals: FeeTotals;
  events: EventStatsRow[];
}

export interface EventStats {
  event: EventSummary;
  totals: FeeTotals;
  participants: Participant[];
}

export type EventScope = 'all' | 'favorites' | 'registered' | 'organization';

export interface PublicProfile {
  user: PublicUser & { club: string | null; bio: string | null };
  organizations: OrganizationSummary[];
  startsCount: number;
}

export interface EventListQuery {
  scope?: EventScope;
  q?: string;
  sport?: string;
  orgId?: string;
  includePast?: boolean;
}
