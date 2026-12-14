import type { PlatformUser } from '@/platform';
import { DEMO_STATE_VERSION, type DemoState, type DUser } from './state';

/**
 * Начальное состояние демо-режима: только текущий пользователь, без организаций и мероприятий.
 * Всё остальное пользователь создаёт сам; данные хранятся только на этом устройстве.
 */
export function seedDemo(platformUser: PlatformUser | null): DemoState {
  const me: DUser = {
    id: 'usr_me',
    platform: 'web',
    firstName: platformUser?.first_name || 'Гость',
    lastName: platformUser?.last_name || null,
    username: platformUser?.username || null,
    photoUrl: platformUser?.photo_url || null,
    city: null,
    sport: null,
    club: null,
    bio: null,
    createdAt: new Date().toISOString(),
  };
  return {
    version: DEMO_STATE_VERSION,
    meId: me.id,
    users: [me],
    orgs: [],
    members: [],
    events: [],
    documents: [],
    favorites: [],
    registrations: [],
    payments: [],
    comments: [],
  };
}
