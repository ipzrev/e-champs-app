import { useRef, useState } from 'react';
import { POSTER } from '@echamps/shared';
import { api } from '@/api';
import { ImageCropper } from './ImageCropper';
import { Poster } from './EventCard';
import { Button } from './ui';
import { useToast } from './Toast';

/**
 * Выбор афиши: организатор загружает любое изображение, приложение
 * приводит его к единому формату 1080×1350 (4:5) и отправляет на сервер.
 */
export function PosterPicker({ value, onChange, title }: { value: string | null; onChange: (url: string | null) => void; title: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const toast = useToast();

  const upload = async (blob: Blob) => {
    setFile(null);
    setUploading(true);
    try {
      onChange(await api.uploadPoster(blob));
    } catch (err) {
      toast.error(err);
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="card poster-picker">
      <Poster url={value} title={title || 'Новое мероприятие'} />
      <div className="poster-picker__text">
        <b>Афиша</b>
        Единый формат: вертикальная 4:5, {POSTER.width}×{POSTER.height}. Загрузите изображение — кадр подберёте сами.
        <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
          <Button size="sm" variant="tinted" icon="upload" loading={uploading} onClick={() => input.current?.click()}>
            {value ? 'Заменить' : 'Загрузить'}
          </Button>
          {value && (
            <Button size="sm" variant="secondary" onClick={() => onChange(null)}>
              Убрать
            </Button>
          )}
        </div>
      </div>
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) setFile(f);
        }}
      />
      {file && (
        <ImageCropper
          file={file}
          outWidth={POSTER.width}
          outHeight={POSTER.height}
          title="Кадр афиши"
          hint="Перетащите и масштабируйте изображение. Всё, что в рамке, попадёт на афишу"
          onCancel={() => setFile(null)}
          onDone={upload}
        />
      )}
    </div>
  );
}
