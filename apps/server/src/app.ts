import Fastify, { type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import multipart from '@fastify/multipart';
import type { Config } from './config';
import { openDatabase, type Db } from './db/database';
import { Repository } from './repo/repository';
import { createDiskStorage, type FileStorage } from './storage';
import { createPaymentProviders, type PaymentProviders } from './payments/providers';
import { TelegramApi, type FetchLike } from './bots/telegramApi';
import { MaxApi } from './bots/maxApi';
import { HttpError } from './util/errors';
import { apiRoutes } from './routes/api';
import { webhookRoutes } from './routes/webhooks';
import { fileRoutes } from './routes/files';

export interface AppDeps {
  config: Config;
  db: Db;
  repo: Repository;
  storage: FileStorage;
  payments: PaymentProviders;
  telegram: TelegramApi | null;
  max: MaxApi | null;
}

export interface BuildOptions {
  config: Config;
  db?: Db;
  fetchImpl?: FetchLike;
  logger?: boolean;
}

export async function buildApp(opts: BuildOptions): Promise<{ app: FastifyInstance; deps: AppDeps }> {
  const { config } = opts;
  const fetchImpl = opts.fetchImpl ?? fetch;
  const db = opts.db ?? openDatabase(config.DATABASE_PATH);
  const storage = createDiskStorage(config.UPLOAD_DIR, config.PUBLIC_URL);
  const deps: AppDeps = {
    config,
    db,
    storage,
    repo: new Repository(db, storage),
    payments: createPaymentProviders(config, fetchImpl),
    telegram: config.TELEGRAM_BOT_TOKEN ? new TelegramApi(config.TELEGRAM_BOT_TOKEN, fetchImpl) : null,
    max: config.MAX_BOT_TOKEN ? new MaxApi(config.MAX_BOT_TOKEN, fetchImpl) : null,
  };

  const app = Fastify({
    logger: opts.logger === false ? false : { level: config.NODE_ENV === 'production' ? 'info' : 'debug' },
    trustProxy: true,
    bodyLimit: 1024 * 1024,
  });

  await app.register(cors, {
    origin: (origin, cb) => {
      if (!origin || config.corsOrigins.includes(origin) || config.corsOrigins.includes('*')) cb(null, true);
      else cb(null, false);
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    allowedHeaders: ['authorization', 'content-type'],
    maxAge: 86400,
  });
  await app.register(multipart, { limits: { fileSize: 20 * 1024 * 1024, files: 1, fields: 5 } });

  app.setErrorHandler((error, req, reply) => {
    const err = error as Error & { statusCode?: number };
    if (err instanceof HttpError) {
      return reply.code(err.statusCode).send({ error: { code: err.code, message: err.message } });
    }
    const status = err.statusCode;
    if (status && status >= 400 && status < 500) {
      return reply.code(status).send({ error: { code: 'bad_request', message: err.message } });
    }
    req.log.error({ err }, 'Необработанная ошибка');
    return reply.code(500).send({ error: { code: 'internal', message: 'Что-то пошло не так. Попробуйте ещё раз' } });
  });

  await app.register(async (scope) => apiRoutes(scope, deps));
  await app.register(async (scope) => webhookRoutes(scope, deps));
  await app.register(async (scope) => fileRoutes(scope, deps));

  app.addHook('onClose', async () => db.close());
  return { app, deps };
}
