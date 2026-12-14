import type { EventListQuery } from '@echamps/shared';
import type { Platform } from '@/platform';
import { ApiError, type ApiClient } from './client';

/** Клиент REST API сервера e-Champs. Авторизация — подписанным initData платформы. */
export class HttpApi implements ApiClient {
  readonly mode = 'server' as const;
  private readonly base: string;

  constructor(
    baseUrl: string,
    private readonly platform: Platform,
  ) {
    this.base = baseUrl.replace(/\/$/, '');
  }

  private authHeader(): Record<string, string> {
    const p = this.platform;
    if (p.kind === 'telegram') return { authorization: `tma ${p.initData}` };
    if (p.kind === 'max') return { authorization: `max ${p.initData}` };
    const dev = import.meta.env.VITE_DEV_USER as string | undefined;
    if (dev) return { authorization: `dev ${btoa(unescape(encodeURIComponent(dev))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}` };
    return {};
  }

  private async request<T>(method: string, path: string, body?: unknown): Promise<T> {
    const isForm = body instanceof FormData;
    let res: Response;
    try {
      res = await fetch(`${this.base}${path}`, {
        method,
        headers: {
          ...this.authHeader(),
          ...(body !== undefined && !isForm ? { 'content-type': 'application/json' } : {}),
        },
        body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
      });
    } catch {
      throw new ApiError('Нет соединения с сервером. Проверьте интернет', 0, 'network');
    }
    const text = await res.text();
    const data = text ? (JSON.parse(text) as unknown) : null;
    if (!res.ok) {
      const err = (data as { error?: { message?: string; code?: string } } | null)?.error;
      throw new ApiError(err?.message ?? `Ошибка ${res.status}`, res.status, err?.code ?? 'error');
    }
    return data as T;
  }

  private upload<T>(path: string, file: Blob, fileName: string, fields: Record<string, string> = {}) {
    const form = new FormData();
    for (const [k, v] of Object.entries(fields)) form.append(k, v);
    form.append('file', file, fileName);
    return this.request<T>('POST', path, form);
  }

  me = () => this.request<Awaited<ReturnType<ApiClient['me']>>>('GET', '/api/me');
  updateProfile: ApiClient['updateProfile'] = (input) => this.request('PATCH', '/api/me', input);
  user: ApiClient['user'] = (id) => this.request('GET', `/api/users/${encodeURIComponent(id)}`);

  createOrganization: ApiClient['createOrganization'] = (input) => this.request('POST', '/api/organizations', input);
  updateOrganization: ApiClient['updateOrganization'] = (id, input) =>
    this.request('PATCH', `/api/organizations/${encodeURIComponent(id)}`, input);
  organization: ApiClient['organization'] = (id) => this.request('GET', `/api/organizations/${encodeURIComponent(id)}`);
  organizationStats: ApiClient['organizationStats'] = (id) =>
    this.request('GET', `/api/organizations/${encodeURIComponent(id)}/stats`);

  uploadPoster: ApiClient['uploadPoster'] = async (file) =>
    (await this.upload<{ url: string }>('/api/uploads/poster', file, 'poster.jpg')).url;
  uploadLogo: ApiClient['uploadLogo'] = async (file) =>
    (await this.upload<{ url: string }>('/api/uploads/logo', file, 'logo.jpg')).url;
  uploadAvatar: ApiClient['uploadAvatar'] = async (file) =>
    (await this.upload<{ url: string }>('/api/uploads/avatar', file, 'avatar.jpg')).url;

  events: ApiClient['events'] = (query: EventListQuery) => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(query)) if (v !== undefined && v !== '' && v !== null) params.set(k, String(v));
    const qs = params.toString();
    return this.request('GET', `/api/events${qs ? `?${qs}` : ''}`);
  };
  event: ApiClient['event'] = (id) => this.request('GET', `/api/events/${encodeURIComponent(id)}`);
  createEvent: ApiClient['createEvent'] = (input) => this.request('POST', '/api/events', input);
  updateEvent: ApiClient['updateEvent'] = (id, input) =>
    this.request('PATCH', `/api/events/${encodeURIComponent(id)}`, input);
  setFavorite: ApiClient['setFavorite'] = (id, on) =>
    this.request(on ? 'PUT' : 'DELETE', `/api/events/${encodeURIComponent(id)}/favorite`);
  participants: ApiClient['participants'] = (id) =>
    this.request('GET', `/api/events/${encodeURIComponent(id)}/participants`);
  eventStats: ApiClient['eventStats'] = (id) => this.request('GET', `/api/events/${encodeURIComponent(id)}/stats`);

  uploadDocument: ApiClient['uploadDocument'] = (eventId, file, title) =>
    this.upload(`/api/events/${encodeURIComponent(eventId)}/documents`, file, file.name, { title });
  deleteDocument: ApiClient['deleteDocument'] = async (id) => {
    await this.request('DELETE', `/api/documents/${encodeURIComponent(id)}`);
  };

  comments: ApiClient['comments'] = (id) => this.request('GET', `/api/events/${encodeURIComponent(id)}/comments`);
  addComment: ApiClient['addComment'] = (id, text) =>
    this.request('POST', `/api/events/${encodeURIComponent(id)}/comments`, { text });
  deleteComment: ApiClient['deleteComment'] = async (id) => {
    await this.request('DELETE', `/api/comments/${encodeURIComponent(id)}`);
  };

  register: ApiClient['register'] = (eventId) =>
    this.request('POST', `/api/events/${encodeURIComponent(eventId)}/registrations`);
  registrations: ApiClient['registrations'] = () => this.request('GET', '/api/registrations');
  cancelRegistration: ApiClient['cancelRegistration'] = (id) =>
    this.request('DELETE', `/api/registrations/${encodeURIComponent(id)}`);

  createPayment: ApiClient['createPayment'] = (id) =>
    this.request('POST', `/api/registrations/${encodeURIComponent(id)}/payments`);
  payment: ApiClient['payment'] = (id) => this.request('GET', `/api/payments/${encodeURIComponent(id)}`);
  confirmMockPayment: ApiClient['confirmMockPayment'] = (id) =>
    this.request('POST', `/api/payments/${encodeURIComponent(id)}/mock-confirm`);
}
