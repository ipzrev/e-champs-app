import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import type { PublicUser } from '@echamps/shared';
import { platform } from '@/platform';
import { glassMap, supportsSvgBackdrop } from '@/lib/glassOptics';
import { prefersReducedMotion, SpringLoop, SPRINGS, SpringValue } from '@/lib/spring';
import { Icon, type IconName } from './Icon';
import { Avatar } from './ui';

export interface TabItem {
  key: string;
  label: string;
  icon: IconName;
}

interface Props {
  tabs: TabItem[];
  /** Индекс активного раздела; -1 — ни один (например, открыт профиль). */
  active: number;
  onSelect: (index: number) => void;
  onPlus: () => void;
  onAvatar: () => void;
  avatarActive: boolean;
  user: Pick<PublicUser, 'firstName' | 'lastName' | 'photoUrl'> | null;
}

/** Сила хроматической дисперсии: синий преломляется сильнее красного. */
const DISPERSION = 0.08;

/** Три SVG-фильтра преломления (R, G, B с разной силой) для одной карты смещений. */
function RefractionFilter({ id, map, scale }: { id: string; map: { url: string; width: number; height: number }; scale: number }) {
  const s = (k: number) => (scale * k).toFixed(2);
  const channel = (r: number, g: number, b: number) => `${r} 0 0 0 0 0 ${g} 0 0 0 0 0 ${b} 0 0 0 0 0 1 0`;
  return (
    <filter
      id={id}
      filterUnits="userSpaceOnUse"
      primitiveUnits="userSpaceOnUse"
      x="0"
      y="0"
      width={map.width}
      height={map.height}
      colorInterpolationFilters="sRGB"
    >
      <feImage href={map.url} x="0" y="0" width={map.width} height={map.height} preserveAspectRatio="none" result="m" />
      <feDisplacementMap in="SourceGraphic" in2="m" scale={s(1 - DISPERSION)} xChannelSelector="R" yChannelSelector="G" result="dr" />
      <feDisplacementMap in="SourceGraphic" in2="m" scale={s(1)} xChannelSelector="R" yChannelSelector="G" result="dg" />
      <feDisplacementMap in="SourceGraphic" in2="m" scale={s(1 + DISPERSION)} xChannelSelector="R" yChannelSelector="G" result="db" />
      <feColorMatrix in="dr" type="matrix" values={channel(1, 0, 0)} result="r" />
      <feColorMatrix in="dg" type="matrix" values={channel(0, 1, 0)} result="g" />
      <feColorMatrix in="db" type="matrix" values={channel(0, 0, 1)} result="b" />
      <feBlend in="r" in2="g" mode="screen" result="rg" />
      <feBlend in="rg" in2="b" mode="screen" />
    </filter>
  );
}

const glassBackdrop = (filterId: string | null, extra = 'saturate(1.8) brightness(1.06)') =>
  filterId ? `blur(1px) url(#${filterId}) ${extra}` : `blur(2px) ${extra}`;

const RIM =
  'inset 0 1px 0 var(--glass-rim), inset 0 -1px 1px var(--glass-rim-2), inset 0 0 0 0.5px var(--glass-rim-2), var(--shadow-float)';

