/** Работа с изображениями в браузере: загрузка, кадрирование, экспорт JPEG. */

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Не удалось открыть изображение'));
    img.src = src;
  });
}

export function canvasToBlob(canvas: HTMLCanvasElement, type = 'image/jpeg', quality = 0.88): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Не удалось сохранить изображение'))), type, quality),
  );
}

export interface CropState {
  /** Масштаб относительно «вписывания с заполнением» (cover). 1 — минимальный. */
  zoom: number;
  /** Смещение центра изображения от центра рамки, в долях размера рамки. */
  offsetX: number;
  offsetY: number;
}

/**
 * Отрисовать кадр: изображение покрывает рамку outW×outH (cover) с учётом zoom и смещения.
 * Возвращает фактические параметры, ограниченные так, чтобы в кадре не было пустот.
 */
export function drawCrop(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  outW: number,
  outH: number,
  state: CropState,
): CropState {
  const base = Math.max(outW / img.naturalWidth, outH / img.naturalHeight);
  const zoom = Math.max(1, Math.min(4, state.zoom));
  const scale = base * zoom;
  const w = img.naturalWidth * scale;
  const h = img.naturalHeight * scale;
  const maxX = Math.max(0, (w - outW) / 2) / outW;
  const maxY = Math.max(0, (h - outH) / 2) / outH;
  const offsetX = Math.max(-maxX, Math.min(maxX, state.offsetX));
  const offsetY = Math.max(-maxY, Math.min(maxY, state.offsetY));
  const x = (outW - w) / 2 + offsetX * outW;
  const y = (outH - h) / 2 + offsetY * outH;
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = '#111111';
  ctx.fillRect(0, 0, outW, outH);
  ctx.drawImage(img, x, y, w, h);
  return { zoom, offsetX, offsetY };
}

export async function exportCrop(
  img: HTMLImageElement,
  outW: number,
  outH: number,
  state: CropState,
  quality = 0.88,
): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas недоступен');
  drawCrop(ctx, img, outW, outH, state);
  return canvasToBlob(canvas, 'image/jpeg', quality);
}
