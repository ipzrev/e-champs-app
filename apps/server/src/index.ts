import { loadConfig } from './config';
import { buildApp } from './app';

const config = loadConfig();
const { app, deps } = await buildApp({ config });

const integrations = [
  deps.telegram ? 'Telegram' : null,
  deps.max ? 'MAX' : null,
  deps.payments.telegram ? 'оплата Telegram' : null,
  deps.payments.yookassa ? 'ЮKassa' : null,
  deps.payments.mock ? 'тестовые платежи' : null,
].filter(Boolean);

await app.listen({ port: config.PORT, host: config.HOST });
app.log.info(`e-Champs API: ${config.PUBLIC_URL}; подключено: ${integrations.join(', ') || 'нет интеграций'}`);

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    app.log.info(`Получен ${signal}, останавливаемся`);
    void app.close().then(() => process.exit(0));
  });
}
