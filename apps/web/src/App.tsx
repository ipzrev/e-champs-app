import { useEffect, useMemo, useRef, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes, useLocation, useNavigate, useNavigationType, matchPath } from 'react-router';
import { needsPlatformSession } from '@/api';
import { platform } from '@/platform';
import { useMe } from '@/hooks/queries';
import { GlassTabBar, type TabItem } from '@/components/GlassTabBar';
import { ScreenTransitionContext } from '@/components/Screen';
import { ToastProvider } from '@/components/Toast';
import { Logo } from '@/components/Logo';
import { ErrorState } from '@/components/ui';
import { FeedScreen } from '@/screens/FeedScreen';
import { EventScreen } from '@/screens/EventScreen';
import { ParticipantsScreen } from '@/screens/ParticipantsScreen';
import { EventFormScreen } from '@/screens/EventFormScreen';
import { RegistrationsScreen } from '@/screens/RegistrationsScreen';
import { StatsScreen } from '@/screens/StatsScreen';
import { EventStatsScreen } from '@/screens/EventStatsScreen';
import { ProfileScreen } from '@/screens/ProfileScreen';
import { ProfileEditScreen } from '@/screens/ProfileEditScreen';
import { OrganizationFormScreen } from '@/screens/OrganizationFormScreen';
import { OrganizationScreen } from '@/screens/OrganizationScreen';
import { UserScreen } from '@/screens/UserScreen';
import { OpenInMessengerScreen } from '@/screens/OpenInMessengerScreen';

const TABS: (TabItem & { path: string })[] = [
  { key: 'events', label: 'Старты', icon: 'flag', path: '/' },
  { key: 'registrations', label: 'Заявки', icon: 'ticket', path: '/registrations' },
  { key: 'stats', label: 'Статистика', icon: 'chart', path: '/stats' },
];

const ROOTS = new Set(['/', '/registrations', '/stats', '/profile']);

/** Экраны-формы открываются модально: таб-бар скрыт (как в HIG — модальное окно перекрывает таб-бар). */
const MODAL_PATTERNS = ['/create', '/event/:id/edit', '/org/new', '/org/:id/edit', '/profile/edit'];
const isModal = (path: string) => MODAL_PATTERNS.some((p) => matchPath(p, path));

const THEME = {
  light: { bg: '#F2F2F7', bottomBar: '#F2F2F7' },
  dark: { bg: '#111111', bottomBar: '#111111' },
};

function useTheme() {
  const [scheme, setScheme] = useState(platform.colorScheme);
  useEffect(() => platform.onThemeChange(setScheme), []);
  useEffect(() => {
    document.documentElement.dataset.theme = scheme;
    platform.setTheme(THEME[scheme]);
  }, [scheme]);
}

function useScreenTransition() {
  const location = useLocation();
  const type = useNavigationType();
  return useMemo(() => {
    if (type === 'PUSH') return 'screen--push';
    if (type === 'POP') return location.key === 'default' ? 'screen--fade' : 'screen--pop';
    return 'screen--fade';
  }, [location.key, type]);
}

function Shell() {
  const location = useLocation();
  const navigate = useNavigate();
  const transition = useScreenTransition();
  const me = useMe();
  const isRoot = ROOTS.has(location.pathname);
  const modal = isModal(location.pathname);

  // Раздел таб-бара: корень или последний открытый корень для вложенных экранов
  const lastTab = useRef(0);
  const tabIndex = TABS.findIndex((t) => t.path === location.pathname);
  if (tabIndex >= 0) lastTab.current = tabIndex;
  const active = location.pathname === '/profile' ? -1 : tabIndex >= 0 ? tabIndex : lastTab.current;

  // Системная кнопка «Назад» Telegram/MAX
  useEffect(() => {
    if (isRoot) {
      platform.backButton.hide();
      return undefined;
    }
    platform.backButton.show();
    return platform.backButton.onClick(() => navigate(-1));
  }, [isRoot, navigate]);

  // Подтверждение закрытия на формах
  useEffect(() => {
    platform.setClosingConfirmation(modal);
  }, [modal]);

  if (me.isError) {
    return (
      <div className="screen screen--fade">
        <div className="center-screen">
          <ErrorState error={me.error} onRetry={() => void me.refetch()} />
        </div>
      </div>
    );
  }
  if (!me.data) {
    return (
      <div className="center-screen" aria-busy="true">
        <Logo height={58} className="splash-logo" title="e-Champs загружается" />
      </div>
    );
  }

  return (
    <>
      <ScreenTransitionContext.Provider value={transition}>
        <Routes location={location} key={location.key}>
          <Route path="/" element={<FeedScreen />} />
          <Route path="/registrations" element={<RegistrationsScreen />} />
          <Route path="/stats" element={<StatsScreen />} />
          <Route path="/profile" element={<ProfileScreen />} />
          <Route path="/profile/edit" element={<ProfileEditScreen />} />
          <Route path="/create" element={<EventFormScreen />} />
          <Route path="/event/:id" element={<EventScreen />} />
          <Route path="/event/:id/participants" element={<ParticipantsScreen />} />
          <Route path="/event/:id/stats" element={<EventStatsScreen />} />
          <Route path="/event/:id/edit" element={<EventFormScreen />} />
          <Route path="/org/new" element={<OrganizationFormScreen />} />
          <Route path="/org/:id" element={<OrganizationScreen />} />
          <Route path="/org/:id/edit" element={<OrganizationFormScreen />} />
          <Route path="/user/:id" element={<UserScreen />} />
          <Route path="*" element={<FeedScreen />} />
        </Routes>
      </ScreenTransitionContext.Provider>

      {!modal && (
        <div className="bottom-dock" id="bottom-dock">
          <div id="dock-accessory" />
          <GlassTabBar
            tabs={TABS}
            active={active}
            onSelect={(i) => {
              const path = TABS[i]!.path;
              // Повторное нажатие на раздел с вложенного экрана возвращает к его началу (как в iOS)
              if (location.pathname === path) return;
              platform.haptic.selection();
              navigate(path, { replace: isRoot });
            }}
            onPlus={() => navigate('/create')}
            onAvatar={() => location.pathname !== '/profile' && navigate('/profile', { replace: isRoot })}
            avatarActive={location.pathname === '/profile'}
            user={me.data.user}
          />
        </div>
      )}
    </>
  );
}

/** Начальный стек экранов: по ссылке на мероприятие сразу открываем его поверх ленты. */
function initialEntries(): string[] {
  const p = platform.startParam;
  if (p && /^evt_[0-9a-z]+$/i.test(p)) return ['/', `/event/${p}`];
  return ['/'];
}

export function App() {
  useTheme();
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { retry: 1, refetchOnWindowFocus: true, staleTime: 15_000 },
          mutations: { retry: 0 },
        },
      }),
  );

  if (needsPlatformSession) return <OpenInMessengerScreen />;

  return (
    <QueryClientProvider client={client}>
      <ToastProvider>
        <MemoryRouter initialEntries={initialEntries()} initialIndex={initialEntries().length - 1}>
          <div className="app">
            <Shell />
          </div>
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>
  );
}
