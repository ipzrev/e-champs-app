import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { api, isDemo } from '@/api';
import { useMe } from '@/hooks/queries';
import { fullName } from '@/lib/format';
import { Screen } from '@/components/Screen';
import { Sheet } from '@/components/Sheet';
import { Avatar, Button, Row, Section } from '@/components/ui';
import { AvatarPicker } from '@/components/AvatarPicker';
import { useToast } from '@/components/Toast';

const PLATFORM_NAME = { telegram: 'Telegram', max: 'MAX', web: 'Браузер' } as const;

export function ProfileScreen() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const toast = useToast();
  const me = useMe();
  const [resetOpen, setResetOpen] = useState(false);
  const [resetting, setResetting] = useState(false);
  if (!me.data) return null;
  const { user, organizations, stats } = me.data;

  const reset = async () => {
    setResetting(true);
    await api.reset?.();
    qc.clear();
    setResetting(false);
    setResetOpen(false);
    toast.show('Демо-данные восстановлены', 'success');
    navigate('/', { replace: true });
  };

  return (
    <Screen title="Профиль" largeTitle={false}>
      <div className="profile-head">
        <AvatarPicker user={user} />
        <div className="profile-head__name">{fullName(user)}</div>
        <div className="profile-head__meta">
          {[user.username && `@${user.username}`, user.city, user.sport].filter(Boolean).join(' · ') || 'Расскажите о себе в профиле'}
        </div>
        <div className="profile-head__actions">
          <Button variant="tinted" size="md" icon="edit" onClick={() => navigate('/profile/edit')}>
            Редактировать
          </Button>
        </div>
      </div>

      <div className="card counters">
        <button type="button" onClick={() => navigate('/registrations')}>
          <b>{stats.registrations}</b>
          <span>заявок</span>
        </button>
        <button type="button" onClick={() => navigate('/registrations')}>
          <b>{stats.upcoming}</b>
          <span>впереди</span>
        </button>
        <div>
          <b>{stats.favorites}</b>
          <span>в избранном</span>
        </div>
      </div>

      <Section title="Спортсмен">
        <div className="list">
          <Row icon="flag" title="Вид спорта" value={user.sport ?? '—'} />
          <Row icon="users" title="Клуб" value={user.club ?? '—'} />
          {user.bio && <Row icon="info" title={user.bio} />}
        </div>
      </Section>

      <Section title="Организатор" footer="От имени организации публикуются мероприятия, принимаются взносы и ведётся статистика.">
        <div className="list">
          {organizations.map((o) => (
            <button type="button" className="row" key={o.id} onClick={() => navigate(`/org/${o.id}`)}>
              <Avatar user={{ name: o.name, logoUrl: o.logoUrl }} size={40} square />
              <span className="row__main">
                <span className="row__title" style={{ display: 'block' }}>
                  {o.name}
                </span>
                <span className="row__sub" style={{ display: 'block' }}>
                  {o.myRole === 'owner' ? 'Владелец' : 'Администратор'} · мероприятий: {o.eventsCount}
                </span>
              </span>
            </button>
          ))}
          <Row icon="plus" title="Создать организацию" onClick={() => navigate('/org/new')} />
        </div>
      </Section>

      <Section title="Приложение">
        <div className="list">
          <Row icon="info" iconPlain title="Платформа" value={PLATFORM_NAME[me.data.platform]} />
          <Row icon="sparkle" iconPlain title="Режим" value={isDemo ? 'Демо' : 'Сервер'} />
          {isDemo && <Row icon="refresh" iconPlain title="Сбросить демо-данные" onClick={() => setResetOpen(true)} />}
        </div>
      </Section>

      <Sheet open={resetOpen} onClose={() => setResetOpen(false)} title="Сбросить демо-данные?" labelledBy="reset-title">
        <p className="sheet__text">Все созданные вами мероприятия, организации и заявки на этом устройстве будут удалены.</p>
        <div className="sheet__actions">
          <Button block variant="danger" loading={resetting} onClick={() => void reset()}>
            Сбросить
          </Button>
          <Button block variant="secondary" onClick={() => setResetOpen(false)}>
            Отмена
          </Button>
        </div>
      </Sheet>
    </Screen>
  );
}
