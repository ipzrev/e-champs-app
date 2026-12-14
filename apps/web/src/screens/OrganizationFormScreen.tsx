import { useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { LOGO_LIMITS, organizationCreateSchema, type Organization } from '@echamps/shared';
import { api } from '@/api';
import { useCreateOrganization, useOrganization, useUpdateOrganization } from '@/hooks/queries';
import { Screen } from '@/components/Screen';
import { ImageCropper } from '@/components/ImageCropper';
import { TextArea, TextField } from '@/components/fields';
import { Avatar, Button, Section, Skeleton } from '@/components/ui';
import { useToast } from '@/components/Toast';
import { platform } from '@/platform';

export function OrganizationFormScreen() {
  const { id } = useParams();
  const org = useOrganization(id ?? '');
  if (id && !org.data) {
    return (
      <Screen title="Организация" back noTabbar>
        <Skeleton height={120} radius={22} />
      </Screen>
    );
  }
  return <OrganizationForm org={id ? org.data! : null} />;
}

function OrganizationForm({ org }: { org: Organization | null }) {
  const navigate = useNavigate();
  const toast = useToast();
  const create = useCreateOrganization();
  const update = useUpdateOrganization(org?.id ?? '');
  const fileInput = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [form, setForm] = useState({
    name: org?.name ?? '',
    description: org?.description ?? '',
    city: org?.city ?? '',
    contact: org?.contact ?? '',
    inn: org?.inn ?? '',
    logoUrl: org?.logoUrl ?? null,
  });
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => {
    setForm((f) => ({ ...f, [k]: e.target.value }));
    setErrors((x) => ({ ...x, [k]: '' }));
  };

  const uploadLogo = async (blob: Blob) => {
    setFile(null);
    setUploading(true);
    try {
      const url = await api.uploadLogo(blob);
      setForm((f) => ({ ...f, logoUrl: url }));
    } catch (e) {
      toast.error(e);
    } finally {
      setUploading(false);
    }
  };

  const submit = () => {
    const parsed = organizationCreateSchema.safeParse(form);
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const i of parsed.error.issues) next[String(i.path[0])] ??= i.message;
      setErrors(next);
      platform.haptic.notify('error');
      return;
    }
    const opts = {
      onSuccess: (o: Organization) => {
        toast.show(org ? 'Изменения сохранены' : 'Организация создана', 'success');
        if (org) navigate(-1);
        else navigate(`/org/${o.id}`, { replace: true });
      },
      onError: (e: unknown) => toast.error(e),
    };
    if (org) update.mutate(form, opts);
    else create.mutate(form, opts);
  };

  return (
    <Screen title={org ? 'Организация' : 'Новая организация'} back noTabbar>
      <div className="card card--pad" style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
        <Avatar user={{ name: form.name || 'Организация', logoUrl: form.logoUrl }} size={72} square />
        <div style={{ flex: 1 }}>
          <b>Логотип</b>
          <div className="row__sub">Квадратное изображение, обрежем до {LOGO_LIMITS.size}×{LOGO_LIMITS.size}</div>
          <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
            <Button size="sm" variant="tinted" icon="upload" loading={uploading} onClick={() => fileInput.current?.click()}>
              {form.logoUrl ? 'Заменить' : 'Загрузить'}
            </Button>
            {form.logoUrl && (
              <Button size="sm" variant="secondary" onClick={() => setForm((f) => ({ ...f, logoUrl: null }))}>
                Убрать
              </Button>
            )}
          </div>
        </div>
        <input
          ref={fileInput}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) setFile(f);
          }}
        />
      </div>

      <Section title="Об организации">
        <div className="list">
          <TextField label="Название" placeholder="Клуб, федерация или компания" value={form.name} onChange={set('name')} error={errors.name} maxLength={120} />
          <TextField label="Город" value={form.city} onChange={set('city')} maxLength={80} />
          <TextArea label="Описание" value={form.description} onChange={set('description')} maxLength={2000} placeholder="Чем занимаетесь, какие старты проводите" />
        </div>
      </Section>

      <Section title="Реквизиты и связь" footer="ИНН нужен для подключения приёма платежей. Контакт увидят участники.">
        <div className="list">
          <TextField label="Контакт для участников" placeholder="Телефон, почта или @ник" value={form.contact} onChange={set('contact')} maxLength={200} />
          <TextField label="ИНН" inputMode="numeric" value={form.inn} onChange={set('inn')} error={errors.inn} maxLength={12} />
        </div>
      </Section>

      <div className="form-dock">
        <Button block loading={create.isPending || update.isPending} onClick={submit}>
          {org ? 'Сохранить' : 'Создать организацию'}
        </Button>
      </div>

      {file && (
        <ImageCropper
          file={file}
          outWidth={LOGO_LIMITS.size}
          outHeight={LOGO_LIMITS.size}
          title="Логотип"
          hint="Перетащите и масштабируйте — логотип будет квадратным"
          onCancel={() => setFile(null)}
          onDone={uploadLogo}
        />
      )}
    </Screen>
  );
}
