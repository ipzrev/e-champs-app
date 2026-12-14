import { useEffect, useMemo, useRef, type PointerEvent, type RefObject } from 'react';
import { prefersReducedMotion, SpringLoop, SPRINGS, SpringValue } from './spring';

/**
 * Отклик стекла на касание — один для всех стеклянных элементов приложения:
 * при касании элемент «наполняется» и слегка увеличивается (пружина interactive),
 * при отпускании возвращается с лёгким отскоком (пружина bouncy).
 * Значение пишется прямо в style.transform — без перерисовки React.
 */
export function useGlassPress<T extends HTMLElement>(
  ref: RefObject<T | null>,
  options: { scale?: number; squash?: boolean } = {},
) {
  const scale = options.scale ?? 1.08;
  const spring = useMemo(() => new SpringValue(0, SPRINGS.bouncy), []);
  const loop = useMemo(
    () =>
      new SpringLoop([spring], () => {
        const el = ref.current;
        if (!el) return;
        const p = spring.value;
        const s = 1 + (scale - 1) * p;
        // Лёгкая деформация «желе»: по горизонтали чуть больше, по вертикали чуть меньше
        el.style.transform = options.squash
          ? `scale(${(s + 0.01 * p).toFixed(4)}, ${(s - 0.01 * p).toFixed(4)})`
          : `scale(${s.toFixed(4)})`;
      }),
    [ref, spring, scale, options.squash],
  );
  useEffect(() => () => loop.stop(), [loop]);
  const pressed = useRef(false);

  const set = (down: boolean) => {
    if (prefersReducedMotion() || pressed.current === down) return;
    pressed.current = down;
    spring.params = down ? SPRINGS.interactive : SPRINGS.bouncy;
    spring.target = down ? 1 : 0;
    loop.kick();
  };

  return {
    onPointerDown: (_e: PointerEvent) => set(true),
    onPointerUp: () => set(false),
    onPointerLeave: () => set(false),
    onPointerCancel: () => set(false),
  };
}
