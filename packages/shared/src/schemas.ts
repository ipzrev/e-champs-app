import { z } from 'zod';
import { COMMENT_MAX_LENGTH, SPORTS } from './constants';

const trimmed = (max: number) => z.string().trim().max(max);
const optionalText = (max: number) =>
  z
    .union([trimmed(max), z.null()])
    .optional()
    .transform((v) => (v === undefined || v === null || v === '' ? null : v));

const isoDate = z
  .string()
  .refine((v) => !Number.isNaN(Date.parse(v)), { message: 'Некорректная дата' });

export const profileUpdateSchema = z.object({
  firstName: trimmed(64).min(1, 'Укажите имя'),
  lastName: optionalText(64),
  city: optionalText(80),
  sport: optionalText(40),
  club: optionalText(120),
  bio: optionalText(500),
  /** Своё фото профиля: URL загруженного файла; null — вернуть фото из мессенджера; не передано — не менять. */
  photoUrl: z.string().max(500).nullable().optional(),
});
export type ProfileUpdateInput = z.input<typeof profileUpdateSchema>;

export const organizationCreateSchema = z.object({
  name: trimmed(120).min(2, 'Название слишком короткое'),
  description: optionalText(2000),
  city: optionalText(80),
  contact: optionalText(200),
  inn: z
    .union([z.string().trim().regex(/^(\d{10}|\d{12})$/, 'ИНН — 10 или 12 цифр'), z.literal(''), z.null()])
    .optional()
    .transform((v) => (v ? v : null)),
  logoUrl: optionalText(500),
});
export type OrganizationCreateInput = z.input<typeof organizationCreateSchema>;

const eventBaseSchema = z.object({
  organizationId: z.string().min(1, 'Выберите организацию'),
  title: trimmed(140).min(3, 'Название слишком короткое'),
  sport: z.enum(SPORTS),
  description: trimmed(5000).default(''),
  startsAt: isoDate,
  endsAt: z.union([isoDate, z.null()]).optional().transform((v) => v ?? null),
  city: trimmed(80).min(2, 'Укажите город'),
  venue: optionalText(200),
  /** Взнос в копейках; 0 — бесплатное участие. */
  feeAmount: z.number().int().min(0).max(100_000_000),
  capacity: z.union([z.number().int().min(1).max(100_000), z.null()]).optional().transform((v) => v ?? null),
  registrationDeadline: z.union([isoDate, z.null()]).optional().transform((v) => v ?? null),
  posterUrl: optionalText(500),
});

export const eventCreateSchema = eventBaseSchema.superRefine((v, ctx) => {
  if (v.endsAt && Date.parse(v.endsAt) < Date.parse(v.startsAt)) {
    ctx.addIssue({ code: 'custom', path: ['endsAt'], message: 'Окончание раньше начала' });
  }
  if (v.registrationDeadline && Date.parse(v.registrationDeadline) > Date.parse(v.startsAt)) {
    ctx.addIssue({ code: 'custom', path: ['registrationDeadline'], message: 'Приём заявок должен закончиться до старта' });
  }
});
export type EventCreateInput = z.input<typeof eventCreateSchema>;
export type EventCreateData = z.output<typeof eventCreateSchema>;

export const eventUpdateSchema = eventBaseSchema.omit({ organizationId: true }).partial().extend({
  status: z.enum(['published', 'cancelled']).optional(),
});
export type EventUpdateInput = z.input<typeof eventUpdateSchema>;

export const commentCreateSchema = z.object({
  text: trimmed(COMMENT_MAX_LENGTH).min(1, 'Пустой комментарий'),
});

export const documentMetaSchema = z.object({
  title: trimmed(160).min(1, 'Укажите название документа'),
});

export const eventListQuerySchema = z.object({
  scope: z.enum(['all', 'favorites', 'registered', 'organization']).optional(),
  q: z.string().trim().max(100).optional(),
  sport: z.string().trim().max(40).optional(),
  orgId: z.string().optional(),
  includePast: z
    .union([z.boolean(), z.enum(['true', 'false', '1', '0'])])
    .optional()
    .transform((v) => v === true || v === 'true' || v === '1'),
});

/** Первое сообщение ошибки zod в человекочитаемом виде. */
export function firstIssue(error: z.ZodError): string {
  const issue = error.issues[0];
  return issue?.message ?? 'Некорректные данные';
}
