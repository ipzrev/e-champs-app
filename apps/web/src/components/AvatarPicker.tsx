import { useRef, useState } from 'react';
import { LOGO_LIMITS, type UserProfile } from '@echamps/shared';
import { api } from '@/api';
import { useUpdateProfile } from '@/hooks/queries';
import { Avatar } from './ui';
import { Icon } from './Icon';
import { ImageCropper } from './ImageCropper';
import { useToast } from './Toast';

/** Аватар, по нажатию на который можно поставить своё фото профиля. */
export function AvatarPicker({ user, size = 96 }: { user: UserProfile; size?: number }) {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const save = useUpdateProfile();
  const toast = useToast();

  const upload = async (blob: Blob) => {
    setFile(null);
    setBusy(true);
    try {
      const photoUrl = await api.uploadAvatar(blob);
      await save.mutateAsync({
        firstName: user.firstName,
        lastName: user.lastName,
        city: user.city,
        sport: user.sport,
        club: user.club,
        bio: user.bio,
        photoUrl,
      });
      toast.show('Фото профиля обновлено', 'success');
    } catch (err) {
      toast.error(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button
        type="button"
        className="avatar-edit"
        aria-label="Изменить фото профиля"
        aria-busy={busy || undefined}
        onClick={() => input.current?.click()}
      >
        <Avatar user={user} size={size} />
        <span className="avatar-edit__badge" aria-hidden="true">
          {busy ? <span className="btn__spinner" /> : <Icon name="camera" size={16} />}
        </span>
      </button>
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) setFile(f);
        }}
      />
      {file && (
        <ImageCropper
          file={file}
          outWidth={LOGO_LIMITS.size}
          outHeight={LOGO_LIMITS.size}
          round
          title="Фото профиля"
          hint="Перетащите и масштабируйте — всё внутри круга попадёт на фото"
          onCancel={() => setFile(null)}
          onDone={upload}
        />
      )}
    </>
  );
}
