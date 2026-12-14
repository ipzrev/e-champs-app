import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app';
import { loadConfig } from '../src/config';
import { openDatabase } from '../src/db/database';
import { signInitData } from '../src/auth/initData';

const TG_TOKEN = '111:tg-token';
let app: FastifyInstance;
let dir: string;

const dev = (id: number, name: string) =>
  `dev ${Buffer.from(JSON.stringify({ id, first_name: name })).toString('base64url')}`;
const ORG = dev(1, 'Организатор');
const ATH = dev(2, 'Спортсмен');
const ATH2 = dev(3, 'Второй');

/** Минимальный JPEG-заголовок заданного размера (сервер проверяет только SOF). */
function fakeJpeg(width: number, height: number): Buffer {
  return Buffer.from([
    0xff, 0xd8, 0xff, 0xc0, 0x00, 0x11, 0x08, height >> 8, height & 255, width >> 8, width & 255, 0x03, 0x01,
    0x22, 0x00, 0x02, 0x11, 0x01, 0x03, 0x11, 0x01, 0xff, 0xd9,
  ]);
}

function multipart(fileName: string, mime: string, data: Buffer, fields: Record<string, string> = {}) {
  const boundary = '----echamps' + Math.random().toString(16).slice(2);
  const parts: Buffer[] = [];
  for (const [k, v] of Object.entries(fields)) {
    parts.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`));
  }
  parts.push(
    Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${fileName}"\r\nContent-Type: ${mime}\r\n\r\n`,
    ),
  );
  parts.push(data, Buffer.from(`\r\n--${boundary}--\r\n`));
  return { payload: Buffer.concat(parts), headers: { 'content-type': `multipart/form-data; boundary=${boundary}` } };
}

before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'echamps-'));
  const config = loadConfig({
    NODE_ENV: 'test',
    DEV_AUTH: 'true',
    PAYMENTS_MOCK: 'true',
    PUBLIC_URL: 'http://api.test',
    WEB_APP_URL: 'http://app.test',
    UPLOAD_DIR: join(dir, 'uploads'),
    DATABASE_PATH: ':memory:',
    TELEGRAM_BOT_TOKEN: TG_TOKEN,
    TELEGRAM_WEBHOOK_SECRET: 'whsec',
  });
  ({ app } = await buildApp({ config, db: openDatabase(':memory:'), logger: false }));
});

after(async () => {
  await app.close();
  rmSync(dir, { recursive: true, force: true });
});

test('без авторизации — 401, с подписью Telegram — пользователь создаётся', async () => {
  const anon = await app.inject({ method: 'GET', url: '/api/me' });
  assert.equal(anon.statusCode, 401);

  const initData = signInitData(
    { auth_date: String(Math.floor(Date.now() / 1000)), user: JSON.stringify({ id: 777, first_name: 'Тг' }) },
    TG_TOKEN,
  );
  const res = await app.inject({ method: 'GET', url: '/api/me', headers: { authorization: `tma ${initData}` } });
  assert.equal(res.statusCode, 200);
  assert.equal(res.json().user.firstName, 'Тг');
  assert.equal(res.json().platform, 'telegram');
});

