import type { FeeTotals, PaymentStatus, RegistrationStatus } from './types';

export interface FeeRecord {
  status: RegistrationStatus;
  paymentStatus: PaymentStatus;
  /** Сумма взноса для этой заявки, копейки. */
  amount: number;
}

export function emptyTotals(): FeeTotals {
  return { participants: 0, paid: 0, unpaid: 0, free: 0, collected: 0, outstanding: 0, expected: 0 };
}

/** Сводка по взносам. Отменённые заявки не учитываются. */
export function computeFeeTotals(records: Iterable<FeeRecord>): FeeTotals {
  const t = emptyTotals();
  for (const r of records) {
    if (r.status === 'cancelled') continue;
    t.participants += 1;
    if (r.paymentStatus === 'free') {
      t.free += 1;
      continue;
    }
    t.expected += r.amount;
    if (r.paymentStatus === 'paid') {
      t.paid += 1;
      t.collected += r.amount;
    } else {
      t.unpaid += 1;
      t.outstanding += r.amount;
    }
  }
  return t;
}

export function mergeTotals(list: Iterable<FeeTotals>): FeeTotals {
  const t = emptyTotals();
  for (const x of list) {
    t.participants += x.participants;
    t.paid += x.paid;
    t.unpaid += x.unpaid;
    t.free += x.free;
    t.collected += x.collected;
    t.outstanding += x.outstanding;
    t.expected += x.expected;
  }
  return t;
}

/** Доля оплативших среди платных участников, 0…1. */
export function paidShare(t: FeeTotals): number {
  const payable = t.paid + t.unpaid;
  return payable === 0 ? 0 : t.paid / payable;
}
