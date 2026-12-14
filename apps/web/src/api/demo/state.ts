import type { EventStatus, OrgRole, PaymentState, PaymentStatus, PlatformKind, RegistrationStatus } from '@echamps/shared';

export interface DUser {
  id: string;
  platform: PlatformKind;
  firstName: string;
  lastName: string | null;
  username: string | null;
  photoUrl: string | null;
  city: string | null;
  sport: string | null;
  club: string | null;
  bio: string | null;
  createdAt: string;
}

export interface DOrg {
  id: string;
  name: string;
  description: string | null;
  city: string | null;
  contact: string | null;
  inn: string | null;
  logoUrl: string | null;
  ownerId: string;
  createdAt: string;
}

export interface DEvent {
  id: string;
  orgId: string;
  title: string;
  sport: string;
  description: string;
  startsAt: string;
  endsAt: string | null;
  city: string;
  venue: string | null;
  posterUrl: string | null;
  feeAmount: number;
  currency: string;
  capacity: number | null;
  registrationDeadline: string | null;
  status: EventStatus;
  createdBy: string;
  createdAt: string;
}

export interface DDocument {
  id: string;
  eventId: string;
  title: string;
  fileUrl: string;
  mime: string;
  size: number;
  createdAt: string;
}

export interface DRegistration {
  id: string;
  eventId: string;
  userId: string;
  status: RegistrationStatus;
  paymentStatus: PaymentStatus;
  amount: number;
  createdAt: string;
  paidAt: string | null;
}

export interface DPayment {
  id: string;
  registrationId: string;
  userId: string;
  amount: number;
  currency: string;
  state: PaymentState;
  createdAt: string;
}

export interface DComment {
  id: string;
  eventId: string;
  userId: string;
  text: string;
  createdAt: string;
}

export interface DemoState {
  version: number;
  meId: string;
  users: DUser[];
  orgs: DOrg[];
  members: { orgId: string; userId: string; role: OrgRole }[];
  events: DEvent[];
  documents: DDocument[];
  favorites: { userId: string; eventId: string }[];
  registrations: DRegistration[];
  payments: DPayment[];
  comments: DComment[];
}

/** При изменении структуры или начальных данных увеличьте — демо-данные на устройствах пересоздадутся. */
export const DEMO_STATE_VERSION = 2;
