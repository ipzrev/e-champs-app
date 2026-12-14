/**
 * Настройка ботов: npm run bot:setup
 * Telegram: вебхук с секретом, кнопка меню «Открыть» с адресом мини-приложения.
 * MAX: подписка на события бота (вебхук). Адрес мини-приложения в MAX задаётся
 * в кабинете партнёра business.max.ru → Чат-боты → Мини-приложение.
 */
import { loadConfig } from '../config';
import { TelegramApi } from '../bots/telegramApi';
import { MaxApi } from '../bots/maxApi';

const config = loadConfig();
const base = config.PUBLIC_URL.replace(/\/$/, '');
let done = 0;

if (config.TELEGRAM_BOT_TOKEN) {
  if (!config.TELEGRAM_WEBHOOK_SECRET) throw new Error('Задайте TELEGRAM_WEBHOOK_SECRET');
  const tg = new TelegramApi(config.TELEGRAM_BOT_TOKEN);
  await tg.call('setWebhook', {
    url: `${base}/webhooks/telegram`,
    secret_token: config.TELEGRAM_WEBHOOK_SECRET,
    allowed_updates: ['message', 'pre_checkout_query'],
    drop_pending_updates: true,
  });
  await tg.call('setChatMenuButton', {
    menu_button: { type: 'web_app', text: 'Открыть', web_app: { url: config.WEB_APP_URL } },
  });
  await tg.call('setMyCommands', { commands: [{ command: 'start', description: 'Открыть e-Champs' }] });
  console.log(`Telegram: вебхук ${base}/webhooks/telegram, кнопка меню → ${config.WEB_APP_URL}`);
  done++;
}

if (config.MAX_BOT_TOKEN) {
  if (!config.MAX_WEBHOOK_SECRET) throw new Error('Задайте MAX_WEBHOOK_SECRET');
  const max = new MaxApi(config.MAX_BOT_TOKEN);
  const me = await max.me();
  await max.subscribe(`${base}/webhooks/max/${config.MAX_WEBHOOK_SECRET}`, ['bot_started', 'message_created']);
  console.log(`MAX: бот ${me.name}, вебхук ${base}/webhooks/max/***`);
  console.log('MAX: укажите адрес мини-приложения в business.max.ru → Чат-боты → Мини-приложение:', config.WEB_APP_URL);
  done++;
}

if (!done) console.log('Не задан ни TELEGRAM_BOT_TOKEN, ни MAX_BOT_TOKEN — настраивать нечего.');
