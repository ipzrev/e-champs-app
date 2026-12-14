import { createReadStream, existsSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';
import type { FastifyInstance } from 'fastify';
import type { AppDeps } from '../app';
import { mimeForFile } from '../storage';

const STATIC_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.json': 'application/json',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.webmanifest': 'application/manifest+json',
};

export async function fileRoutes(app: FastifyInstance, deps: AppDeps) {
  const { storage, config } = deps;

  /**
   * Загруженные файлы. ?download=1 — скачать с именем ?name=…
   * CORS и Content-Disposition нужны для WebApp.downloadFile в Telegram и MAX.
   */
  app.get<{ Params: { name: string }; Querystring: { download?: string; name?: string } }>(
    '/files/:name',
    async (req, reply) => {
      const file = storage.open(req.params.name);
      if (!file) return reply.code(404).send({ error: { code: 'not_found', message: 'Файл не найден' } });
      const type = mimeForFile(req.params.name);
      const download = req.query.download === '1';
      const ext = extname(req.params.name);
      const base = (req.query.name ?? 'document').replace(/[\r\n"\\/]/g, ' ').slice(0, 120) || 'document';
      const fileName = base.toLowerCase().endsWith(ext) ? base : `${base}${ext}`;
      reply
        .header('content-type', type)
        .header('content-length', file.size)
        .header('access-control-allow-origin', '*')
        .header('cache-control', 'public, max-age=31536000, immutable')
        .header('x-content-type-options', 'nosniff')
        .header(
          'content-disposition',
          `${download ? 'attachment' : 'inline'}; filename="file${ext}"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
        );
      return reply.send(file.stream);
    },
  );

  // Необязательно: сервер может сам отдавать собранный фронтенд (один домен для API и приложения).
  if (config.WEB_DIST && existsSync(config.WEB_DIST)) {
    const root = resolve(config.WEB_DIST);
    app.get('/*', async (req, reply) => {
      const urlPath = decodeURIComponent((req.params as { '*': string })['*'] ?? '');
      let path = normalize(join(root, urlPath));
      if (!path.startsWith(root)) return reply.code(404).send();
      if (!existsSync(path) || statSync(path).isDirectory()) path = join(root, 'index.html');
      const ext = extname(path);
      reply.header('content-type', STATIC_TYPES[ext] ?? 'application/octet-stream');
      reply.header(
        'cache-control',
        path.includes(`${root}/assets/`) ? 'public, max-age=31536000, immutable' : 'no-cache',
      );
      return reply.send(createReadStream(path));
    });
  }
}
