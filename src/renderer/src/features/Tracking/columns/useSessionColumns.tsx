import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import type { TimeSession } from '../../../../../shared/contracts'
import type { DataTableColumn } from '../../../shared/components/DataTable'
import { formatDateTime } from '../../../shared/format'

export function useSessionColumns(): DataTableColumn<TimeSession>[] {
  const { t, i18n } = useTranslation()

  return useMemo(
    () => [
      {
        key: 'project',
        header: t('project'),
        render: (session) => session.projectName,
        sortValue: (session) => session.projectName,
      },
      {
        key: 'subProject',
        header: t('subProject'),
        render: (session) => session.subProjectName ?? '—',
        sortValue: (session) => session.subProjectName ?? '',
      },
      {
        key: 'started',
        header: t('started'),
        render: (session) => formatDateTime(session.startedAt, i18n.language),
        sortValue: (session) => Date.parse(session.startedAt),
      },
      {
        key: 'ended',
        header: t('ended'),
        render: (session) =>
          session.endedAt ? formatDateTime(session.endedAt, i18n.language) : '—',
        sortValue: (session) =>
          session.endedAt ? Date.parse(session.endedAt) : Number.MAX_SAFE_INTEGER,
      },
      {
        key: 'status',
        header: t('status'),
        width: '150px',
        render: (session) => <span className={'badge ' + session.status}>{t(session.status)}</span>,
        sortValue: (session) => t(session.status),
      },
    ],
    [t, i18n.language],
  )
}
