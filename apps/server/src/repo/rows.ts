import type {
  EventStatus,
  OrgRole,
  PaymentState,
  PaymentStatus,
  PlatformKind,
  RegistrationStatus,
} from '@echamps/shared';

export interface UserRow {
  id: string;
  platform: PlatformKind;
  external_id: string;
  first_name: string;
  last_name: string | null;
  username: string | null;
  photo_url: string | null;
  city: string | null;
  sport: string | null;
  club: string | null;
  bio: string | null;
  profile_edited: number;
  photo_custom: number;
  created_at: string;
}

export interface OrgRow {
  id: string;
  name: string;
  description: string | null;
  city: string | null;
  contact: string | null;
  inn: string | null;
  logo_url: string | null;
  owner_id: string;
  created_at: string;
}

export interface EventRow {
  id: string;
  org_id: string;
  title: string;
  sport: string;
  description: string;
  starts_at: string;
  ends_at: string | null;
  city: string;
  venue: string | null;
  poster_url: string | null;
  fee_amount: number;
  currency: string;
  capacity: number | null;
  registration_deadline: string | null;
  status: EventStatus;
  search_text: string;
  created_by: string;
  created_at: string;
  updated_at: string;
}

/** Строка мероприятия с вычисляемыми полями для зрителя. */
export interface EventViewRow extends EventRow {
  org_name: string;
  org_city: string | null;
  org_logo: string | null;
  participants_count: number;
  is_favorite: number;
  my_reg_id: string | null;
  my_reg_status: RegistrationStatus | null;
  my_reg_payment: PaymentStatus | null;
}

export interface RegistrationRow {
  id: string;
  event_id: string;
  user_id: string;
  status: RegistrationStatus;
  payment_status: PaymentStatus;
  amount: number;
  created_at: string;
  paid_at: string | null;
  cancelled_at: string | null;
}

export interface PaymentRow {
  id: string;
  registration_id: string;
  user_id: string;
  amount: number;
  currency: string;
  provider: 'telegram' | 'yookassa' | 'mock';
  provider_payment_id: string | null;
  state: PaymentState;
  created_at: string;
  paid_at: string | null;
}

export interface MemberRow {
  org_id: string;
  user_id: string;
  role: OrgRole;
}
