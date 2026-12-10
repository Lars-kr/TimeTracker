import { useTranslation } from 'react-i18next'
import type { SubProjectReportRow } from '../../../../../shared/contracts'
import { duration } from '../../../shared/format'

export function ReportSubProjects({ rows }: { rows: SubProjectReportRow[] }) {
  const { t } = useTranslation()

  return (
    <div className="report-subprojects">
      {rows.map((row) => (
        <div key={row.subProjectId ?? 'direct'}>
          <span>{row.subProjectName ?? t('noSubProject')}</span>
          <span className="mono">{duration(row.minutes)}</span>
        </div>
      ))}
    </div>
  )
}
