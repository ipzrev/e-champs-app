/** Виды спорта, доступные при создании мероприятия. */
export const SPORTS = [
  'Бег',
  'Трейл',
  'Велоспорт',
  'Плавание',
  'Триатлон',
  'Лыжные гонки',
  'Футбол',
  'Баскетбол',
  'Волейбол',
  'Единоборства',
  'Киберспорт',
  'Другое',
] as const;

export type Sport = (typeof SPORTS)[number];

/**
 * Единый формат афиши: вертикальный 4:5, 1080×1350 px, JPEG.
 * Клиент кадрирует изображение под этот размер, сервер проверяет размер файла.
 */
export const POSTER = {
  width: 1080,
  height: 1350,
  aspect: 4 / 5,
  mime: 'image/jpeg',
  maxBytes: 3 * 1024 * 1024,
  quality: 0.88,
} as const;

export const DOCUMENT_LIMITS = {
  maxBytes: 20 * 1024 * 1024,
  mimes: [
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'image/jpeg',
    'image/png',
  ],
  accept: '.pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png',
} as const;

/** Логотип организации и фото профиля: квадрат до 512×512. */
export const LOGO_LIMITS = {
  size: 512,
  maxBytes: 1024 * 1024,
} as const;

export const COMMENT_MAX_LENGTH = 1000;

export const CURRENCY = 'RUB' as const;
