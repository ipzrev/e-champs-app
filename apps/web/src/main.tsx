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

// Единая система движения: точные пружины Apple, переведённые в CSS linear()
if (CSS.supports('animation-timing-function', 'linear(0, 1)') && !prefersReducedMotion()) {
  const root = document.documentElement.style;
  const standard = springCss(SPRINGS.standard);
  const bouncy = springCss(SPRINGS.bouncy);
  root.setProperty('--ease-standard', standard.easing);
  root.setProperty('--dur-standard', `${standard.duration}ms`);
  root.setProperty('--ease-bouncy', bouncy.easing);
  root.setProperty('--dur-bouncy', `${bouncy.duration}ms`);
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
platform.init({ bg: platform.colorScheme === 'dark' ? '#111111' : '#F2F2F7', bottomBar: platform.colorScheme === 'dark' ? '#111111' : '#F2F2F7' });

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
