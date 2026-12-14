/**
 * Генерация демо-материалов прямо в браузере: афиши в едином формате 1080×1350
 * и документы PDF. Так демо-режим работает без сервера и без сторонних картинок.
 */
import { POSTER } from '@echamps/shared';
import { canvasToBlob } from '@/lib/image';
import { LOGO_PATH } from '@/lib/logoPath';
import { formatEventDate } from '@/lib/format';

interface PosterSpec {
  title: string;
  sport: string;
  city: string;
  startsAt: string;
  palette: { bg: string; shape: string; accent: string; text: string };
  pattern: 'track' | 'waves' | 'peaks' | 'rings' | 'court';
}

async function fontsReady() {
  try {
    await Promise.all([
      document.fonts.load('800 96px Montserrat'),
      document.fonts.load('600 40px "Inter Variable"'),
    ]);
  } catch {
    /* шрифты не критичны */
  }
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (ctx.measureText(next).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

function drawPattern(ctx: CanvasRenderingContext2D, spec: PosterSpec, W: number, H: number) {
  const { shape, accent } = spec.palette;
  ctx.save();
  switch (spec.pattern) {
    case 'track': {
      ctx.lineWidth = 34;
      for (let i = 0; i < 6; i++) {
        ctx.strokeStyle = i === 2 ? accent : shape;
        ctx.beginPath();
        ctx.ellipse(W * 0.78, H * 0.36, 420 + i * 64, 270 + i * 64, -0.35, 0, Math.PI * 2);
        ctx.stroke();
      }
      break;
    }
    case 'waves': {
      ctx.lineWidth = 26;
      for (let i = 0; i < 9; i++) {
        ctx.strokeStyle = i % 3 === 1 ? accent : shape;
        ctx.beginPath();
        const y0 = 140 + i * 70;
        ctx.moveTo(-40, y0);
        for (let x = -40; x <= W + 40; x += 20) ctx.lineTo(x, y0 + Math.sin(x / 95 + i * 0.7) * 30);
        ctx.stroke();
      }
      break;
    }
    case 'peaks': {
      ctx.fillStyle = shape;
      ctx.beginPath();
      ctx.moveTo(0, 760);
      ctx.lineTo(260, 330);
      ctx.lineTo(430, 560);
      ctx.lineTo(650, 180);
      ctx.lineTo(W, 690);
      ctx.lineTo(W, 860);
      ctx.lineTo(0, 860);
      ctx.fill();
      ctx.strokeStyle = accent;
      ctx.lineWidth = 12;
      ctx.setLineDash([26, 22]);
      ctx.beginPath();
      ctx.moveTo(60, 820);
      ctx.bezierCurveTo(300, 600, 420, 740, 640, 260);
      ctx.stroke();
      break;
    }
    case 'rings': {
      for (let i = 0; i < 4; i++) {
        ctx.strokeStyle = i === 1 ? accent : shape;
        ctx.lineWidth = 40;
        ctx.beginPath();
        ctx.arc(250 + i * 190, 400 + (i % 2) * 130, 190, 0, Math.PI * 2);
        ctx.stroke();
      }
      break;
    }
    case 'court': {
      ctx.strokeStyle = shape;
      ctx.lineWidth = 18;
      ctx.strokeRect(90, 90, W - 180, 740);
      ctx.beginPath();
      ctx.arc(W / 2, 830, 230, Math.PI, 0);
      ctx.stroke();
      ctx.strokeStyle = accent;
      ctx.beginPath();
      ctx.arc(W / 2, 300, 110, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }
  }
  ctx.restore();
}

export async function generatePoster(spec: PosterSpec): Promise<Blob> {
  await fontsReady();
  const W = POSTER.width;
  const H = POSTER.height;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = spec.palette.bg;
  ctx.fillRect(0, 0, W, H);
  drawPattern(ctx, spec, W, H);

  // Вид спорта
  ctx.font = '600 38px "Inter Variable", Inter, sans-serif';
  const tag = spec.sport.toUpperCase();
  const tw = ctx.measureText(tag).width;
  ctx.fillStyle = spec.palette.accent;
  ctx.beginPath();
  ctx.roundRect(80, 900, tw + 64, 72, 36);
  ctx.fill();
  ctx.fillStyle = spec.palette.bg;
  ctx.fillText(tag, 112, 949);

  // Название
  ctx.fillStyle = spec.palette.text;
  ctx.font = '800 104px Montserrat, sans-serif';
  const lines = wrap(ctx, spec.title.toUpperCase(), W - 160).slice(0, 3);
  let y = 1080;
  for (const l of lines) {
    ctx.fillText(l, 80, y);
    y += 108;
  }
  if (lines.length < 3) y -= 0;

  // Дата и город
  ctx.font = '600 40px "Inter Variable", Inter, sans-serif';
  ctx.globalAlpha = 0.86;
  ctx.fillText(`${formatEventDate(spec.startsAt)} · ${spec.city}`, 80, Math.min(H - 80, y + 10));
  ctx.globalAlpha = 1;

  // Логотип
  ctx.save();
  ctx.translate(W - 80 - 132 * 0.9, 80);
  ctx.scale(0.9, 0.9);
  ctx.fillStyle = spec.palette.text;
  ctx.fill(new Path2D(LOGO_PATH));
  ctx.restore();

  return canvasToBlob(canvas, POSTER.mime, POSTER.quality);
}

/** PDF из одной страницы A4 с изображением (JPEG через DCTDecode). */
function pdfFromJpeg(jpeg: Uint8Array, imgW: number, imgH: number): Blob {
  const enc = new TextEncoder();
  const parts: Uint8Array[] = [];
  const offsets: number[] = [];
  let length = 0;
  const push = (chunk: Uint8Array | string) => {
    const bytes = typeof chunk === 'string' ? enc.encode(chunk) : chunk;
    parts.push(bytes);
    length += bytes.length;
  };
  const obj = (n: number, body: string) => {
    offsets[n] = length;
    push(`${n} 0 obj\n${body}\nendobj\n`);
  };
  push('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  obj(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  obj(3, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Im0 5 0 R >> >> /Contents 4 0 R >>');
  const content = 'q 595 0 0 842 0 0 cm /Im0 Do Q';
  obj(4, `<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
  offsets[5] = length;
  push(
    `5 0 obj\n<< /Type /XObject /Subtype /Image /Width ${imgW} /Height ${imgH} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`,
  );
  push(jpeg);
  push('\nendstream\nendobj\n');
  const xref = length;
  let table = `xref\n0 6\n0000000000 65535 f \n`;
  for (let i = 1; i <= 5; i++) table += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  push(table);
  push(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
  return new Blob(parts as BlobPart[], { type: 'application/pdf' });
}

export async function generateDocumentPdf(title: string, paragraphs: string[]): Promise<Blob> {
  await fontsReady();
  const W = 1240;
  const H = 1754;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#3FC1C9';
  ctx.fillRect(0, 0, W, 18);
  ctx.save();
  ctx.translate(120, 110);
  ctx.scale(0.6, 0.6);
  ctx.fillStyle = '#111';
  ctx.fill(new Path2D(LOGO_PATH));
  ctx.restore();
  ctx.fillStyle = '#111';
  ctx.font = '800 54px Montserrat, sans-serif';
  let y = 300;
  for (const l of wrap(ctx, title, W - 240)) {
    ctx.fillText(l, 120, y);
    y += 66;
  }
  y += 30;
  ctx.font = '400 30px "Inter Variable", Inter, sans-serif';
  for (const p of paragraphs) {
    const isHeading = /^\d+\./.test(p);
    ctx.font = isHeading ? '700 32px "Inter Variable", Inter, sans-serif' : '400 30px "Inter Variable", Inter, sans-serif';
    for (const l of wrap(ctx, p, W - 240)) {
      ctx.fillText(l, 120, y);
      y += 44;
    }
    y += isHeading ? 6 : 22;
  }
  ctx.fillStyle = '#6C6C70';
  ctx.font = '400 24px "Inter Variable", Inter, sans-serif';
  ctx.fillText('Демонстрационный документ e-Champs', 120, H - 90);
  const jpeg = await canvasToBlob(canvas, 'image/jpeg', 0.9);
  return pdfFromJpeg(new Uint8Array(await jpeg.arrayBuffer()), W, H);
}

export type { PosterSpec };
