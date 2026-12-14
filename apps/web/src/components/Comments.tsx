import { useState } from 'react';
import { useNavigate } from 'react-router';
import { COMMENT_MAX_LENGTH } from '@echamps/shared';
import { useAddComment, useComments, useDeleteComment } from '@/hooks/queries';
import { formatRelative, fullName } from '@/lib/format';
import { Icon } from './Icon';
import { Avatar, Skeleton } from './ui';
import { useToast } from './Toast';

export function CommentsSection({ eventId }: { eventId: string }) {
  const navigate = useNavigate();
  const toast = useToast();
  const comments = useComments(eventId);
  const add = useAddComment(eventId);
  const remove = useDeleteComment(eventId);
  const [text, setText] = useState('');
  const [expanded, setExpanded] = useState(false);

  const send = () => {
    const value = text.trim();
    if (!value || add.isPending) return;
    add.mutate(value, { onSuccess: () => setText(''), onError: (e) => toast.error(e) });
  };

  const list = comments.data ?? [];
  const visible = expanded ? list : list.slice(-3);

  return (
    <div className="list">
      {!comments.data ? (
        <div className="comment">
          <Skeleton width={36} height={36} radius={18} />
          <div style={{ flex: 1 }}>
            <Skeleton width="40%" height={14} />
            <div style={{ height: 6 }} />
            <Skeleton width="80%" height={14} />
          </div>
        </div>
      ) : list.length === 0 ? (
        <p className="row__sub" style={{ padding: '14px 16px 4px', margin: 0 }}>
          Задайте вопрос организатору или другим участникам.
        </p>
      ) : (
        <>
          {list.length > visible.length && (
            <button type="button" className="section__link" style={{ padding: '12px 16px 0' }} onClick={() => setExpanded(true)}>
              Показать все ({list.length})
            </button>
          )}
          {visible.map((c) => (
            <div className="comment" key={c.id}>
              <button
                type="button"
                style={{ border: 0, background: 'none', padding: 0 }}
                aria-label={fullName(c.user)}
                onClick={() => navigate(`/user/${c.user.id}`)}
              >
                <Avatar user={c.user} size={36} />
              </button>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="comment__head">
                  <span className="comment__name">{fullName(c.user)}</span>
                  <time className="comment__time" dateTime={c.createdAt}>
                    {formatRelative(c.createdAt)}
                  </time>
                </div>
                <div className="comment__text">{c.text}</div>
              </div>
              {c.canDelete && (
                <button
                  type="button"
                  className="comment__delete"
                  aria-label="Удалить комментарий"
                  onClick={() => remove.mutate(c.id, { onError: (e) => toast.error(e) })}
                >
                  <Icon name="trash" size={16} />
                </button>
              )}
            </div>
          ))}
        </>
      )}
      <div className="composer">
        <label htmlFor={`composer-${eventId}`} className="visually-hidden">
          Комментарий
        </label>
        <textarea
          id={`composer-${eventId}`}
          rows={1}
          placeholder="Комментарий"
          value={text}
          maxLength={COMMENT_MAX_LENGTH}
          onChange={(e) => {
            setText(e.target.value);
            e.target.style.height = 'auto';
            e.target.style.height = `${e.target.scrollHeight}px`;
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              send();
            }
          }}
        />
        <button type="button" className="composer__send" aria-label="Отправить" disabled={!text.trim() || add.isPending} onClick={send}>
          <Icon name="send" size={20} strokeWidth={2.4} />
        </button>
      </div>
    </div>
  );
}
