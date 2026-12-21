import { useEffect, useState, type ReactNode } from 'react'
import { Typography, Tag } from 'antd'
import { AgGridReact } from 'ag-grid-react'
import type { ColDef, GetRowIdParams, GridOptions, RowClickedEvent } from 'ag-grid-community'
import 'ag-grid-community/styles/ag-grid.css'
import 'ag-grid-community/styles/ag-theme-quartz.css'
import { useLocation } from 'react-router-dom'
import { priorityLabel, riskLevelLabel, todoStatusLabel } from '../utils'

const { Text } = Typography

const PAGE_META: { path: string; index: string; en: string }[] = [
  { path: '/dashboard', index: '01', en: 'Overview · Daily Briefing' },
  { path: '/opportunities/normal', index: '03', en: 'Pipeline · Standard Deals' },
  { path: '/opportunities', index: '02', en: 'Pipeline · Key Deals' },
  { path: '/review', index: '04', en: 'Pipeline · Review Queue' },
  { path: '/todos', index: '05', en: 'Engage · Action Center' },
  { path: '/risk', index: '06', en: 'Engage · Risk Radar' },
  { path: '/rules', index: '07', en: 'Configure · Rule Engine' },
  { path: '/reports', index: '08', en: 'Engage · Weekly & Archive' },
  { path: '/ai-reports', index: '09', en: 'Engage · AI Intelligence' },
  { path: '/products', index: '10', en: 'Configure · Product Catalog' },
  { path: '/custom-fields', index: '11', en: 'Configure · Custom Schema' },
  { path: '/operation-logs', index: '12', en: 'System · Audit Trail' },
  { path: '/users', index: '13', en: 'System · Team & Access' },
  { path: '/settings', index: '14', en: 'System · Preferences' },
]

function usePageMeta() {
  const { pathname } = useLocation()
  let matched = PAGE_META[0]
  let matchedLen = -1
  for (const meta of PAGE_META) {
    if ((pathname === meta.path || pathname.startsWith(`${meta.path}/`)) && meta.path.length > matchedLen) {
      matched = meta
      matchedLen = meta.path.length
    }
  }
  return matched
}

export function PageHeader({
  title,
  description,
  extra,
}: {
  title: string
  description?: ReactNode
  extra?: ReactNode
}) {
  const meta = usePageMeta()
  return (
    <div className="page-header">
      <div className="page-header-main">
        <div className="page-eyebrow">
          <span className="page-eyebrow-index">{meta.index}</span>
          <span className="page-eyebrow-rule" />
          <span>{meta.en}</span>
        </div>
        <h2>{title}</h2>
        {description ? <div className="page-header-desc">{description}</div> : null}
      </div>
      {extra ? <div className="page-header-extra">{extra}</div> : null}
    </div>
  )
}

const ACCENT_MAP: Record<string, string> = {
  '#1677ff': '#d24a20',
  '#52c41a': '#2e6b4f',
  '#fa8c16': '#b9791a',
  '#ff4d4f': '#b93a2a',
  '#722ed1': '#5b4a7a',
  '#13c2c2': '#2f6f78',
  '#eb2f96': '#a8456b',
  '#8c8c8c': '#8a8477',
}

function normalizeAccent(color?: string) {
  if (!color) return 'var(--accent)'
  return ACCENT_MAP[color.toLowerCase()] || color
}

function parseNumeric(value: ReactNode): { target: number; digits: number; comma: boolean } | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return { target: value, digits: 0, comma: false }
  }
  if (typeof value === 'string') {
    const trimmed = value.trim()
    if (/^-?[\d,]+(?:\.\d+)?$/.test(trimmed)) {
      const digits = trimmed.includes('.') ? trimmed.split('.')[1].length : 0
      return { target: Number(trimmed.replace(/,/g, '')), digits, comma: trimmed.includes(',') }
    }
  }
  return null
}

function useCountUp(value: ReactNode): ReactNode {
  const [display, setDisplay] = useState<ReactNode>(value)
  const numeric = parseNumeric(value)

  useEffect(() => {
    if (!numeric) {
      setDisplay(value)
      return
    }
    if (typeof window === 'undefined' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setDisplay(value)
      return
    }
    let raf = 0
    const start = performance.now()
    const duration = 900
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / duration)
      if (p >= 1) {
        setDisplay(value)
        return
      }
      const eased = 1 - Math.pow(1 - p, 3)
      const current = numeric.target * eased
      if (numeric.digits > 0) {
        setDisplay(
          numeric.comma
            ? current.toLocaleString('zh-CN', {
                minimumFractionDigits: numeric.digits,
                maximumFractionDigits: numeric.digits,
              })
            : current.toFixed(numeric.digits)
        )
      } else {
        setDisplay(Math.round(current).toLocaleString('zh-CN'))
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value])

  return display
}

