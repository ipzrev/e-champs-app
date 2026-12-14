import type { Insets, InvoiceStatus, Platform, PlatformUser } from './types';

export type { Platform, InvoiceStatus, PlatformUser } from './types';

const ZERO: Insets = { top: 0, bottom: 0, left: 0, right: 0 };

function systemScheme(): 'light' | 'dark' {
  return typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

/** Параметр запуска: start_param из initData или ?startapp= в адресе (кнопка бота). */
function urlStartParam(): string | null {
  try {
    return new URLSearchParams(location.search).get('startapp');
  } catch {
    return null;
  }
}

function anchorDownload(url: string, fileName: string) {
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
}

// ---------------- Telegram ----------------

function telegramPlatform(tg: TelegramWebApp): Platform {
  const at = (v: string) => tg.isVersionAtLeast(v);
  return {
    kind: 'telegram',
    initData: tg.initData,
    user: tg.initDataUnsafe.user ?? null,
    startParam: tg.initDataUnsafe.start_param ?? urlStartParam(),
    colorScheme: tg.colorScheme,
    hasNativeBack: at('6.1'),
    insets() {
      if (!tg.isFullscreen) return ZERO;
      const a = tg.safeAreaInset ?? ZERO;
      const c = tg.contentSafeAreaInset ?? ZERO;
      return { top: a.top + c.top, bottom: a.bottom, left: a.left, right: a.right };
    },
    init(theme) {
      tg.ready();
      tg.expand();
      if (at('7.7')) tg.disableVerticalSwipes?.();
      this.setTheme(theme);
    },
    setTheme(theme) {
      if (!at('6.1')) return;
      tg.setHeaderColor(theme.bg);
      tg.setBackgroundColor(theme.bg);
      if (at('7.10')) tg.setBottomBarColor?.(theme.bottomBar);
    },
    onThemeChange(cb) {
      const h = () => cb(tg.colorScheme);
      tg.onEvent('themeChanged', h);
      return () => tg.offEvent('themeChanged', h);
    },
    backButton: {
      show: () => at('6.1') && tg.BackButton.show(),
      hide: () => at('6.1') && tg.BackButton.hide(),
      onClick(cb) {
        if (!at('6.1')) return () => undefined;
        tg.BackButton.onClick(cb);
        return () => tg.BackButton.offClick(cb);
      },
    },
    haptic: {
      impact: (s = 'light') => at('6.1') && tg.HapticFeedback.impactOccurred(s),
      notify: (t) => at('6.1') && tg.HapticFeedback.notificationOccurred(t),
      selection: () => at('6.1') && tg.HapticFeedback.selectionChanged(),
    },
    openLink: (url) => tg.openLink(url),
    downloadFile(url, fileName) {
      if (!at('8.0') || !tg.downloadFile || !/^https:\/\//.test(url)) return false;
      tg.downloadFile({ url, file_name: fileName });
      return true;
    },
    openInvoice(url) {
      if (!at('6.1')) return Promise.resolve<InvoiceStatus>('unsupported');
      return new Promise((resolve) => tg.openInvoice(url, (status) => resolve(status)));
    },
    share(url, text) {
      tg.openTelegramLink(`https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`);
      return true;
    },
    setClosingConfirmation(enabled) {
      if (!at('6.2')) return;
      if (enabled) tg.enableClosingConfirmation();
      else tg.disableClosingConfirmation();
    },
  };
}

// ---------------- MAX ----------------

function maxPlatform(m: MaxWebApp): Platform {
  const fromHash = (() => {
    try {
      const raw = new URLSearchParams(location.hash.slice(1)).get('WebAppStartParam');
      return raw || null;
    } catch {
      return null;
    }
  })();
  let scheme = systemScheme();
  return {
    kind: 'max',
    initData: m.initData,
    user: (m.initDataUnsafe?.user as PlatformUser | undefined) ?? null,
    startParam: m.initDataUnsafe?.start_param ?? fromHash ?? urlStartParam(),
    colorScheme: scheme,
    hasNativeBack: Boolean(m.BackButton),
    insets: () => ZERO,
    init() {
      m.ready?.();
    },
    setTheme() {},
    onThemeChange(cb) {
      const mq = matchMedia('(prefers-color-scheme: dark)');
      const h = () => {
        scheme = mq.matches ? 'dark' : 'light';
        cb(scheme);
      };
      mq.addEventListener('change', h);
      return () => mq.removeEventListener('change', h);
    },
    backButton: {
      show: () => m.BackButton?.show(),
      hide: () => m.BackButton?.hide(),
      onClick(cb) {
        m.BackButton?.onClick(cb);
        return () => m.BackButton?.offClick(cb);
      },
    },
    haptic: {
      impact: (s = 'light') => m.HapticFeedback?.impactOccurred(s),
      notify: (t) => m.HapticFeedback?.notificationOccurred(t),
      selection: () => m.HapticFeedback?.selectionChanged(),
    },
    openLink: (url) => (m.openLink ? m.openLink(url) : window.open(url, '_blank', 'noopener')),
    downloadFile(url, fileName) {
      if (!m.downloadFile || !/^https:\/\//.test(url)) return false;
      m.downloadFile(url, fileName);
      return true;
    },
    openInvoice: () => Promise.resolve('unsupported'),
    share(url, text) {
      if (m.shareMaxContent) {
        m.shareMaxContent({ text, link: url });
        return true;
      }
      return false;
    },
    setClosingConfirmation(enabled) {
      if (enabled) m.enableClosingConfirmation?.();
      else m.disableClosingConfirmation?.();
    },
  };
}

// ---------------- Браузер ----------------

function webPlatform(): Platform {
  return {
    kind: 'web',
    initData: '',
    user: null,
    startParam: urlStartParam(),
    colorScheme: systemScheme(),
    hasNativeBack: false,
    insets: () => ZERO,
    init() {},
    setTheme() {},
    onThemeChange(cb) {
      const mq = matchMedia('(prefers-color-scheme: dark)');
      const h = () => cb(mq.matches ? 'dark' : 'light');
      mq.addEventListener('change', h);
      return () => mq.removeEventListener('change', h);
    },
    backButton: { show() {}, hide() {}, onClick: () => () => undefined },
    haptic: {
      impact: () => navigator.vibrate?.(8),
      notify: () => undefined,
      selection: () => undefined,
    },
    openLink: (url) => window.open(url, '_blank', 'noopener'),
    downloadFile(url, fileName) {
      anchorDownload(url, fileName);
      return true;
    },
    openInvoice: () => Promise.resolve('unsupported'),
    share(url, text) {
      if (navigator.share) {
        void navigator.share({ url, text }).catch(() => undefined);
        return true;
      }
      return false;
    },
    setClosingConfirmation() {},
  };
}

function detect(): Platform {
  const tg = window.Telegram?.WebApp;
  if (tg && tg.initData) return telegramPlatform(tg);
  const max = window.WebApp;
  if (max && max.initData) return maxPlatform(max);
  return webPlatform();
}

export const platform: Platform = detect();

export { anchorDownload };
