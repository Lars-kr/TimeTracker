import { lazy, Suspense, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ChartNoAxesCombined } from 'lucide-react'
import { PeriodFilter } from '../../../shared/components/PeriodFilter'
import { formatDateRange, initialPeriodSelection } from '../../../shared/dateRange'
import { ModalOverlay } from '../../../shared/components/ModalOverlay'
import { DataTable } from '../../../shared/components/DataTable'
import { errorCode } from '../../../shared/errorCode'
import { useReport } from '../hooks/useReport'
import { useReportColumns } from '../columns/useReportColumns'
import { ReportSubProjects } from '../components/ReportSubProjects'

const ReportCharts = lazy(() => import('../components/ReportCharts'))

export function ReportsPage() {
  const { t, i18n } = useTranslation()
  const [selection, setSelection] = useState(initialPeriodSelection)
  const { data: report, error, range, isPlaceholderData } = useReport(selection)
  const rangeLabel = range ? formatDateRange(range, i18n.language) : ''
  const [chartsOpen, setChartsOpen] = useState(false)
  const [expanded, setExpanded] = useState<Set<string>>(new Set())
  const totalMinutes = report?.rows.reduce((sum, row) => sum + row.minutes, 0) ?? 0
  const columns = useReportColumns(totalMinutes)

  function toggleProject(projectId: string) {
    setExpanded((current) => {
      const next = new Set(current)
      if (next.has(projectId)) next.delete(projectId)
      else next.add(projectId)
      return next
    })
  }

  return (
    <>
      <DataTable
        mode="readOnly"
        title={t('reports')}
        rows={report?.rows ?? []}
        columns={columns}
        getRowId={(row) => row.projectId}
        expansion={{
          isExpanded: (row) => expanded.has(row.projectId),
          onToggle: (row) => toggleProject(row.projectId),
          render: (row) => (
            <ReportSubProjects
              rows={
                report?.subProjectRows.filter((child) => child.projectId === row.projectId) ?? []
              }
            />
          ),
        }}
        description={!error ? rangeLabel : undefined}
        emptyMessage={t('emptyReport')}
        loading={!report && !error}
        error={
          error
            ? t('errors.' + errorCode(error), { defaultValue: t('errors.requestFailed') })
            : undefined
        }
        notice={
          report && report.unresolvedSessions > 0 ? (
            <p className="notice">{t('unresolvedReport')}</p>
          ) : undefined
        }
        toolbar={
          <PeriodFilter
            value={selection}
            onChange={setSelection}
            trailing={
              <button
                type="button"
                className="icon-button report-graph-button"
                aria-label={t('viewCharts')}
                title={t('viewCharts')}
                aria-haspopup="dialog"
                aria-expanded={chartsOpen}
                disabled={!report || !!error}
                onClick={() => setChartsOpen(true)}
              >
                <ChartNoAxesCombined size={21} />
              </button>
            }
          />
        }
      />

      <ModalOverlay
        open={chartsOpen}
        title={t('reportCharts')}
        size="wide"
        className="report-charts-modal"
        onClose={() => setChartsOpen(false)}
      >
        {chartsOpen && (
          <Suspense
            fallback={
              <p className="muted" role="status">
                {t('loading')}
              </p>
            }
          >
            <ReportCharts
              report={report}
              rangeLabel={rangeLabel}
              unit={range?.unit ?? 'hour'}
              selection={selection}
              onSelectionChange={setSelection}
              loading={!report && !error}
              updating={isPlaceholderData}
              error={error}
            />
          </Suspense>
        )}
      </ModalOverlay>
    </>
  )
}
