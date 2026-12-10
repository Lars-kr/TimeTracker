import { useMutation, useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import toast from 'react-hot-toast'
import type { Operations } from '../../../../../shared/contracts'
import { refreshWorkspace, workspaceKey } from '../../../core/queries/queryClient'
import { resolveDateRange, type PeriodSelection } from '../../../shared/dateRange'
import { useStartup } from '../../Settings/hooks/useStartup'

export function useSessions() {
  const { data: startup } = useStartup()
  return useQuery({
    queryKey: [...workspaceKey, 'sessions'],
    queryFn: () => window.timeTracker.invoke('sessions', undefined),
    enabled: startup?.connected === true,
  })
}

export function useSessionSearch(selection: PeriodSelection) {
  let range: ReturnType<typeof resolveDateRange> | undefined
  try {
    range = resolveDateRange(selection)
  } catch {
    /* Display invalidRange without making a request. */
  }
  const from = range?.start.toISOString(),
    to = range?.end.toISOString()
  const query = useQuery({
    queryKey: [...workspaceKey, 'sessions', 'range', from, to],
    queryFn: () => window.timeTracker.invoke('searchSessions', { from: from!, to: to! }),
    enabled: !!range,
  })
  return { ...query, range, error: range ? query.error : new Error('invalidRange') }
}

export function useCorrectSession() {
  const { t } = useTranslation()
  return useMutation({
    mutationFn: (input: Operations['correctSession']['input']) =>
      window.timeTracker.invoke('correctSession', input),
    onSuccess: () => {
      void refreshWorkspace()
      toast.success(t('correctionSaved'))
    },
  })
}

export function useToggleProject() {
  return useMutation({
    mutationFn: (input: Operations['toggleProject']['input']) =>
      window.timeTracker.invoke('toggleProject', input),
    onSuccess: () => {
      void refreshWorkspace()
    },
  })
}

export function useDeleteSession() {
  const { t } = useTranslation()
  return useMutation({
    mutationFn: (id: string) => window.timeTracker.invoke('deleteSession', { id }),
    onSuccess: () => {
      void refreshWorkspace()
      toast.success(t('sessionDeleted'))
    },
  })
}
