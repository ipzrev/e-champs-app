import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter';
import '@fontsource/montserrat/600.css';
import '@fontsource/montserrat/700.css';
import '@fontsource/montserrat/800.css';
import './styles/tokens.css';
import './styles/app.css';
import { platform } from './platform';
import { springCss, SPRINGS, prefersReducedMotion } from './lib/spring';
import { App } from './App';

// Переходы экранов и листов — пружина Apple, переведённая в CSS linear()
if (CSS.supports('animation-timing-function', 'linear(0, 1)') && !prefersReducedMotion()) {
  const { easing, duration } = springCss(SPRINGS.push);
  document.documentElement.style.setProperty('--push-easing', easing);
  document.documentElement.style.setProperty('--push-duration', `${duration}ms`);
}

// Отступы под системные элементы клиента (полноэкранный режим Telegram)
const applyInsets = () => {
  const i = platform.insets();
  document.documentElement.style.setProperty('--safe-top', `${i.top}px`);
  if (i.bottom) document.documentElement.style.setProperty('--safe-bottom', `${i.bottom}px`);
};
applyInsets();
window.Telegram?.WebApp?.onEvent('safeAreaChanged', applyInsets);
window.Telegram?.WebApp?.onEvent('contentSafeAreaChanged', applyInsets);
window.Telegram?.WebApp?.onEvent('fullscreenChanged', applyInsets);

document.documentElement.dataset.theme = platform.colorScheme;
document.documentElement.dataset.platform = platform.kind;
platform.init({ bg: platform.colorScheme === 'dark' ? '#000000' : '#F2F2F7', bottomBar: platform.colorScheme === 'dark' ? '#000000' : '#F2F2F7' });

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