export function MetricCard({
  title,
  value,
  suffix,
  hint,
  icon,
  color,
}: {
  title: ReactNode
  value: ReactNode
  suffix?: ReactNode
  hint?: ReactNode
  icon?: ReactNode
  color?: string
}) {
  const accent = normalizeAccent(color)
  const display = useCountUp(value)
  return (
    <div className="metric-card" style={{ ['--card-accent' as string]: accent }}>
      <div className="metric-top">
        <div className="metric-title">{title}</div>
        {icon ? <span className="metric-icon">{icon}</span> : null}
      </div>
      <div className="metric-value">
        <span>{display}</span>
        {suffix ? <span className="metric-suffix">{suffix}</span> : null}
      </div>
      {hint ? <div className="metric-hint">{hint}</div> : null}
    </div>
  )
}

export function DataGrid<T extends Record<string, any> = any>({
  rowData,
  columnDefs,
  loading,
  height = 520,
  onRowClicked,
  getRowId,
  defaultColDef,
  gridOptions,
}: {
  rowData: T[]
  columnDefs: ColDef<T>[]
  loading?: boolean
  height?: number | string
  onRowClicked?: (event: RowClickedEvent<T>) => void
  getRowId?: (params: GetRowIdParams<T>) => string
  defaultColDef?: ColDef<T>
  gridOptions?: GridOptions<T> | Record<string, any>
}) {
  return (
    <div className="ag-theme-quartz ag-grid-wrap" style={{ height }}>
      <AgGridReact<T>
        rowData={rowData}
        columnDefs={columnDefs}
        loading={loading}
        animateRows
        suppressCellFocus
        getRowId={getRowId}
        onRowClicked={onRowClicked}
        localeText={{ noRowsToShow: '暂无数据' }}
        defaultColDef={{
          resizable: true,
          sortable: true,
          filter: false,
          minWidth: 110,
          flex: 1,
          suppressHeaderMenuButton: true,
          wrapHeaderText: false,
          autoHeaderHeight: false,
          ...defaultColDef,
        }}
        {...gridOptions}
      />
    </div>
  )
}

const tagColors: Record<string, Record<string, string>> = {
  level: {
    S: 'red',
    A: 'orange',
    B: 'green',
    C: 'blue',
    公司级: 'purple',
    事业部级: 'cyan',
    大区级: 'magenta',
    其它: 'default',
  },
  review: { pending: 'default', selected: 'blue', approved: 'green', rejected: 'red' },
  risk: { high: 'red', medium: 'orange', low: 'green', urgent: 'red' },
  priority: { urgent: 'red', high: 'orange', medium: 'blue', low: 'default' },
  todo: { pending: 'default', in_progress: 'processing', completed: 'success', cancelled: 'default' },
  batch: { completed: 'green', processing: 'processing', pending: 'default', cancelled: 'default', failed: 'red' },
  ai: { completed: 'green', generating: 'processing', failed: 'red', pending: 'default' },
  projectRisk: { 高: 'red', 中: 'orange', 低: 'green', 无: 'default' },
}

export function StatusTag({ type, value }: { type: string; value?: string | number | null }) {
  const raw = value === null || value === undefined ? '' : String(value)
  if (!raw) return <span>-</span>
  let label = raw
  let color = tagColors[type]?.[raw] || 'default'
  if (type === 'review')
    label =
      raw === 'pending'
        ? '待复核'
        : raw === 'selected'
          ? '已选中'
          : raw === 'approved'
            ? '已通过'
            : raw === 'rejected'
              ? '已淘汰'
              : raw
  else if (type === 'risk') label = riskLevelLabel(raw)
  else if (type === 'priority') label = priorityLabel(raw)
  else if (type === 'todo') label = todoStatusLabel(raw)
  else if (type === 'batch')
    label =
      raw === 'completed'
        ? '已完成'
        : raw === 'cancelled'
          ? '已取消'
          : raw === 'processing'
            ? '处理中'
            : raw
  else if (type === 'ai')
    label =
      raw === 'completed' ? '已完成' : raw === 'generating' ? '生成中' : raw === 'failed' ? '失败' : raw
  else if (type === 'level') {
    const map: Record<string, string> = { S: 'S·公司级', A: 'A·事业部级', B: 'B·大区级', C: 'C·其它' }
    label = map[raw] || raw
  }
  return <Tag color={color}>{label}</Tag>
}

export function FieldLabel({ children }: { children: ReactNode }) {
  return (
    <Text type="secondary" style={{ fontSize: 12 }}>
      {children}
    </Text>
  )
}
