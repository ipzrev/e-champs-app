/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Адрес сервера API. Не задан — демо-режим с данными на устройстве. */
  readonly VITE_API_URL?: string;
  /** Ссылка на мини-приложение в Telegram: https://t.me/<бот>/<короткое_имя> */
  readonly VITE_TG_APP_LINK?: string;
  /** Ссылка на бота с мини-приложением в MAX */
  readonly VITE_MAX_APP_LINK?: string;
  /** Только для локальной разработки с сервером (DEV_AUTH=true): JSON пользователя */
  readonly VITE_DEV_USER?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
