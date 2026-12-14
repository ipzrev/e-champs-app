import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeFeeTotals,
  eventCreateSchema,
  formatMoney,
  initialRegistrationState,
  paidShare,
  parseRublesInput,
  registrationBlock,
  toProviderAmount,
} from '../src/index';

test('деньги: форматирование и разбор', () => {
  assert.equal(formatMoney(150000), '1 500 ₽');
  assert.equal(formatMoney(150050), '1 500,50 ₽');
  assert.equal(toProviderAmount(150005), '1500.05');
  assert.equal(parseRublesInput('1 500,5'), 150050);
  assert.equal(parseRublesInput(''), 0);
  assert.equal(parseRublesInput('12,345'), null);
  assert.equal(parseRublesInput('abc'), null);
});

test('статистика взносов', () => {
  const t = computeFeeTotals([
    { status: 'confirmed', paymentStatus: 'paid', amount: 100000 },
    { status: 'confirmed', paymentStatus: 'paid', amount: 100000 },
    { status: 'pending_payment', paymentStatus: 'unpaid', amount: 100000 },
    { status: 'cancelled', paymentStatus: 'unpaid', amount: 100000 },
    { status: 'confirmed', paymentStatus: 'free', amount: 0 },
  ]);
  assert.deepEqual(t, {
    participants: 4,
    paid: 2,
    unpaid: 1,
    free: 1,
    collected: 200000,
    outstanding: 100000,
    expected: 300000,
  });
  assert.equal(paidShare(t), 2 / 3);
});

test('правила регистрации', () => {
  const base = {
    status: 'published' as const,
    startsAt: new Date(Date.now() + 86400000).toISOString(),
    registrationDeadline: null,
    capacity: 2,
    participantsCount: 1,
    hasActiveRegistration: false,
  };
  assert.equal(registrationBlock(base), null);
  assert.equal(registrationBlock({ ...base, participantsCount: 2 }), 'full');
  assert.equal(registrationBlock({ ...base, hasActiveRegistration: true }), 'already');
  assert.equal(registrationBlock({ ...base, status: 'cancelled' }), 'cancelled');
  assert.equal(
    registrationBlock({ ...base, registrationDeadline: new Date(Date.now() - 1000).toISOString() }),
    'deadline',
  );
  assert.deepEqual(initialRegistrationState(0), { status: 'confirmed', paymentStatus: 'free' });
  assert.deepEqual(initialRegistrationState(100), { status: 'pending_payment', paymentStatus: 'unpaid' });
});

test('схема мероприятия проверяет даты', () => {
  const starts = new Date(Date.now() + 86400000).toISOString();
  const ok = eventCreateSchema.safeParse({
    organizationId: 'o1',
    title: 'Забег',
    sport: 'Бег',
    startsAt: starts,
    city: 'Казань',
    feeAmount: 0,
  });
  assert.ok(ok.success);
  const bad = eventCreateSchema.safeParse({
    organizationId: 'o1',
    title: 'Забег',
    sport: 'Бег',
    startsAt: starts,
    endsAt: new Date(Date.now()).toISOString(),
    city: 'Казань',
    feeAmount: 0,
  });
  assert.ok(!bad.success);
});