export function GlassTabBar({ tabs, active, onSelect, onPlus, onAvatar, avatarActive, user }: Props) {
  const capsuleRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [height, setHeight] = useState(62);
  const [, force] = useState(0);
  const [pressed, setPressed] = useState(false);
  const [glowX, setGlowX] = useState(0);
  const svgOk = useMemo(() => supportsSvgBackdrop(), []);
  const reduce = prefersReducedMotion();

  const inner = Math.max(0, width - 8);
  const W = inner / tabs.length;

  // Пружины: позиция линзы, нажатие, масштаб круглых кнопок
  const springs = useMemo(
    () => ({
      x: new SpringValue(0, SPRINGS.bouncy),
      press: new SpringValue(0, SPRINGS.interactive),
      plus: new SpringValue(1, SPRINGS.bouncy),
      avatar: new SpringValue(1, SPRINGS.bouncy),
      visible: new SpringValue(active >= 0 ? 1 : 0, SPRINGS.smooth),
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const loop = useMemo(() => new SpringLoop(Object.values(springs), () => force((n) => n + 1)), [springs]);
  useEffect(() => () => loop.stop(), [loop]);

  const drag = useRef<{ id: number; lastIndex: number } | null>(null);

  useLayoutEffect(() => {
    const el = capsuleRef.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(() => {
      setWidth(el.offsetWidth);
      setHeight(el.offsetHeight);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Внешняя смена раздела (навигация) — линза едет пружиной
  useEffect(() => {
    if (!W || drag.current) return;
    if (active >= 0) springs.x.target = active * W;
    springs.visible.target = active >= 0 ? 1 : 0;
    springs.x.params = reduce ? SPRINGS.smooth : SPRINGS.bouncy;
    loop.kick();
  }, [active, W, springs, loop, reduce]);

  // Первый замер ширины — ставим линзу без анимации
  const placed = useRef(false);
  useEffect(() => {
    if (W && !placed.current) {
      placed.current = true;
      springs.x.value = springs.x.target = Math.max(0, active) * W;
      springs.visible.value = springs.visible.target;
      force((n) => n + 1);
    }
  }, [W, active, springs]);

  const localX = (e: PointerEvent) => {
    const r = capsuleRef.current!.getBoundingClientRect();
    return ((e.clientX - r.left) / r.width) * width;
  };
  const fingerTarget = (lx: number) => Math.max(0, Math.min(W * (tabs.length - 1), lx - 4 - W / 2));

  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    if (!W) return;
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    const lx = localX(e);
    drag.current = { id: e.pointerId, lastIndex: Math.round(fingerTarget(lx) / W) };
    springs.x.params = reduce ? SPRINGS.smooth : SPRINGS.interactive;
    springs.x.target = fingerTarget(lx);
    springs.press.params = SPRINGS.interactive;
    springs.press.target = reduce ? 0 : 1;
    springs.visible.target = 1;
    setPressed(true);
    setGlowX(lx);
    platform.haptic.impact('light');
    loop.kick();
  };

  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!drag.current || drag.current.id !== e.pointerId) return;
    const lx = localX(e);
    springs.x.target = fingerTarget(lx);
    const idx = Math.round(springs.x.target / W);
    if (idx !== drag.current.lastIndex) {
      drag.current.lastIndex = idx;
      platform.haptic.selection();
    }
    setGlowX(lx);
    loop.kick();
  };

  const finish = useCallback(
    (commit: boolean) => {
      if (!drag.current) return;
      const idx = Math.round(springs.x.target / W);
      drag.current = null;
      springs.x.params = reduce ? SPRINGS.smooth : SPRINGS.bouncy;
      springs.press.params = reduce ? SPRINGS.smooth : SPRINGS.bouncy;
      springs.press.target = 0;
      setPressed(false);
      if (commit) {
        springs.x.target = idx * W;
        if (idx !== active) onSelect(idx);
      } else {
        springs.x.target = Math.max(0, active) * W;
        springs.visible.target = active >= 0 ? 1 : 0;
      }
      loop.kick();
    },
    [W, active, onSelect, springs, loop, reduce],
  );

  const roundPress = (key: 'plus' | 'avatar', down: boolean) => {
    const s = springs[key];
    s.params = down ? SPRINGS.interactive : SPRINGS.bouncy;
    s.target = down && !reduce ? 1.12 : 1;
    if (down) platform.haptic.impact('light');
    loop.kick();
  };

  // Карты преломления под фактические размеры
  const maps = useMemo(() => {
    if (!svgOk || !width) return null;
    return {
      bar: glassMap(width, height, 14, 9),
      lens: glassMap(W, height - 8, 20, 12, 0.1),
      round: glassMap(height, height, 16, 10),
    };
  }, [svgOk, width, height, W]);

  const p = Math.max(0, Math.min(1.2, springs.press.value));
  const k = reduce ? 0 : Math.min(Math.abs(springs.x.velocity) / 2600, 0.22);
  const grow = 1 + 0.18 * springs.press.value;
  const sx = (1 + k) * grow;
  const sy = (1 / (1 + k)) * grow;
  const vis = Math.max(0, Math.min(1, springs.visible.value));
  const under = active >= 0 || pressed ? Math.round(springs.x.value / (W || 1)) : -1;
  const lensScale = maps?.lens ? maps.lens.scale * (0.12 + 0.88 * Math.min(1, p)) : 0;

  return (
    <nav className="tabbar" aria-label="Основная навигация">
      {maps?.bar && maps.lens && maps.round && (
        <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
          <defs>
            <RefractionFilter id="lg-bar" map={maps.bar} scale={maps.bar.scale} />
            <RefractionFilter id="lg-lens" map={maps.lens} scale={lensScale} />
            <RefractionFilter id="lg-round" map={maps.round} scale={maps.round.scale} />
          </defs>
        </svg>
      )}

      <div
        ref={capsuleRef}
        className="tabbar__capsule"
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={() => finish(true)}
        onPointerCancel={() => finish(false)}
        style={{ transform: `scale(${(1 + 0.02 * p).toFixed(4)}, ${(1 - 0.02 * p).toFixed(4)})` }}
      >
        <div
          className="tabbar__glass"
          style={{
            background: 'var(--glass-tint)',
            backdropFilter: glassBackdrop(maps ? 'lg-bar' : null),
            ...(maps ? {} : { WebkitBackdropFilter: glassBackdrop(null) }),
            boxShadow: RIM,
          }}
        />
        <div className="tabbar__tabs" role="tablist">
          {tabs.map((t, i) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={i === active}
              className="tabbar__tab"
              style={i === under && i !== active ? { color: 'var(--glass-active)' } : undefined}
              onClick={(e) => {
                // Указатель обрабатывается на капсуле; клик с клавиатуры — здесь
                if (e.detail === 0 && i !== active) onSelect(i);
              }}
            >
              <Icon name={t.icon} size={24} strokeWidth={i === active ? 2.3 : 2} />
              <span className="tabbar__label">{t.label}</span>
            </button>
          ))}
        </div>
        {W > 0 && (
          <div
            className="tabbar__lens"
            aria-hidden="true"
            style={{
              width: W,
              opacity: vis,
              transform: `translateX(${springs.x.value.toFixed(2)}px) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`,
              background: `color-mix(in srgb, var(--lens-tint) ${Math.round(100 * (1 - 0.85 * Math.min(1, p)))}%, transparent)`,
              backdropFilter: maps ? 'url(#lg-lens) saturate(1.35) brightness(1.08)' : 'saturate(1.35) brightness(1.08)',
              ...(maps ? {} : { WebkitBackdropFilter: 'saturate(1.35) brightness(1.08)' }),
              boxShadow: `inset 0 1px 0 rgba(255,255,255,${(0.6 + 0.35 * Math.min(1, p)).toFixed(2)}), inset 0 0 0 0.5px rgba(255,255,255,${(0.3 + 0.3 * Math.min(1, p)).toFixed(2)}), 0 ${(8 * Math.min(1, p)).toFixed(1)}px ${(20 * Math.min(1, p)).toFixed(1)}px rgba(0,0,0,${(0.22 * Math.min(1, p)).toFixed(2)})`,
            }}
          />
        )}
        <div className="tabbar__glow" aria-hidden="true">
          <div
            style={{
              position: 'absolute',
              inset: 0,
              opacity: Math.min(1, p),
              background: `radial-gradient(circle 80px at ${Math.round(glowX)}px 50%, rgba(255,255,255,.3), rgba(255,255,255,0) 70%)`,
            }}
          />
        </div>
      </div>

      <button
        type="button"
        className="tabbar__round tabbar__round--plus"
        aria-label="Создать мероприятие"
        onPointerDown={() => roundPress('plus', true)}
        onPointerUp={() => roundPress('plus', false)}
        onPointerLeave={() => roundPress('plus', false)}
        onClick={onPlus}
        style={{ transform: `scale(${springs.plus.value.toFixed(4)})` }}
      >
        <span
          className="glass-layer"
          style={{
            backdropFilter: glassBackdrop(maps ? 'lg-round' : null, 'saturate(1.6)'),
            ...(maps ? {} : { WebkitBackdropFilter: glassBackdrop(null, 'saturate(1.6)') }),
            boxShadow: RIM,
          }}
        />
        <Icon name="plus" size={28} strokeWidth={2.4} />
      </button>

      <button
        type="button"
        className="tabbar__round"
        aria-label="Профиль"
        aria-current={avatarActive ? 'page' : undefined}
        onPointerDown={() => roundPress('avatar', true)}
        onPointerUp={() => roundPress('avatar', false)}
        onPointerLeave={() => roundPress('avatar', false)}
        onClick={onAvatar}
        style={{ transform: `scale(${springs.avatar.value.toFixed(4)})` }}
      >
        <span
          className="glass-layer"
          style={{
            background: 'var(--glass-tint)',
            backdropFilter: glassBackdrop(maps ? 'lg-round' : null),
            ...(maps ? {} : { WebkitBackdropFilter: glassBackdrop(null) }),
            boxShadow: RIM,
          }}
        />
        {user ? <Avatar user={user} size={46} /> : <Icon name="user" size={26} />}
      </button>
    </nav>
  );
}
