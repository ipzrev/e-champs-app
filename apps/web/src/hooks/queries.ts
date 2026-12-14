import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import type {
  EventCreateInput,
  EventListQuery,
  EventSummary,
  EventUpdateInput,
  OrganizationCreateInput,
  ProfileUpdateInput,
} from '@echamps/shared';
import { api } from '@/api';

export const qk = {
  me: ['me'] as const,
  events: (q: EventListQuery) => ['events', q] as const,
  event: (id: string) => ['event', id] as const,
  comments: (id: string) => ['comments', id] as const,
  participants: (id: string) => ['participants', id] as const,
  eventStats: (id: string) => ['eventStats', id] as const,
  registrations: ['registrations'] as const,
  org: (id: string) => ['org', id] as const,
  orgStats: (id: string) => ['orgStats', id] as const,
  user: (id: string) => ['user', id] as const,
};

/** После изменений заявки/оплаты обновляем всё, что от них зависит. */
export function invalidateEventData(qc: QueryClient, eventId?: string) {
  void qc.invalidateQueries({ queryKey: ['events'] });
  void qc.invalidateQueries({ queryKey: qk.registrations });
  void qc.invalidateQueries({ queryKey: qk.me });
  void qc.invalidateQueries({ queryKey: ['orgStats'] });
  if (eventId) {
    void qc.invalidateQueries({ queryKey: qk.event(eventId) });
    void qc.invalidateQueries({ queryKey: qk.participants(eventId) });
    void qc.invalidateQueries({ queryKey: qk.eventStats(eventId) });
  } else {
    void qc.invalidateQueries({ queryKey: ['event'] });
    void qc.invalidateQueries({ queryKey: ['eventStats'] });
  }
}

export const useMe = () => useQuery({ queryKey: qk.me, queryFn: api.me, staleTime: 60_000 });

export const useEvents = (q: EventListQuery) =>
  useQuery({ queryKey: qk.events(q), queryFn: () => api.events(q), placeholderData: (prev) => prev });

export const useEvent = (id: string) =>
  useQuery({ queryKey: qk.event(id), queryFn: () => api.event(id), enabled: Boolean(id) });

export const useComments = (id: string) =>
  useQuery({ queryKey: qk.comments(id), queryFn: () => api.comments(id), enabled: Boolean(id) });

export const useParticipants = (id: string) =>
  useQuery({ queryKey: qk.participants(id), queryFn: () => api.participants(id), enabled: Boolean(id) });

export const useEventStats = (id: string) =>
  useQuery({ queryKey: qk.eventStats(id), queryFn: () => api.eventStats(id), enabled: Boolean(id) });

export const useRegistrations = () => useQuery({ queryKey: qk.registrations, queryFn: api.registrations });

export const useOrganization = (id: string) =>
  useQuery({ queryKey: qk.org(id), queryFn: () => api.organization(id), enabled: Boolean(id) });

export const useOrganizationStats = (id: string | null) =>
  useQuery({ queryKey: qk.orgStats(id ?? ''), queryFn: () => api.organizationStats(id!), enabled: Boolean(id) });

export const useUser = (id: string) =>
  useQuery({ queryKey: qk.user(id), queryFn: () => api.user(id), enabled: Boolean(id) });

/** Избранное с оптимистичным обновлением во всех списках. */
export function useToggleFavorite() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, on }: { id: string; on: boolean }) => api.setFavorite(id, on),
    onMutate: async ({ id, on }) => {
      await qc.cancelQueries({ queryKey: ['events'] });
      const patch = <T extends EventSummary>(e: T): T => (e.id === id ? { ...e, isFavorite: on } : e);
      qc.setQueriesData<EventSummary[]>({ queryKey: ['events'] }, (list) => list?.map(patch));
      qc.setQueryData(qk.event(id), (e: EventSummary | undefined) => (e ? patch(e) : e));
    },
    onSettled: (_d, _e, { id }) => {
      void qc.invalidateQueries({ queryKey: ['events'] });
      void qc.invalidateQueries({ queryKey: qk.event(id) });
      void qc.invalidateQueries({ queryKey: qk.me });
    },
  });
}

export function useRegister() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (eventId: string) => api.register(eventId),
    onSuccess: (reg) => invalidateEventData(qc, reg.event.id),
  });
}

export function useCancelRegistration() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.cancelRegistration(id),
    onSuccess: (reg) => invalidateEventData(qc, reg.event.id),
  });
}

export function useAddComment(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (text: string) => api.addComment(eventId, text),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.comments(eventId) });
      void qc.invalidateQueries({ queryKey: qk.event(eventId) });
    },
  });
}

export function useDeleteComment(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.deleteComment(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.comments(eventId) });
      void qc.invalidateQueries({ queryKey: qk.event(eventId) });
    },
  });
}

export function useCreateEvent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: EventCreateInput) => api.createEvent(input),
    onSuccess: () => invalidateEventData(qc),
  });
}

export function useUpdateEvent(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: EventUpdateInput) => api.updateEvent(id, input),
    onSuccess: (e) => {
      qc.setQueryData(qk.event(id), e);
      invalidateEventData(qc, id);
    },
  });
}

export function useUploadDocument(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ file, title }: { file: File; title: string }) => api.uploadDocument(eventId, file, title),
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.event(eventId) }),
  });
}

export function useDeleteDocument(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.deleteDocument(id),
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.event(eventId) }),
  });
}

export function useCreateOrganization() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: OrganizationCreateInput) => api.createOrganization(input),
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.me }),
  });
}

export function useUpdateOrganization(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: OrganizationCreateInput) => api.updateOrganization(id, input),
    onSuccess: (o) => {
      qc.setQueryData(qk.org(id), o);
      void qc.invalidateQueries({ queryKey: qk.me });
      void qc.invalidateQueries({ queryKey: ['events'] });
    },
  });
}

export function useUpdateProfile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: ProfileUpdateInput) => api.updateProfile(input),
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.me }),
  });
}
