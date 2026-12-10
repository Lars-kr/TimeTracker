import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import type { ReportRow } from '../../../../../shared/contracts'
import type { DataTableColumn } from '../../../shared/components/DataTable'
import { duration } from '../../../shared/format'

export function useReportColumns(totalMinutes: number): DataTableColumn<ReportRow>[] {
  const { t } = useTranslation()

  return useMemo(
    () => [
      {
        key: 'project',
        header: t('project'),
        render: (row) => row.projectName,
        sortValue: (row) => row.projectName,
        footer: t('total'),
      },
      {
        key: 'category',
        header: t('projectCategory'),
        className: 'muted',
        render: (row) => row.category || '—',
        sortValue: (row) => row.category ?? '',
      },
      {
        key: 'duration',
        header: t('duration'),
        width: '180px',
        align: 'right',
        className: 'mono',
        render: (row) => duration(row.minutes),
        sortValue: (row) => row.minutes,
        footer: duration(totalMinutes),
      },
    ],
    [t, totalMinutes],
  )
}