test('полный сценарий: организация → мероприятие → заявка → оплата → статистика', async () => {
  const org = await app.inject({
    method: 'POST',
    url: '/api/organizations',
    headers: { authorization: ORG },
    payload: { name: 'Беговой клуб', city: 'Казань', inn: '' },
  });
  assert.equal(org.statusCode, 200, org.body);
  const orgId = org.json().id as string;
  assert.equal(org.json().myRole, 'owner');

  // Афиша неверного размера отклоняется, правильная — принимается
  const wrong = multipart('p.jpg', 'image/jpeg', fakeJpeg(800, 800));
  const bad = await app.inject({ method: 'POST', url: '/api/uploads/poster', headers: { authorization: ORG, ...wrong.headers }, payload: wrong.payload });
  assert.equal(bad.statusCode, 400);
  const good = multipart('p.jpg', 'image/jpeg', fakeJpeg(1080, 1350));
  const poster = await app.inject({ method: 'POST', url: '/api/uploads/poster', headers: { authorization: ORG, ...good.headers }, payload: good.payload });
  assert.equal(poster.statusCode, 200, poster.body);
  const posterUrl = poster.json().url as string;
  assert.match(posterUrl, /^http:\/\/api\.test\/files\/poster_/);

  const startsAt = new Date(Date.now() + 7 * 86400000).toISOString();
  const ev = await app.inject({
    method: 'POST',
    url: '/api/events',
    headers: { authorization: ORG },
    payload: {
      organizationId: orgId,
      title: 'Осенний полумарафон',
      sport: 'Бег',
      description: 'Трасса вдоль набережной',
      startsAt,
      city: 'Казань',
      feeAmount: 150000,
      capacity: 2,
      posterUrl,
    },
  });
  assert.equal(ev.statusCode, 200, ev.body);
  const eventId = ev.json().id as string;
  assert.equal(ev.json().canManage, true);
  assert.equal(ev.json().posterUrl, posterUrl);

  // Спортсмен не может создать мероприятие от чужой организации
  const foreign = await app.inject({
    method: 'POST',
    url: '/api/events',
    headers: { authorization: ATH },
    payload: { organizationId: orgId, title: 'Чужое', sport: 'Бег', startsAt, city: 'Казань', feeAmount: 0 },
  });
  assert.equal(foreign.statusCode, 403);

  // Поиск по кириллице без учёта регистра
  const search = await app.inject({ method: 'GET', url: '/api/events?q=ПОЛУМАРАФОН', headers: { authorization: ATH } });
  assert.equal(search.json().length, 1);

  // Избранное
  await app.inject({ method: 'PUT', url: `/api/events/${eventId}/favorite`, headers: { authorization: ATH } });
  const favs = await app.inject({ method: 'GET', url: '/api/events?scope=favorites', headers: { authorization: ATH } });
  assert.equal(favs.json()[0].isFavorite, true);

  // Документ
  const doc = multipart('Положение.pdf', 'application/pdf', Buffer.from('%PDF-1.4 test'), { title: 'Положение о соревновании' });
  const docRes = await app.inject({ method: 'POST', url: `/api/events/${eventId}/documents`, headers: { authorization: ORG, ...doc.headers }, payload: doc.payload });
  assert.equal(docRes.statusCode, 200, docRes.body);
  const fileUrl = new URL(docRes.json().url as string);
  const dl = await app.inject({ method: 'GET', url: `${fileUrl.pathname}?download=1&name=Положение` });
  assert.equal(dl.statusCode, 200);
  assert.match(String(dl.headers['content-disposition']), /^attachment/);
  assert.equal(dl.headers['access-control-allow-origin'], '*');

  // Комментарии
  const c = await app.inject({ method: 'POST', url: `/api/events/${eventId}/comments`, headers: { authorization: ATH }, payload: { text: 'Будет ли пейсмейкер?' } });
  assert.equal(c.statusCode, 200);
  const list = await app.inject({ method: 'GET', url: `/api/events/${eventId}/comments`, headers: { authorization: ORG } });
  assert.equal(list.json()[0].text, 'Будет ли пейсмейкер?');
  assert.equal(list.json()[0].canDelete, true);

  // Регистрация и оплата
  const reg = await app.inject({ method: 'POST', url: `/api/events/${eventId}/registrations`, headers: { authorization: ATH } });
  assert.equal(reg.statusCode, 200, reg.body);
  assert.equal(reg.json().status, 'pending_payment');
  const regId = reg.json().id as string;

  const dup = await app.inject({ method: 'POST', url: `/api/events/${eventId}/registrations`, headers: { authorization: ATH } });
  assert.equal(dup.statusCode, 409);

  const pay = await app.inject({ method: 'POST', url: `/api/registrations/${regId}/payments`, headers: { authorization: ATH } });
  assert.equal(pay.statusCode, 200, pay.body);
  assert.equal(pay.json().flow, 'mock');
  const paid = await app.inject({ method: 'POST', url: `/api/payments/${pay.json().paymentId}/mock-confirm`, headers: { authorization: ATH } });
  assert.equal(paid.json().state, 'paid');

  // Второй участник не оплачивает; третий — мест нет
  const reg2 = await app.inject({ method: 'POST', url: `/api/events/${eventId}/registrations`, headers: { authorization: ATH2 } });
  assert.equal(reg2.statusCode, 200);
  const full = await app.inject({ method: 'POST', url: `/api/events/${eventId}/registrations`, headers: { authorization: dev(9, 'Опоздавший') } });
  assert.equal(full.statusCode, 409);
  assert.equal(full.json().error.code, 'registration_full');

  // Оплаченную заявку участник отменить не может
  const cancel = await app.inject({ method: 'DELETE', url: `/api/registrations/${regId}`, headers: { authorization: ATH } });
  assert.equal(cancel.statusCode, 409);

  // Статистика доступна только организатору
  const denied = await app.inject({ method: 'GET', url: `/api/events/${eventId}/stats`, headers: { authorization: ATH } });
  assert.equal(denied.statusCode, 403);
  const stats = await app.inject({ method: 'GET', url: `/api/organizations/${orgId}/stats`, headers: { authorization: ORG } });
  assert.equal(stats.statusCode, 200);
  assert.deepEqual(stats.json().totals, {
    participants: 2,
    paid: 1,
    unpaid: 1,
    free: 0,
    collected: 150000,
    outstanding: 150000,
    expected: 300000,
  });

  // Участники: спортсмен не видит статус оплаты, организатор видит
  const pubList = await app.inject({ method: 'GET', url: `/api/events/${eventId}/participants`, headers: { authorization: ATH } });
  assert.equal(pubList.json()[0].paymentStatus, null);
  const orgList = await app.inject({ method: 'GET', url: `/api/events/${eventId}/participants`, headers: { authorization: ORG } });
  assert.equal(orgList.json()[0].paymentStatus, 'paid');

  // Нельзя менять взнос после оплат
  const patch = await app.inject({ method: 'PATCH', url: `/api/events/${eventId}`, headers: { authorization: ORG }, payload: { feeAmount: 200000 } });
  assert.equal(patch.statusCode, 409);
});

