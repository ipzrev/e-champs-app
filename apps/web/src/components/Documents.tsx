import { useRef, useState } from 'react';
import { DOCUMENT_LIMITS, type EventDocument } from '@echamps/shared';
import { platform, anchorDownload } from '@/platform';
import { formatBytes } from '@/lib/format';
import { useDeleteDocument, useUploadDocument } from '@/hooks/queries';
import { Icon } from './Icon';
import { Sheet } from './Sheet';
import { TextField } from './fields';
import { Button, EmptyState } from './ui';
import { useToast } from './Toast';

const EXT: Record<string, string> = {
  'application/pdf': 'pdf',
  'application/msword': 'doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/vnd.ms-excel': 'xls',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
  'image/jpeg': 'jpg',
  'image/png': 'png',
};

function typeBadge(mime: string): { label: string; cls: string } {
  if (mime === 'application/pdf') return { label: 'PDF', cls: '' };
  if (mime.includes('word')) return { label: 'DOC', cls: ' doc-row__type--word' };
  if (mime.includes('excel') || mime.includes('sheet')) return { label: 'XLS', cls: ' doc-row__type--excel' };
  return { label: 'IMG', cls: ' doc-row__type--image' };
}

function fileName(d: EventDocument) {
  const ext = EXT[d.mime] ?? 'bin';
  const base = d.title.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'document';
  return `${base}.${ext}`;
}

/** Ссылка на скачивание: сервер отдаёт файл с Content-Disposition: attachment. */
function downloadUrl(d: EventDocument) {
  if (!/^https?:\/\//.test(d.url)) return d.url;
  const u = new URL(d.url);
  u.searchParams.set('download', '1');
  u.searchParams.set('name', d.title);
  return u.toString();
}

export function DocumentsSection({ eventId, documents, canManage }: { eventId: string; documents: EventDocument[]; canManage: boolean }) {
  const toast = useToast();
  const [viewing, setViewing] = useState<EventDocument | null>(null);
  const [pending, setPending] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const upload = useUploadDocument(eventId);
  const remove = useDeleteDocument(eventId);

  const view = (d: EventDocument) => {
    platform.haptic.impact('light');
    // Внутри мессенджера HTTPS-файл открываем системным просмотрщиком; иначе — встроенный просмотр
    if (/^https:\/\//.test(d.url) && platform.kind !== 'web') platform.openLink(d.url);
    else setViewing(d);
  };

  const download = (d: EventDocument) => {
    platform.haptic.impact('light');
    const url = downloadUrl(d);
    if (!platform.downloadFile(url, fileName(d))) anchorDownload(url, fileName(d));
  };

  const pick = (file: File) => {
    if (file.size > DOCUMENT_LIMITS.maxBytes) return toast.show('Файл больше 20 МБ', 'error');
    if (file.type && !(DOCUMENT_LIMITS.mimes as readonly string[]).includes(file.type)) {
      return toast.show('Поддерживаются PDF, Word, Excel, JPEG и PNG', 'error');
    }
    setPending(file);
    setTitle(file.name.replace(/\.[^.]+$/, ''));
  };

  const submit = () => {
    if (!pending) return;
    upload.mutate(
      { file: pending, title: title.trim() },
      {
        onSuccess: () => {
          setPending(null);
          toast.show('Документ добавлен', 'success');
        },
        onError: (e) => toast.error(e),
      },
    );
  };

  return (
    <>
      {documents.length === 0 ? (
        <div className="card">
          <EmptyState icon="file" title="Документов нет" text={canManage ? 'Добавьте положение, схему трассы или регламент.' : 'Организатор ещё не опубликовал документы.'} />
        </div>
      ) : (
        <div className="list">
          {documents.map((d) => {
            const badge = typeBadge(d.mime);
            return (
              <div className="row" key={d.id}>
                <span className={`doc-row__type${badge.cls}`}>{badge.label}</span>
                <button type="button" className="row__main" style={{ border: 0, background: 'none', padding: 0, textAlign: 'left' }} onClick={() => view(d)}>
                  <span className="row__title row__title--wrap" style={{ display: 'block' }}>
                    {d.title}
                  </span>
                  <span className="row__sub" style={{ display: 'block' }}>
                    {formatBytes(d.size)}
                  </span>
                </button>
                <span className="doc-row__actions">
                  <button type="button" className="icon-btn" aria-label={`Открыть «${d.title}»`} onClick={() => view(d)}>
                    <Icon name="eye" size={20} />
                  </button>
                  <button type="button" className="icon-btn" aria-label={`Скачать «${d.title}»`} onClick={() => download(d)}>
                    <Icon name="download" size={20} />
                  </button>
                  {canManage && (
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={`Удалить «${d.title}»`}
                      onClick={() => remove.mutate(d.id, { onError: (e) => toast.error(e) })}
                    >
                      <Icon name="trash" size={19} />
                    </button>
                  )}
                </span>
              </div>
            );
          })}
        </div>
      )}
      {canManage && (
        <div style={{ marginTop: 16 }}>
          <Button variant="tinted" size="md" icon="upload" onClick={() => input.current?.click()}>
            Добавить документ
          </Button>
          <input
            ref={input}
            type="file"
            hidden
            accept={DOCUMENT_LIMITS.accept}
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) pick(f);
            }}
          />
        </div>
      )}

      <Sheet open={Boolean(pending)} onClose={() => setPending(null)} title="Новый документ" labelledBy="doc-title">
        <p className="sheet__text">
          {pending?.name} · {pending ? formatBytes(pending.size) : ''}
        </p>
        <div className="list">
          <TextField label="Название для участников" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={160} />
        </div>
        <div className="sheet__actions">
          <Button block loading={upload.isPending} disabled={!title.trim()} onClick={submit}>
            Опубликовать
          </Button>
        </div>
      </Sheet>

      <Sheet open={Boolean(viewing)} onClose={() => setViewing(null)} title={viewing?.title} labelledBy="doc-view" full>
        {viewing && (
          <>
            <div style={{ flex: 1, minHeight: 0, background: 'var(--surface-2)' }}>
              {viewing.mime.startsWith('image/') ? (
                <img src={viewing.url} alt={viewing.title} style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
              ) : viewing.mime === 'application/pdf' ? (
                <iframe title={viewing.title} src={viewing.url} style={{ border: 0, width: '100%', height: '100%' }} />
              ) : (
                <EmptyState icon="file" title="Просмотр недоступен" text="Этот формат можно открыть после скачивания." />
              )}
            </div>
            <div style={{ padding: '16px 24px 0' }}>
              <Button block icon="download" onClick={() => download(viewing)}>
                Скачать
              </Button>
            </div>
          </>
        )}
      </Sheet>
    </>
  );
}
