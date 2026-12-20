import { Typography, Tag } from 'antd'
import { AgGridReact } from 'ag-grid-react'
import type { ColDef, GetRowIdParams, GridOptions, RowClickedEvent } from 'ag-grid-community'
import 'ag-grid-community/styles/ag-grid.css'
import 'ag-grid-community/styles/ag-theme-quartz.css'
import type { ReactNode } from 'react'
import { priorityLabel, riskLevelLabel, todoStatusLabel } from '../utils'

const { Text } = Typography

export function PageHeader({
  title,
  description,
  extra,
}: {
  title: string
  description?: ReactNode
  extra?: ReactNode
}) {
  return (
    <div className="page-header">
      <div>
        <h2>{title}</h2>
        {description ? <div className="page-header-desc">{description}</div> : null}
      </div>
      {extra ? <div>{extra}</div> : null}
    </div>
  )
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
  return (
    <div className="metric-card ant-card ant-card-bordered ant-card-small" style={{ padding: 16 }}>
      <div className="metric-title">
        {icon ? <span style={{ color: color || '#1677ff' }}>{icon}</span> : null}
        {title}
      </div>
      <div className="metric-value" style={{ color: color || undefined }}>
        {value}
        {suffix ? <span style={{ fontSize: 13, fontWeight: 400, marginLeft: 4, color: '#8c8c8c' }}>{suffix}</span> : null}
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
  if (type === 'review') label = raw === 'pending' ? '待复核' : raw === 'selected' ? '已选中' : raw === 'approved' ? '已通过' : raw === 'rejected' ? '已淘汰' : raw
  else if (type === 'risk') label = riskLevelLabel(raw)
  else if (type === 'priority') label = priorityLabel(raw)
  else if (type === 'todo') label = todoStatusLabel(raw)
  else if (type === 'batch') label = raw === 'completed' ? '已完成' : raw === 'cancelled' ? '已取消' : raw === 'processing' ? '处理中' : raw
  else if (type === 'ai') label = raw === 'completed' ? '已完成' : raw === 'generating' ? '生成中' : raw === 'failed' ? '失败' : raw
  else if (type === 'level') {
    const map: Record<string, string> = { S: 'S·公司级', A: 'A·事业部级', B: 'B·大区级', C: 'C·其它' }
    label = map[raw] || raw
  }
  return <Tag color={color}>{label}</Tag>
}

export function FieldLabel({ children }: { children: ReactNode }) {
  return <Text type="secondary" style={{ fontSize: 12 }}>{children}</Text>
}
