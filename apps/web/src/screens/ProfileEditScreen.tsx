import { useState } from 'react';
import { useNavigate } from 'react-router';
import { profileUpdateSchema, SPORTS } from '@echamps/shared';
import { useMe, useUpdateProfile } from '@/hooks/queries';
import { Screen } from '@/components/Screen';
import { SelectField, TextArea, TextField } from '@/components/fields';
import { Button, Section } from '@/components/ui';
import { AvatarPicker } from '@/components/AvatarPicker';
import { useToast } from '@/components/Toast';

export function ProfileEditScreen() {
  const me = useMe();
  if (!me.data) return null;
  return <ProfileForm initial={me.data.user} />;
}

function ProfileForm({ initial }: { initial: NonNullable<ReturnType<typeof useMe>['data']>['user'] }) {
  const navigate = useNavigate();
  const toast = useToast();
  const save = useUpdateProfile();
  const [form, setForm] = useState({
    firstName: initial.firstName,
    lastName: initial.lastName ?? '',
    city: initial.city ?? '',
    sport: initial.sport ?? '',
    club: initial.club ?? '',
    bio: initial.bio ?? '',
  });
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = () => {
    const parsed = profileUpdateSchema.safeParse(form);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Проверьте данные');
      return;
    }
    save.mutate(form, {
      onSuccess: () => {
        toast.show('Профиль сохранён', 'success');
        navigate(-1);
      },
      onError: (e) => toast.error(e),
    });
  };

  return (
    <Screen title="Профиль" back noTabbar>
      <div className="profile-head">
        <AvatarPicker user={initial} size={96} />
        <p className="caption" style={{ marginTop: 16 }}>
          Нажмите на фото, чтобы заменить его
        </p>
      </div>
      <Section title="Личные данные">
        <div className="list">
          <TextField label="Имя" value={form.firstName} onChange={set('firstName')} error={error} maxLength={64} autoComplete="given-name" />
          <TextField label="Фамилия" value={form.lastName} onChange={set('lastName')} maxLength={64} autoComplete="family-name" />
          <TextField label="Город" value={form.city} onChange={set('city')} maxLength={80} autoComplete="address-level2" />
        </div>
      </Section>
      <Section title="Спорт" footer="Эти данные видят организаторы и другие участники.">
        <div className="list">
          <SelectField
            label="Основной вид спорта"
            value={form.sport}
            onChange={(v) => set('sport')({ target: { value: v } })}
            options={[{ value: '', label: 'Не выбран' }, ...SPORTS.map((s) => ({ value: s, label: s }))]}
          />
          <TextField label="Клуб или команда" value={form.club} onChange={set('club')} maxLength={120} />
          <TextArea label="О себе" value={form.bio} onChange={set('bio')} maxLength={500} placeholder="Лучшие результаты, цели на сезон" />
        </div>
      </Section>
      <div className="form-dock">
        <Button block loading={save.isPending} onClick={submit}>
          Сохранить
        </Button>
      </div>
    </Screen>
  );
}
