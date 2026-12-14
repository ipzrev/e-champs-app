import { Logo } from '@/components/Logo';

/** Сервер требует подписанный вход: в обычном браузере предлагаем открыть приложение через бота. */
export function OpenInMessengerScreen() {
  const tg = import.meta.env.VITE_TG_APP_LINK as string | undefined;
  const max = import.meta.env.VITE_MAX_APP_LINK as string | undefined;
  return (
    <div className="app">
      <div className="center-screen">
        <div>
          <Logo height={52} />
          <h1 className="large-title" style={{ margin: '24px 0 8px' }}>
            Откройте e-Champs в мессенджере
          </h1>
          <p className="subtitle" style={{ margin: '0 auto 24px', maxWidth: 320 }}>
            Вход выполняется через ваш аккаунт Telegram или MAX — без паролей и регистрации.
          </p>
          <div style={{ display: 'grid', gap: 10, maxWidth: 320, margin: '0 auto' }}>
            {tg && (
              <a className="btn btn--primary btn--block" href={tg}>
                Открыть в Telegram
              </a>
            )}
            {max && (
              <a className="btn btn--secondary btn--block" href={max}>
                Открыть в MAX
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
