import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spring, springCss, springPosition, SpringValue, SPRINGS } from '../src/lib/spring';

test('параметры совпадают с примером из документации Apple', () => {
  const s = spring(0.5, 0.3);
  assert.equal(Number(s.stiffness.toFixed(1)), 157.9);
  assert.equal(Number(s.damping.toFixed(1)), 17.6);
});

test('аналитическое решение и численная интеграция совпадают', () => {
  const v = new SpringValue(0, SPRINGS.bouncy);
  v.target = 1;
  let t = 0;
  for (let i = 0; i < 30; i++) {
    v.step(1 / 120);
    t += 1 / 120;
  }
  assert.ok(Math.abs(v.value - springPosition(SPRINGS.bouncy, t)) < 0.01);
});

test('пружина с отскоком перелетает цель, smooth — нет', () => {
  let maxBouncy = 0;
  let maxSmooth = 0;
  for (let t = 0; t < 1; t += 0.005) {
    maxBouncy = Math.max(maxBouncy, springPosition(SPRINGS.bouncy, t));
    maxSmooth = Math.max(maxSmooth, springPosition(SPRINGS.standard, t));
  }
  // bounce 0.15 → ζ = 0.85 → перелёт e^(−πζ/√(1−ζ²)) ≈ 0.63 %
  assert.ok(maxBouncy > 1.005 && maxBouncy < 1.008);
  assert.ok(maxSmooth <= 1.0001);
});

test('CSS linear() начинается с 0 и заканчивается 1', () => {
  const { easing, duration } = springCss(SPRINGS.standard);
  assert.match(easing, /^linear\(0 0%, /);
  assert.match(easing, /, 1 100%\)$/);
  assert.ok(duration > 200 && duration < 1500);
});
