import { platform } from '@/platform';
import type { ApiClient } from './client';
import { HttpApi } from './http';
import { DemoApi } from './demo/demoApi';

export { ApiError } from './client';
export type { ApiClient, MeResponse } from './client';

const apiUrl = (import.meta.env.VITE_API_URL as string | undefined)?.trim();

/**
 * VITE_API_URL задан — работаем с сервером.
 * Не задан — демо-режим: всё хранится на устройстве (удобно для GitHub Pages и показа).
 */
export const api: ApiClient = apiUrl ? new HttpApi(apiUrl, platform) : new DemoApi(platform);

export const isDemo = api.mode === 'demo';

/** Нужна ли подписанная сессия платформы, которой нет (сервер + обычный браузер). */
export const needsPlatformSession =
  api.mode === 'server' && platform.kind === 'web' && !import.meta.env.VITE_DEV_USER;
