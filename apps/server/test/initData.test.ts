import { test } from 'node:test';
import assert from 'node:assert/strict';
import { InitDataError, signInitData, validateInitData } from '../src/auth/initData';

const TOKEN = '123456:TEST-token';
const user = JSON.stringify({ id: 42, first_name: 'Анна', username: 'anna' });

test('корректный initData проходит проверку', () => {
  const now = Math.floor(Date.now() / 1000);
  const raw = signInitData({ auth_date: String(now), query_id: 'AAE', user, start_param: 'evt_1' }, TOKEN);
  const r = validateInitData(raw, TOKEN, { maxAgeSeconds: 3600 });
  assert.equal(r.user.id, 42);
  assert.equal(r.user.first_name, 'Анна');
  assert.equal(r.startParam, 'evt_1');
});

test('подделанные данные отклоняются', () => {
  const now = Math.floor(Date.now() / 1000);
  const raw = signInitData({ auth_date: String(now), user }, TOKEN);
  const tampered = raw.replace('42', '43');
  assert.throws(() => validateInitData(tampered, TOKEN, { maxAgeSeconds: 3600 }), (e: unknown) => {
    return e instanceof InitDataError && e.reason === 'signature';
  });
  assert.throws(() => validateInitData(raw, 'other:token', { maxAgeSeconds: 3600 }), InitDataError);
});

test('устаревшие данные отклоняются', () => {
  const old = Math.floor(Date.now() / 1000) - 7200;
  const raw = signInitData({ auth_date: String(old), user }, TOKEN);
  assert.throws(() => validateInitData(raw, TOKEN, { maxAgeSeconds: 3600 }), (e: unknown) => {
    return e instanceof InitDataError && e.reason === 'expired';
  });
});

test('пример из документации Telegram: порядок полей не важен', () => {
  const now = Math.floor(Date.now() / 1000);
  const raw = signInitData({ user, auth_date: String(now), chat_type: 'private', signature: 'abc' }, TOKEN);
  const reordered = raw.split('&').reverse().join('&');
  assert.doesNotThrow(() => validateInitData(reordered, TOKEN, { maxAgeSeconds: 3600 }));
});
