import { initialRegistrationState } from '@echamps/shared';
import { formatEventDate, formatFee } from '@/lib/format';
import type { PlatformUser } from '@/platform';
import { generateDocumentPdf, generatePoster, type PosterSpec } from './assets';
import { DEMO_STATE_VERSION, type DemoState, type DEvent, type DUser } from './state';

export type SaveFile = (blob: Blob) => Promise<string>;

const day = 86400000;

function at(daysFromNow: number, hour: number, minute = 0): string {
  const d = new Date(Date.now() + daysFromNow * day);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

const PEOPLE: [string, string, string, string][] = [
  ['Анна', 'Смирнова', 'Казань', 'Бег'],
  ['Илья', 'Петров', 'Москва', 'Триатлон'],
  ['Мария', 'Козлова', 'Санкт-Петербург', 'Плавание'],
  ['Дмитрий', 'Орлов', 'Екатеринбург', 'Велоспорт'],
  ['Екатерина', 'Волкова', 'Сочи', 'Трейл'],
  ['Артём', 'Соколов', 'Казань', 'Бег'],
  ['Ольга', 'Новикова', 'Новосибирск', 'Баскетбол'],
  ['Никита', 'Морозов', 'Москва', 'Бег'],
  ['Софья', 'Лебедева', 'Казань', 'Бег'],
  ['Максим', 'Егоров', 'Москва', 'Триатлон'],
];

/** Первичное наполнение демо-режима. Данные выдуманные и хранятся только на этом устройстве. */
export async function seedDemo(platformUser: PlatformUser | null, save: SaveFile): Promise<DemoState> {
  const now = new Date().toISOString();
  const me: DUser = {
    id: 'usr_me',
    platform: 'web',
    firstName: platformUser?.first_name || 'Гость',
    lastName: platformUser?.last_name || null,
    username: platformUser?.username || null,
    photoUrl: platformUser?.photo_url || null,
    city: 'Казань',
    sport: 'Бег',
    club: null,
    bio: null,
    createdAt: now,
  };
  const people: DUser[] = PEOPLE.map(([firstName, lastName, city, sport], i) => ({
    id: `usr_demo${i}`,
    platform: 'web',
    firstName,
    lastName,
    username: null,
    photoUrl: null,
    city,
    sport,
    club: null,
    bio: null,
    createdAt: now,
  }));

  const orgs = [
    {
      id: 'org_start',
      name: 'Беговой клуб «Старт»',
      description: 'Проводим городские забеги и полумарафоны, тренируем любителей с нуля до марафона.',
      city: 'Казань',
      contact: 'start@example.com',
      inn: null,
      logoUrl: null,
      ownerId: me.id,
      createdAt: now,
    },
    {
      id: 'org_endurance',
      name: 'Лига выносливости',
      description: 'Триатлон, открытая вода и трейлы по всей стране.',
      city: 'Москва',
      contact: null,
      inn: null,
      logoUrl: null,
      ownerId: people[1]!.id,
      createdAt: now,
    },
    {
      id: 'org_city',
      name: 'Городская спортивная лига',
      description: 'Командные турниры и велогонки для всех уровней подготовки.',
      city: 'Екатеринбург',
      contact: null,
      inn: null,
      logoUrl: null,
      ownerId: people[3]!.id,
      createdAt: now,
    },
  ];

  type Plan = Omit<DEvent, 'posterUrl' | 'currency' | 'status' | 'createdAt' | 'createdBy'> & {
    palette: PosterSpec['palette'];
    pattern: PosterSpec['pattern'];
    registered: number[];
    paid: number[];
  };

  const plans: Plan[] = [
    {
      id: 'evt_halfmarathon',
      orgId: 'org_start',
      title: 'Осенний полумарафон',
      sport: 'Бег',
      description:
        'Классическая дистанция 21,1 км по набережной Казанки. Ровная трасса, пункты питания каждые 5 км, электронный хронометраж и медаль финишёра.\n\nДля новичков — забег на 10 км в том же старте.',
      startsAt: at(9, 8),
      endsAt: at(9, 13),
      city: 'Казань',
      venue: 'Кремлёвская набережная',
      feeAmount: 150000,
      capacity: 300,
      registrationDeadline: at(7, 23, 59),
      palette: { bg: '#0E3B40', shape: '#145259', accent: '#3FC1C9', text: '#FFFFFF' },
      pattern: 'track',
      registered: [0, 1, 2, 5, 7, 8, 9],
      paid: [0, 1, 5, 8],
    },
    {
      id: 'evt_trail',
      orgId: 'org_endurance',
      title: 'Ночной трейл 15 км',
      sport: 'Трейл',
      description: 'Горная трасса с набором 650 м. Обязательное снаряжение: налобный фонарь, куртка, 500 мл воды.',
      startsAt: at(16, 21),
      endsAt: null,
      city: 'Сочи',
      venue: 'Красная Поляна, старт у канатной дороги',
      feeAmount: 220000,
      capacity: 120,
      registrationDeadline: null,
      palette: { bg: '#111111', shape: '#1F2A2B', accent: '#3FC1C9', text: '#FFFFFF' },
      pattern: 'peaks',
      registered: [4, 2],
      paid: [4],
    },
    {
      id: 'evt_triathlon',
      orgId: 'org_endurance',
      title: 'Кубок города по триатлону',
      sport: 'Триатлон',
      description: 'Олимпийская дистанция: 1,5 км плавание, 40 км велосипед, 10 км бег. Транзитная зона открывается в 6:00.',
      startsAt: at(24, 7, 30),
      endsAt: at(24, 14),
      city: 'Москва',
      venue: 'Гребной канал «Крылатское»',
      feeAmount: 350000,
      capacity: 150,
      registrationDeadline: at(20, 23, 59),
      palette: { bg: '#3FC1C9', shape: '#5FCDD3', accent: '#0E3B40', text: '#05302F' },
      pattern: 'waves',
      registered: [1, 9],
      paid: [1, 9],
    },
    {
      id: 'evt_openwater',
      orgId: 'org_endurance',
      title: 'Открытая вода 1,5 км',
      sport: 'Плавание',
      description: 'Заплыв в акватории Финского залива. Температура воды ожидается 18–20 °C, гидрокостюм рекомендован.',
      startsAt: at(30, 10),
      endsAt: null,
      city: 'Санкт-Петербург',
      venue: 'Пляж «Ласковый»',
      feeAmount: 120000,
      capacity: 200,
      registrationDeadline: null,
      palette: { bg: '#0B2A4A', shape: '#12395F', accent: '#3FC1C9', text: '#FFFFFF' },
      pattern: 'rings',
      registered: [2],
      paid: [],
    },
    {
      id: 'evt_bike',
      orgId: 'org_city',
      title: 'Велогонка «Кольцо»',
      sport: 'Велоспорт',
      description: 'Любительская групповая гонка по замкнутому кругу 4,2 км. Участие бесплатное, шлем обязателен.',
      startsAt: at(12, 9),
      endsAt: at(12, 12),
      city: 'Екатеринбург',
      venue: 'Площадь 1905 года',
      feeAmount: 0,
      capacity: null,
      registrationDeadline: null,
      palette: { bg: '#F2F2F7', shape: '#DDE9EA', accent: '#3FC1C9', text: '#111111' },
      pattern: 'track',
      registered: [3, 6],
      paid: [],
    },
    {
      id: 'evt_streetball',
      orgId: 'org_city',
      title: 'Турнир по стритболу 3×3',
      sport: 'Баскетбол',
      description: 'Командный турнир, 3 игрока + 1 запасной. Регистрация — капитаном команды.',
      startsAt: at(5, 12),
      endsAt: at(5, 19),
      city: 'Новосибирск',
      venue: 'Площадка у ДС «Север»',
      feeAmount: 50000,
      capacity: 32,
      registrationDeadline: at(4, 20),
      palette: { bg: '#1B1B1F', shape: '#2C2C31', accent: '#3FC1C9', text: '#FFFFFF' },
      pattern: 'court',
      registered: [6, 3, 7],
      paid: [6, 3],
    },
  ];

  const users = [me, ...people];
  const events: DEvent[] = [];
  const registrations: DemoState['registrations'] = [];
  const documents: DemoState['documents'] = [];
  const comments: DemoState['comments'] = [];

  for (const p of plans) {
    const posterUrl = await save(
      await generatePoster({
        title: p.title,
        sport: p.sport,
        city: p.city,
        startsAt: p.startsAt,
        palette: p.palette,
        pattern: p.pattern,
      }),
    );
    const { palette: _palette, pattern: _pattern, registered, paid, ...rest } = p;
    const org = orgs.find((o) => o.id === p.orgId)!;
    events.push({ ...rest, posterUrl, currency: 'RUB', status: 'published', createdBy: org.ownerId, createdAt: now });
    registered.forEach((idx, i) => {
      const user = people[idx]!;
      const state = initialRegistrationState(p.feeAmount);
      const isPaid = paid.includes(idx);
      registrations.push({
        id: `reg_${p.id}_${user.id}`,
        eventId: p.id,
        userId: user.id,
        status: isPaid ? 'confirmed' : state.status,
        paymentStatus: isPaid ? 'paid' : state.paymentStatus,
        amount: p.feeAmount,
        createdAt: new Date(Date.now() - (registered.length - i) * 3 * 3600000).toISOString(),
        paidAt: isPaid ? now : null,
      });
    });
    const pdf = await generateDocumentPdf(`Положение о соревновании «${p.title}»`, [
      '1. Общие положения',
      `Соревнование проводится организацией «${org.name}» в целях популяризации вида спорта «${p.sport}».`,
      '2. Место и время проведения',
      `${p.city}${p.venue ? `, ${p.venue}` : ''}. ${formatEventDate(p.startsAt, p.endsAt)}.`,
      '3. Участники',
      'К участию допускаются участники старше 18 лет при наличии медицинской справки о допуске к соревнованиям.',
      '4. Стартовый взнос',
      p.feeAmount > 0
        ? `Стартовый взнос — ${formatFee(p.feeAmount)}. Оплата подтверждает регистрацию.`
        : 'Участие бесплатное.',
      '5. Награждение',
      'Победители и призёры в абсолютном зачёте награждаются медалями и дипломами.',
    ]);
    documents.push({
      id: `doc_${p.id}`,
      eventId: p.id,
      title: 'Положение о соревновании',
      fileUrl: await save(pdf),
      mime: 'application/pdf',
      size: pdf.size,
      createdAt: now,
    });
  }

  // Мои заявки: ночной трейл (не оплачен) и велогонка (бесплатно)
  registrations.push(
    {
      id: 'reg_me_trail',
      eventId: 'evt_trail',
      userId: me.id,
      status: 'pending_payment',
      paymentStatus: 'unpaid',
      amount: 220000,
      createdAt: now,
      paidAt: null,
    },
    {
      id: 'reg_me_bike',
      eventId: 'evt_bike',
      userId: me.id,
      status: 'confirmed',
      paymentStatus: 'free',
      amount: 0,
      createdAt: now,
      paidAt: null,
    },
  );

  comments.push(
    {
      id: 'cmt_1',
      eventId: 'evt_halfmarathon',
      userId: people[0]!.id,
      text: 'Будут ли пейсмейкеры на 1:45 и 2:00?',
      createdAt: new Date(Date.now() - 5 * 3600000).toISOString(),
    },
    {
      id: 'cmt_2',
      eventId: 'evt_halfmarathon',
      userId: me.id,
      text: 'Да, пейсмейкеры будут на 1:30, 1:45, 2:00 и 2:15.',
      createdAt: new Date(Date.now() - 4 * 3600000).toISOString(),
    },
    {
      id: 'cmt_3',
      eventId: 'evt_trail',
      userId: people[4]!.id,
      text: 'Где можно оставить вещи на время старта?',
      createdAt: new Date(Date.now() - 26 * 3600000).toISOString(),
    },
  );

  return {
    version: DEMO_STATE_VERSION,
    meId: me.id,
    users,
    orgs,
    members: orgs.map((o) => ({ orgId: o.id, userId: o.ownerId, role: 'owner' as const })),
    events,
    documents,
    favorites: [{ userId: me.id, eventId: 'evt_triathlon' }],
    registrations,
    payments: [],
    comments,
  };
}
