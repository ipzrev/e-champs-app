import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { drawCrop, exportCrop, loadImage, type CropState } from '@/lib/image';
import { Button } from './ui';

interface Props {
  file: File;
  outWidth: number;
  outHeight: number;
  title: string;
  hint: string;
  /** Круглая рамка (фото профиля); на выходе всё равно квадрат. */
  round?: boolean;
  onCancel: () => void;
  onDone: (blob: Blob) => void;
}

/**
 * Полноэкранное кадрирование: перетаскивание, масштаб двумя пальцами или ползунком.
 * На выходе — JPEG строго заданного размера (единый формат афиши).
 */
export function ImageCropper({ file, outWidth, outHeight, title, hint, round, onCancel, onDone }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [crop, setCrop] = useState<CropState>({ zoom: 1, offsetX: 0, offsetY: 0 });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ crop: CropState; dist: number; cx: number; cy: number } | null>(null);

  useEffect(() => {
    const url = URL.createObjectURL(file);
    loadImage(url)
      .then(setImg)
      .catch(() => setError('Не удалось открыть изображение'));
    return () => URL.revokeObjectURL(url);
  }, [file]);

  // Перерисовка превью в разрешении экрана
  useEffect(() => {
    const canvas = canvasRef.current;
    const frame = frameRef.current;
    if (!canvas || !frame || !img) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = frame.clientWidth;
    const h = frame.clientHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const applied = drawCrop(ctx, img, canvas.width, canvas.height, crop);
    if (applied.offsetX !== crop.offsetX || applied.offsetY !== crop.offsetY || applied.zoom !== crop.zoom) setCrop(applied);
  }, [img, crop]);

  const centroid = () => {
    const pts = [...pointers.current.values()];
    const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length;
    const cy = pts.reduce((s, p) => s + p.y, 0) / pts.length;
    const dist = pts.length > 1 ? Math.hypot(pts[0]!.x - pts[1]!.x, pts[0]!.y - pts[1]!.y) : 0;
    return { cx, cy, dist };
  };

  const beginGesture = () => {
    const c = centroid();
    gesture.current = { crop, dist: c.dist, cx: c.cx, cy: c.cy };
  };

  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    beginGesture();
  };

  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!pointers.current.has(e.pointerId) || !gesture.current || !frameRef.current) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gesture.current;
    const c = centroid();
    const fw = frameRef.current.clientWidth;
    const fh = frameRef.current.clientHeight;
    const zoom = g.dist && c.dist ? g.crop.zoom * (c.dist / g.dist) : g.crop.zoom;
    setCrop({
      zoom: Math.max(1, Math.min(4, zoom)),
      offsetX: g.crop.offsetX + (c.cx - g.cx) / fw,
      offsetY: g.crop.offsetY + (c.cy - g.cy) / fh,
    });
  };

  const onUp = (e: PointerEvent<HTMLDivElement>) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size) beginGesture();
    else gesture.current = null;
  };

  const done = async () => {
    if (!img) return;
    setBusy(true);
    try {
      onDone(await exportCrop(img, outWidth, outHeight, crop));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка обработки');
      setBusy(false);
    }
  };

  return createPortal(
    <div className="cropper" role="dialog" aria-modal="true" aria-label={title}>
      <div className="cropper__top">
        <Button variant="plain" size="md" onClick={onCancel}>
          Отмена
        </Button>
        <strong style={{ fontFamily: 'var(--font-head)' }}>{title}</strong>
        <Button variant="plain" size="md" className="cropper__done" onClick={done} loading={busy} disabled={!img}>
          Готово
        </Button>
      </div>
      <div className="cropper__stage">
        <div
          ref={frameRef}
          className={`cropper__frame${round ? ' cropper__frame--round' : ''}`}
          style={{ aspectRatio: `${outWidth} / ${outHeight}`, width: `min(100%, calc((100vh - 260px) * ${outWidth / outHeight}))` }}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
          onDoubleClick={() => setCrop({ zoom: 1, offsetX: 0, offsetY: 0 })}
          onWheel={(e) => setCrop((c) => ({ ...c, zoom: Math.max(1, Math.min(4, c.zoom * (e.deltaY < 0 ? 1.06 : 0.94))) }))}
        >
          <canvas ref={canvasRef} />
          <div className="cropper__grid" />
        </div>
      </div>
      <div className="cropper__bottom">
        <label className="visually-hidden" htmlFor="crop-zoom">
          Масштаб
        </label>
        <input
          id="crop-zoom"
          type="range"
          min={1}
          max={4}
          step={0.01}
          value={crop.zoom}
          onChange={(e) => setCrop((c) => ({ ...c, zoom: Number(e.target.value) }))}
        />
        <div className="cropper__hint">{error ?? hint}</div>
      </div>
    </div>,
    document.body,
  );
}
