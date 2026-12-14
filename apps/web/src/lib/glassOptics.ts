/**
 * Оптика Liquid Glass для веба.
 *
 * Стекло моделируется выпуклой капсулой со скосом по краю: профиль высоты —
 * суперэллипс z(s) = (1 − (1 − s)⁴)^¼, где s — расстояние от края, делённое на ширину скоса.
 * Луч, падающий сверху, преломляется по закону Снеллиуса (n = 1.5), смещение
 * изображения = толщина · tan(θ − θt). В центре стекло плоское — смещения нет.
 *
 * Результат — карта смещений для SVG feDisplacementMap. Разная сила смещения
 * для каналов R, G, B даёт естественную хроматическую аберрацию (дисперсию):
 * она возникает только там, где стекло реально преломляет, то есть у краёв.
 *
 * Работает в браузерах на Chromium (Telegram и MAX на Android, десктоп).
 * В WebKit (iOS) SVG-фильтры в backdrop-filter не поддерживаются — там остаётся размытие.
 */

export interface GlassMap {
  url: string;
  /** Масштаб для feDisplacementMap (px). */
  scale: number;
  width: number;
  height: number;
}

const cache = new Map<string, GlassMap>();

export function glassMap(width: number, height: number, bezel: number, thickness: number, magnify = 0): GlassMap | null {
  const key = `${width}x${height}:${bezel}:${thickness}:${magnify}`;
  const hit = cache.get(key);
  if (hit) return hit;
  if (typeof document === 'undefined') return null;

  const w = Math.round(width);
  const h = Math.round(height);
  const r = Math.min(w, h) / 2;
  const n = 1.5;
  const off = new Float32Array(w * h * 2);
  const z = (s: number) => Math.pow(1 - Math.pow(1 - s, 4), 0.25);
  let maxA = 0.001;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const px = x + 0.5;
      const py = y + 0.5;
      // Ближайшая точка на осевом отрезке капсулы
      const cx = w >= h ? Math.max(r, Math.min(w - r, px)) : w / 2;
      const cy = w >= h ? h / 2 : Math.max(r, Math.min(h - r, py));
      const vx = px - cx;
      const vy = py - cy;
      const len = Math.hypot(vx, vy) || 1;
      const d = r - len;
      let ox = 0;
      let oy = 0;
      if (d > 0) {
        const s = Math.min(d / bezel, 1);
        if (s < 1) {
          const e = 0.001;
          const slope = (z(Math.min(1, s + e)) - z(Math.max(0, s - e))) / (2 * e);
          const th = Math.atan(slope);
          const tt = Math.asin(Math.sin(th) / n);
          const disp = thickness * Math.tan(th - tt);
          ox -= (vx / len) * disp;
          oy -= (vy / len) * disp;
        }
        if (magnify) {
          ox -= (px - w / 2) * magnify;
          oy -= (py - h / 2) * magnify;
        }
      }
      off[(y * w + x) * 2] = ox;
      off[(y * w + x) * 2 + 1] = oy;
      maxA = Math.max(maxA, Math.abs(ox), Math.abs(oy));
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const img = ctx.createImageData(w, h);
  for (let i = 0; i < w * h; i++) {
    img.data[i * 4] = Math.round(128 + (127 * off[i * 2]!) / maxA);
    img.data[i * 4 + 1] = Math.round(128 + (127 * off[i * 2 + 1]!) / maxA);
    img.data[i * 4 + 2] = 128;
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const map: GlassMap = { url: canvas.toDataURL('image/png'), scale: (2 * maxA * 255) / 254, width: w, height: h };
  cache.set(key, map);
  return map;
}

let svgBackdropSupport: boolean | null = null;

/** SVG-фильтры в backdrop-filter поддерживаются только движком Chromium. */
export function supportsSvgBackdrop(): boolean {
  if (svgBackdropSupport !== null) return svgBackdropSupport;
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const isChromium = /Chrome\/|Chromium\//.test(ua) && !/Edg\/1[0-1]\d\./.test(ua);
  const isWebKitOnly = /AppleWebKit/.test(ua) && !/Chrome\/|Chromium\//.test(ua);
  svgBackdropSupport = isChromium && !isWebKitOnly && CSS.supports('backdrop-filter', 'blur(1px)');
  return svgBackdropSupport;
}
