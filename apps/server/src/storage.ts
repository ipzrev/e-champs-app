import { mkdirSync, createReadStream, statSync } from 'node:fs';
import { writeFile, unlink } from 'node:fs/promises';
import { join, extname, basename } from 'node:path';
import { newId } from './util/ids';

/**
 * Хранилище файлов на диске. Интерфейс позволяет заменить реализацию
 * на S3-совместимое хранилище без изменения остального кода.
 */
export interface FileStorage {
  save(data: Buffer, ext: string, kind: 'poster' | 'logo' | 'avatar' | 'doc'): Promise<string>;
  remove(fileName: string): Promise<void>;
  open(fileName: string): { stream: NodeJS.ReadableStream; size: number } | null;
  publicUrl(fileName: string): string;
}

const SAFE_NAME = /^[a-z]+_[0-9a-z]+\.[a-z0-9]{2,5}$/;

export function createDiskStorage(dir: string, publicBaseUrl: string): FileStorage {
  mkdirSync(dir, { recursive: true });
  const base = publicBaseUrl.replace(/\/$/, '');
  return {
    async save(data, ext, kind) {
      const clean = ext.replace(/^\./, '').toLowerCase();
      const name = `${newId(kind)}.${clean}`;
      await writeFile(join(dir, name), data);
      return name;
    },
    async remove(fileName) {
      if (!SAFE_NAME.test(fileName)) return;
      await unlink(join(dir, fileName)).catch(() => undefined);
    },
    open(fileName) {
      if (!SAFE_NAME.test(fileName)) return null;
      const path = join(dir, fileName);
      try {
        const st = statSync(path);
        if (!st.isFile()) return null;
        return { stream: createReadStream(path), size: st.size };
      } catch {
        return null;
      }
    },
    publicUrl(fileName) {
      return `${base}/files/${fileName}`;
    },
  };
}

/** Имя файла из публичного URL этого сервера, если он на нём хранится. */
export function fileNameFromUrl(url: string | null, publicBaseUrl: string): string | null {
  if (!url) return null;
  const prefix = `${publicBaseUrl.replace(/\/$/, '')}/files/`;
  if (!url.startsWith(prefix)) return null;
  const name = basename(url.slice(prefix.length));
  return SAFE_NAME.test(name) ? name : null;
}

export const MIME_BY_EXT: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.pdf': 'application/pdf',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xls': 'application/vnd.ms-excel',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};

export const EXT_BY_MIME: Record<string, string> = Object.fromEntries(
  Object.entries(MIME_BY_EXT).map(([ext, mime]) => [mime, ext]),
);

export function mimeForFile(fileName: string): string {
  return MIME_BY_EXT[extname(fileName).toLowerCase()] ?? 'application/octet-stream';
}
