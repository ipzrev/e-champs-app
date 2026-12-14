import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { z } from 'zod';
import {
  commentCreateSchema,
  documentMetaSchema,
  DOCUMENT_LIMITS,
  eventCreateSchema,
  eventListQuerySchema,
  eventUpdateSchema,
  firstIssue,
  LOGO_LIMITS,
  organizationCreateSchema,
  POSTER,
  profileUpdateSchema,
  type PaymentInit,
} from '@echamps/shared';
import type { AppDeps } from '../app';
import { authenticate, type AuthContext } from '../auth/authenticate';
import { badRequest, conflict, forbidden, notFound } from '../util/errors';
import { readImageInfo } from '../util/images';
import { EXT_BY_MIME, fileNameFromUrl } from '../storage';

function parse<S extends z.ZodTypeAny>(schema: S, data: unknown): z.output<S> {
  const r = schema.safeParse(data);
  if (!r.success) throw badRequest(firstIssue(r.error), 'validation');
  return r.data;
}

declare module 'fastify' {
  interface FastifyRequest {
    auth: AuthContext;
  }
}

type IdParams = { Params: { id: string } };

export async function apiRoutes(app: FastifyInstance, deps: AppDeps) {
  const { repo, config, storage, payments } = deps;

  app.decorateRequest('auth', null as unknown as AuthContext);
  app.addHook('preHandler', async (req) => {
    if (req.routeOptions.url === '/api/health') return;
    req.auth = authenticate(req, config, repo);
  });

  /** Принять ссылку на загруженный ранее файл; чужие адреса не принимаются. */
  const ownFile = (url: string | null | undefined): string | null | undefined => {
    if (url === undefined) return undefined;
    if (url === null) return null;
    const name = fileNameFromUrl(url, config.PUBLIC_URL);
    if (!name) throw badRequest('Изображение нужно загрузить через приложение');
    return name;
  };

  async function readUpload(req: FastifyRequest, maxBytes: number) {
    const file = await req.file({ limits: { fileSize: maxBytes, files: 1 } });
    if (!file) throw badRequest('Файл не передан');
    const buffer = await file.toBuffer();
    if (file.file.truncated) throw badRequest('Файл слишком большой');
    const fields: Record<string, string> = {};
    for (const [k, v] of Object.entries(file.fields)) {
      const f = v as { type?: string; value?: unknown };
      if (f && f.type === 'field' && typeof f.value === 'string') fields[k] = f.value;
    }
    return { buffer, mime: file.mimetype, fileName: file.filename, fields };
  }

  app.get('/api/health', async () => ({ ok: true }));

  // ---------- Профиль ----------

  app.get('/api/me', async (req) => ({
    ...repo.me(req.auth.user.id),
    platform: req.auth.platform,
    startParam: req.auth.startParam,
  }));

  app.patch('/api/me', async (req) => {
    const { photoUrl, ...data } = parse(profileUpdateSchema, req.body);
    const previous = repo.userRow(req.auth.user.id);
    const photo = photoUrl === undefined ? undefined : ownFile(photoUrl);
    const result = repo.updateProfile(req.auth.user.id, data, photo);
    if (photo !== undefined && previous.photo_custom && previous.photo_url && previous.photo_url !== photo) {
      await storage.remove(previous.photo_url);
    }
    return result;
  });

  app.get<IdParams>('/api/users/:id', async (req) => repo.publicProfile(req.params.id));

  // ---------- Организации ----------

  app.post('/api/organizations', async (req) => {
    const data = parse(organizationCreateSchema, req.body);
    return repo.createOrganization(req.auth.user.id, { ...data, logoUrl: ownFile(data.logoUrl) ?? null });
  });

  app.get<IdParams>('/api/organizations/:id', async (req) => repo.getOrganization(req.params.id, req.auth.user.id));

  app.patch<IdParams>('/api/organizations/:id', async (req) => {
    const data = parse(organizationCreateSchema, req.body);
    return repo.updateOrganization(req.params.id, req.auth.user.id, {
      ...data,
      logoUrl: ownFile(data.logoUrl) ?? null,
    });
  });

  app.get<IdParams>('/api/organizations/:id/stats', async (req) =>
    repo.organizationStats(req.params.id, req.auth.user.id),
  );

  // ---------- Загрузка изображений ----------

  app.post('/api/uploads/poster', async (req) => {
    const up = await readUpload(req, POSTER.maxBytes);
    const info = readImageInfo(up.buffer);
    if (!info || info.type !== 'jpeg') throw badRequest('Афиша должна быть в формате JPEG');
    if (info.width !== POSTER.width || info.height !== POSTER.height) {
      throw badRequest(`Афиша должна быть ${POSTER.width}×${POSTER.height} px`, 'poster_format');
    }
    const name = await storage.save(up.buffer, 'jpg', 'poster');
    return { url: storage.publicUrl(name) };
  });

  app.post('/api/uploads/logo', async (req) => {
    const up = await readUpload(req, LOGO_LIMITS.maxBytes);
    const info = readImageInfo(up.buffer);
    if (!info || info.width !== info.height || info.width > LOGO_LIMITS.size) {
      throw badRequest(`Логотип — квадрат до ${LOGO_LIMITS.size}×${LOGO_LIMITS.size} px`);
    }
    const name = await storage.save(up.buffer, info.type === 'png' ? 'png' : 'jpg', 'logo');
    return { url: storage.publicUrl(name) };
  });

  app.post('/api/uploads/avatar', async (req) => {
    const up = await readUpload(req, LOGO_LIMITS.maxBytes);
    const info = readImageInfo(up.buffer);
    if (!info || info.width !== info.height || info.width > LOGO_LIMITS.size) {
      throw badRequest(`Фото профиля — квадрат до ${LOGO_LIMITS.size}×${LOGO_LIMITS.size} px`);
    }
    const name = await storage.save(up.buffer, info.type === 'png' ? 'png' : 'jpg', 'avatar');
    return { url: storage.publicUrl(name) };
  });

  // ---------- Мероприятия ----------

  app.get('/api/events', async (req) => repo.listEvents(req.auth.user.id, parse(eventListQuerySchema, req.query)));

  app.post('/api/events', async (req) => {
    const data = parse(eventCreateSchema, req.body);
    return repo.createEvent(req.auth.user.id, data, ownFile(data.posterUrl) ?? null);
  });

  app.get<IdParams>('/api/events/:id', async (req) => repo.getEventDetails(req.params.id, req.auth.user.id));

  app.patch<IdParams>('/api/events/:id', async (req) => {
    const patch = parse(eventUpdateSchema, req.body);
    const previousPoster = repo.eventPosterFile(req.params.id);
    const poster = ownFile(patch.posterUrl);
    const result = repo.updateEvent(req.params.id, req.auth.user.id, patch, poster);
    if (poster !== undefined && previousPoster && previousPoster !== poster) await storage.remove(previousPoster);
    return result;
  });

  app.put<IdParams>('/api/events/:id/favorite', async (req) => {
    repo.setFavorite(req.auth.user.id, req.params.id, true);
    return { isFavorite: true };
  });

  app.delete<IdParams>('/api/events/:id/favorite', async (req) => {
    repo.setFavorite(req.auth.user.id, req.params.id, false);
    return { isFavorite: false };
  });

  app.get<IdParams>('/api/events/:id/participants', async (req) =>
    repo.listParticipants(req.params.id, req.auth.user.id),
  );

  app.get<IdParams>('/api/events/:id/stats', async (req) => repo.eventStats(req.params.id, req.auth.user.id));

  // ---------- Документы ----------

  app.post<IdParams>('/api/events/:id/documents', async (req) => {
    repo.requireEventManager(req.params.id, req.auth.user.id);
    const up = await readUpload(req, DOCUMENT_LIMITS.maxBytes);
    if (!(DOCUMENT_LIMITS.mimes as readonly string[]).includes(up.mime)) {
      throw badRequest('Поддерживаются PDF, Word, Excel, JPEG и PNG');
    }
    const meta = parse(documentMetaSchema, { title: up.fields.title || up.fileName.replace(/\.[^.]+$/, '') });
    const ext = EXT_BY_MIME[up.mime]!.slice(1);
    const name = await storage.save(up.buffer, ext, 'doc');
    return repo.addDocument(req.params.id, req.auth.user.id, {
      title: meta.title,
      fileName: name,
      mime: up.mime,
      size: up.buffer.length,
    });
  });

  app.delete<IdParams>('/api/documents/:id', async (req) => {
    const file = repo.deleteDocument(req.params.id, req.auth.user.id);
    await storage.remove(file);
    return { ok: true };
  });

  // ---------- Комментарии ----------

  app.get<IdParams>('/api/events/:id/comments', async (req) => repo.listComments(req.params.id, req.auth.user.id));

  app.post<IdParams>('/api/events/:id/comments', async (req) => {
    const { text } = parse(commentCreateSchema, req.body);
    return repo.addComment(req.params.id, req.auth.user.id, text);
  });

  app.delete<IdParams>('/api/comments/:id', async (req) => {
    repo.deleteComment(req.params.id, req.auth.user.id);
    return { ok: true };
  });

  // ---------- Заявки ----------

  app.post<IdParams>('/api/events/:id/registrations', async (req) => repo.register(req.params.id, req.auth.user.id));

  app.get('/api/registrations', async (req) => repo.myRegistrations(req.auth.user.id));

  app.get<IdParams>('/api/registrations/:id', async (req) => repo.getRegistration(req.params.id, req.auth.user.id));

  app.delete<IdParams>('/api/registrations/:id', async (req) =>
    repo.cancelRegistration(req.params.id, req.auth.user.id),
  );

  // ---------- Оплата взносов ----------

  app.post<IdParams>('/api/registrations/:id/payments', async (req): Promise<PaymentInit> => {
    const provider = payments.forPlatform(req.auth.platform);
    const payment = repo.createPayment(req.params.id, req.auth.user.id, provider.name);
    const { event } = repo.paymentContext(payment);
    try {
      const checkout = await provider.createCheckout({
        paymentId: payment.id,
        amount: payment.amount,
        currency: payment.currency,
        eventTitle: event.title,
        returnUrl: config.WEB_APP_URL,
      });
      if (checkout.providerPaymentId) repo.setProviderPaymentId(payment.id, checkout.providerPaymentId);
      return {
        paymentId: payment.id,
        flow: checkout.flow,
        url: checkout.url,
        amount: payment.amount,
        currency: payment.currency,
      };
    } catch (err) {
      repo.markPaymentState(payment.id, 'failed');
      throw err;
    }
  });

  app.get<IdParams>('/api/payments/:id', async (req) => {
    let p = repo.paymentRow(req.params.id);
    if (p.user_id !== req.auth.user.id) throw notFound('Платёж не найден');
    const provider = payments.byName(p.provider);
    if (p.state === 'pending' && p.provider_payment_id && provider?.fetchState) {
      const remote = await provider.fetchState(p.provider_payment_id);
      if (remote.state === 'paid') p = repo.markPaymentPaid(p.id, remote.amount);
      else if (remote.state === 'cancelled') {
        repo.markPaymentState(p.id, 'cancelled');
        p = repo.paymentRow(p.id);
      }
    }
    return repo.toPaymentInfo(p);
  });

  app.post<IdParams>('/api/payments/:id/mock-confirm', async (req) => {
    if (!payments.mock) throw forbidden('Тестовые платежи выключены');
    const p = repo.paymentRow(req.params.id);
    if (p.user_id !== req.auth.user.id) throw notFound('Платёж не найден');
    if (p.provider !== 'mock') throw conflict('Это не тестовый платёж');
    return repo.toPaymentInfo(repo.markPaymentPaid(p.id, p.amount));
  });
}