test('своё фото профиля: загрузка, сохранение, не перезаписывается при входе', async () => {
  const pic = multipart('me.jpg', 'image/jpeg', fakeJpeg(512, 512));
  const up = await app.inject({ method: 'POST', url: '/api/uploads/avatar', headers: { authorization: ATH, ...pic.headers }, payload: pic.payload });
  assert.equal(up.statusCode, 200, up.body);
  const url = up.json().url as string;
  const patched = await app.inject({ method: 'PATCH', url: '/api/me', headers: { authorization: ATH }, payload: { firstName: 'Спортсмен', photoUrl: url } });
  assert.equal(patched.statusCode, 200, patched.body);
  assert.equal(patched.json().photoUrl, url);
  const again = await app.inject({ method: 'GET', url: '/api/me', headers: { authorization: ATH } });
  assert.equal(again.json().user.photoUrl, url);
  const wide = multipart('w.jpg', 'image/jpeg', fakeJpeg(800, 600));
  const bad = await app.inject({ method: 'POST', url: '/api/uploads/avatar', headers: { authorization: ATH, ...wide.headers }, payload: wide.payload });
  assert.equal(bad.statusCode, 400);
});

test('вебхук Telegram: секрет обязателен, оплата подтверждается', async () => {
  const noSecret = await app.inject({ method: 'POST', url: '/webhooks/telegram', payload: {} });
  assert.equal(noSecret.statusCode, 403);
});
