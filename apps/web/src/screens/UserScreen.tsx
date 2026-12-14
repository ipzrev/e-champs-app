import { useNavigate, useParams } from 'react-router';
import { useUser } from '@/hooks/queries';
import { fullName, plural } from '@/lib/format';
import { Screen } from '@/components/Screen';
import { Avatar, ErrorState, Row, Section, Skeleton } from '@/components/ui';

/** Публичный профиль спортсмена или организатора. */
export function UserScreen() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const profile = useUser(id);

  if (profile.isError) {
    return (
      <Screen title="Профиль" back largeTitle={false}>
        <ErrorState error={profile.error} onRetry={() => void profile.refetch()} />
      </Screen>
    );
  }
  if (!profile.data) {
    return (
      <Screen title="Профиль" back largeTitle={false}>
        <div className="profile-head">
          <Skeleton width={96} height={96} radius={48} />
        </div>
      </Screen>
    );
  }
  const { user, organizations, startsCount } = profile.data;
  return (
    <Screen title={fullName(user)} back largeTitle={false}>
      <div className="profile-head">
        <Avatar user={user} size={96} />
        <div className="profile-head__name">{fullName(user)}</div>
        <div className="profile-head__meta">
          {[user.city, user.sport].filter(Boolean).join(' · ')}
        </div>
      </div>
      <Section title="Спортсмен">
        <div className="list">
          <Row icon="flag" title="Стартов" value={`${startsCount} ${plural(startsCount, ['заявка', 'заявки', 'заявок'])}`} />
          {user.club && <Row icon="users" title="Клуб" value={user.club} />}
          {user.bio && <Row icon="info" title={user.bio} />}
        </div>
      </Section>
      {organizations.length > 0 && (
        <Section title="Организатор">
          <div className="list">
            {organizations.map((o) => (
              <button type="button" className="row" key={o.id} onClick={() => navigate(`/org/${o.id}`)}>
                <Avatar user={{ name: o.name, logoUrl: o.logoUrl }} size={40} square />
                <span className="row__main">
                  <span className="row__title" style={{ display: 'block' }}>
                    {o.name}
                  </span>
                  {o.city && (
                    <span className="row__sub" style={{ display: 'block' }}>
                      {o.city}
                    </span>
                  )}
                </span>
              </button>
            ))}
          </div>
        </Section>
      )}
    </Screen>
  );
}
