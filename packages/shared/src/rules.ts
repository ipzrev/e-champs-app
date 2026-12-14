import type { EventSummary, PaymentStatus, RegistrationStatus } from './types';

export type RegistrationBlock =
  | 'cancelled'
  | 'finished'
  | 'deadline'
  | 'full'
  | 'already';

export interface RegistrationCheckInput {
  status: EventSummary['status'];
  startsAt: string;
  registrationDeadline: string | null;
  capacity: number | null;
  participantsCount: number;
  hasActiveRegistration: boolean;
}

/** Можно ли подать заявку; возвращает причину отказа или null. */
export function registrationBlock(e: RegistrationCheckInput, now = Date.now()): RegistrationBlock | null {
  if (e.status === 'cancelled') return 'cancelled';
  if (e.hasActiveRegistration) return 'already';
  if (Date.parse(e.startsAt) <= now) return 'finished';
  if (e.registrationDeadline && Date.parse(e.registrationDeadline) < now) return 'deadline';
  if (e.capacity !== null && e.participantsCount >= e.capacity) return 'full';
  return null;
}

export const REGISTRATION_BLOCK_TEXT: Record<RegistrationBlock, string> = {
  cancelled: 'Мероприятие отменено',
  finished: 'Мероприятие уже началось',
  deadline: 'Приём заявок завершён',
  full: 'Все места заняты',
  already: 'Вы уже зарегистрированы',
};

/** Начальные статусы заявки в зависимости от размера взноса. */
export function initialRegistrationState(feeAmount: number): {
  status: RegistrationStatus;
  paymentStatus: PaymentStatus;
} {
  return feeAmount > 0
    ? { status: 'pending_payment', paymentStatus: 'unpaid' }
    : { status: 'confirmed', paymentStatus: 'free' };
}

export function isActiveRegistration(status: RegistrationStatus): boolean {
  return status !== 'cancelled';
}
