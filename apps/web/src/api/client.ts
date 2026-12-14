import type {
  Comment,
  EventCreateInput,
  EventDetails,
  EventDocument,
  EventListQuery,
  EventStats,
  EventSummary,
  EventUpdateInput,
  Me,
  Organization,
  OrganizationCreateInput,
  OrganizationStats,
  Participant,
  PaymentInfo,
  PaymentInit,
  PlatformKind,
  ProfileUpdateInput,
  PublicProfile,
  Registration,
  UserProfile,
} from '@echamps/shared';

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string,
  ) {
    super(message);
  }
}

export type MeResponse = Me & { platform: PlatformKind; startParam: string | null };

/** Контракт данных приложения. Реализации: HttpApi (сервер) и DemoApi (данные на устройстве). */
export interface ApiClient {
  readonly mode: 'server' | 'demo';

  me(): Promise<MeResponse>;
  updateProfile(input: ProfileUpdateInput): Promise<UserProfile>;
  user(id: string): Promise<PublicProfile>;

  createOrganization(input: OrganizationCreateInput): Promise<Organization>;
  updateOrganization(id: string, input: OrganizationCreateInput): Promise<Organization>;
  organization(id: string): Promise<Organization>;
  organizationStats(id: string): Promise<OrganizationStats>;

  uploadPoster(file: Blob): Promise<string>;
  uploadLogo(file: Blob): Promise<string>;
  uploadAvatar(file: Blob): Promise<string>;

  events(query: EventListQuery): Promise<EventSummary[]>;
  event(id: string): Promise<EventDetails>;
  createEvent(input: EventCreateInput): Promise<EventDetails>;
  updateEvent(id: string, input: EventUpdateInput): Promise<EventDetails>;
  setFavorite(id: string, on: boolean): Promise<{ isFavorite: boolean }>;
  participants(eventId: string): Promise<Participant[]>;
  eventStats(eventId: string): Promise<EventStats>;

  uploadDocument(eventId: string, file: File, title: string): Promise<EventDocument>;
  deleteDocument(id: string): Promise<void>;

  comments(eventId: string): Promise<Comment[]>;
  addComment(eventId: string, text: string): Promise<Comment>;
  deleteComment(id: string): Promise<void>;

  register(eventId: string): Promise<Registration>;
  registrations(): Promise<Registration[]>;
  cancelRegistration(id: string): Promise<Registration>;

  createPayment(registrationId: string): Promise<PaymentInit>;
  payment(id: string): Promise<PaymentInfo>;
  confirmMockPayment(id: string): Promise<PaymentInfo>;

  /** Только демо-режим: вернуть исходные данные. */
  reset?(): Promise<void>;
}
