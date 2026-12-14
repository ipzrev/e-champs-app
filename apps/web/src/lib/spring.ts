/**
 * Пружины по модели Apple (WWDC23 «Animate with springs», SwiftUI Spring):
 *   mass = 1
 *   stiffness = (2π / duration)²
 *   damping = 4π(1 − bounce) / duration,        bounce ≥ 0
 *   damping = 4π / (duration · (1 + bounce)),   bounce < 0
 * Пример из документации Apple: Spring(duration: 0.5, bounce: 0.3) → (1, 157.9, 17.6).
 */

export interface SpringParams {
  stiffness: number;
  damping: number;
}

export function spring(duration: number, bounce = 0): SpringParams {
  const stiffness = (2 * Math.PI / duration) ** 2;
  const damping = bounce >= 0 ? (4 * Math.PI * (1 - bounce)) / duration : (4 * Math.PI) / (duration * (1 + bounce));
  return { stiffness, damping };
}

/** SwiftUI .spring(response:dampingFraction:) — то же семейство: bounce = 1 − dampingFraction. */
export function responseSpring(response: number, dampingFraction: number): SpringParams {
  return spring(response, 1 - dampingFraction);
}

/**
 * Единая система движения приложения. Все анимации — CSS и JS — берут параметры отсюда:
 *  - interactive — элемент следует за пальцем (SwiftUI .interactiveSpring(response: 0.15, dampingFraction: 0.86));
 *  - standard — переходы без отскока: экраны, листы, смена цвета и прозрачности;
 *  - bouncy — отпускание, появление стекла, лайк, линза таб-бара. Отскок 0.15 —
 *    как у пресета Apple .snappy: живо, но без заметного вылета за цель.
 */
export const SPRINGS = {
  interactive: responseSpring(0.15, 0.86),
  standard: spring(0.45, 0),
  bouncy: spring(0.5, 0.15),
} as const;

/** Точное решение для перехода 0 → 1 из покоя (масса 1). */
export function springPosition(p: SpringParams, t: number): number {
  const w0 = Math.sqrt(p.stiffness);
  const zeta = p.damping / (2 * w0);
  if (zeta < 1) {
    const wd = w0 * Math.sqrt(1 - zeta * zeta);
    return 1 - Math.exp(-zeta * w0 * t) * (Math.cos(wd * t) + ((zeta * w0) / wd) * Math.sin(wd * t));
  }
  if (zeta === 1) return 1 - Math.exp(-w0 * t) * (1 + w0 * t);
  const s = Math.sqrt(zeta * zeta - 1);
  const r1 = -w0 * (zeta - s);
  const r2 = -w0 * (zeta + s);
  const c2 = r1 / (r2 - r1);
  const c1 = -1 - c2;
  return 1 + c1 * Math.exp(r1 * t) + c2 * Math.exp(r2 * t);
}

/** Время до успокоения: отклонение остаётся меньше epsilon. */
export function settlingTime(p: SpringParams, epsilon = 0.001): number {
  const dt = 1 / 240;
  let lastOut = 0;
  for (let t = 0; t < 5; t += dt) {
    if (Math.abs(1 - springPosition(p, t)) > epsilon) lastOut = t;
  }
  return Math.min(5, lastOut + dt);
}

/**
 * CSS-функция linear(), построенная по точному решению пружины,
 * и длительность анимации. Позволяет анимировать CSS-свойства пружиной Apple.
 */
export function springCss(p: SpringParams, samples = 48): { easing: string; duration: number } {
  const duration = settlingTime(p);
  const points: string[] = [];
  for (let i = 0; i <= samples; i++) {
    const t = (i / samples) * duration;
    const v = i === samples ? 1 : springPosition(p, t);
    points.push(`${Number(v.toFixed(4))} ${Number(((i / samples) * 100).toFixed(2))}%`);
  }
  return { easing: `linear(${points.join(', ')})`, duration: Math.round(duration * 1000) };
}

/** Значение на пружине для жестов: целевая точка может меняться на лету, скорость сохраняется. */
export class SpringValue {
  value: number;
  velocity = 0;
  target: number;

  constructor(
    initial: number,
    public params: SpringParams,
  ) {
    this.value = initial;
    this.target = initial;
  }

  /** Полунеявный метод Эйлера с подшагами — стабилен на жёстких пружинах. */
  step(dt: number): void {
    const n = 8;
    const h = dt / n;
    for (let i = 0; i < n; i++) {
      const a = -this.params.stiffness * (this.value - this.target) - this.params.damping * this.velocity;
      this.velocity += a * h;
      this.value += this.velocity * h;
    }
  }

  get settled(): boolean {
    return Math.abs(this.value - this.target) < 0.002 * Math.max(1, Math.abs(this.target)) && Math.abs(this.velocity) < 0.05;
  }

  snap(): void {
    this.value = this.target;
    this.velocity = 0;
  }
}

/** Цикл requestAnimationFrame, работающий, пока есть неуспокоенные пружины. */
export class SpringLoop {
  private raf = 0;
  private last = 0;

  constructor(
    private readonly springs: SpringValue[],
    private readonly onFrame: () => void,
  ) {}

  kick(): void {
    if (this.raf) return;
    this.last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min((now - this.last) / 1000, 1 / 30);
      this.last = now;
      let done = true;
      for (const s of this.springs) {
        s.step(dt);
        if (s.settled) s.snap();
        else done = false;
      }
      this.onFrame();
      this.raf = done ? 0 : requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
  }

  stop(): void {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
  }
}

export function prefersReducedMotion(): boolean {
  return typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}
