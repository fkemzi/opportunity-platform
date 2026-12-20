import { useCallback, useEffect, useMemo, useState } from 'react'
import { Button, Card, DatePicker, Select, Space, Table, Tag, message } from 'antd'
import { ReloadOutlined } from '@ant-design/icons'
import type { Dayjs } from 'dayjs'
import { operationLogApi, userApi } from '../api'
import { PageHeader } from '../components/common'
import type { OperationLog, UserInfo } from '../types'
import { fmtDate, getErrorMessage } from '../utils'

const { RangePicker } = DatePicker

const ACTION_OPTIONS = [
  { value: 'create', label: '新增', color: 'green' },
  { value: 'update', label: '修改', color: 'blue' },
  { value: 'delete', label: '删除', color: 'red' },
  { value: 'login', label: '登录', color: 'cyan' },
  { value: 'export', label: '导出', color: 'purple' },
  { value: 'import', label: '导入', color: 'geekblue' },
  { value: 'review', label: '复核', color: 'orange' },
  { value: 'upgrade', label: '升级', color: 'gold' },
]

const TARGET_TYPE_OPTIONS = [
  { value: 'opportunity', label: '商机' },
  { value: 'product', label: '销售品' },
  { value: 'todo', label: '待办' },
  { value: 'user', label: '用户' },
  { value: 'rule', label: '规则' },
  { value: 'import_batch', label: '导入批次' },
  { value: 'risk_scan', label: '风险扫描' },
  { value: 'key_opportunity_archive', label: '周存档' },
]

function actionMeta(action?: string) {
  const found = ACTION_OPTIONS.find((o) => o.value === action)
  return found || { value: action || '', label: action || '-', color: 'default' }
}

export default function OperationLogsPage() {
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(50)
  const [userId, setUserId] = useState<string | undefined>()
  const [action, setAction] = useState<string | undefined>()
  const [targetType, setTargetType] = useState<string | undefined>()
  const [range, setRange] = useState<[Dayjs, Dayjs] | null>(null)
  const [list, setList] = useState<OperationLog[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)
  const [users, setUsers] = useState<UserInfo[]>([])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await operationLogApi.list({
        page,
        pageSize,
        userId: userId || undefined,
        action: action || undefined,
        targetType: targetType || undefined,
        startDate: range?.[0] ? range[0].format('YYYY-MM-DD') : undefined,
        endDate: range?.[1] ? range[1].format('YYYY-MM-DD') : undefined,
      })
      setList(res.list || [])
      setTotal(res.total || 0)
    } catch (error) {
      message.error(getErrorMessage(error, '操作日志加载失败'))
    } finally {
      setLoading(false)
    }
  }, [page, pageSize, userId, action, targetType, range])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    userApi
      .list()
      .then((rows) => setUsers(rows || []))
      .catch(() => setUsers([]))
  }, [])

  const userOptions = useMemo(
    () => users.map((u) => ({ value: u.id, label: `${u.name}（${u.employeeId}）` })),
    [users]
  )

  return (
    <>
      <PageHeader
        title="操作日志"
        description="记录平台关键操作的审计日志（仅管理员可见）"
        extra={
          <Button icon={<ReloadOutlined />} loading={loading} onClick={load}>
            刷新
          </Button>
        }
      />

      <Card size="small">
        <div className="filter-bar">
          <Space wrap>
            <TableFilterSelect
              placeholder="操作人"
              value={userId}
              options={userOptions}
              width={180}
              onChange={(v) => {
                setUserId(v)
                setPage(1)
              }}
            />
            <TableFilterSelect
              placeholder="操作类型"
              value={action}
              options={ACTION_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
              width={130}
              onChange={(v) => {
                setAction(v)
                setPage(1)
              }}
            />
            <TableFilterSelect
              placeholder="对象类型"
              value={targetType}
              options={TARGET_TYPE_OPTIONS}
              width={140}
              onChange={(v) => {
                setTargetType(v)
                setPage(1)
              }}
            />
            <RangePicker
              value={range}
              onChange={(values) => {
                setRange(values && values[0] && values[1] ? [values[0], values[1]] : null)
                setPage(1)
              }}
            />
            <Button
              onClick={() => {
                setUserId(undefined)
                setAction(undefined)
                setTargetType(undefined)
                setRange(null)
                setPage(1)
              }}
            >
              重置
            </Button>
          </Space>
        </div>
        <Table
          rowKey="id"
          loading={loading}
          dataSource={list}
          scroll={{ x: 1200 }}
          pagination={{
            current: page,
            pageSize,
            total,
            showSizeChanger: true,
            pageSizeOptions: [20, 50, 100],
            showTotal: (t) => `共 ${t} 条`,
            onChange: (p, ps) => {
              setPage(ps !== pageSize ? 1 : p)
              setPageSize(ps)
            },
          }}
          columns={[
            { title: '时间', dataIndex: 'created_at', width: 160, render: (v) => fmtDate(v, 'YYYY-MM-DD HH:mm:ss') },
            {
              title: '操作人',
              dataIndex: 'user_name',
              width: 110,
              render: (v, r) => v || r.operator_id || '-',
            },
            {
              title: '操作',
              dataIndex: 'operation',
              width: 90,
              render: (v) => {
                const meta = actionMeta(v)
                return <Tag color={meta.color}>{meta.label}</Tag>
              },
            },
            { title: '对象类型', dataIndex: 'entity_type', width: 140, render: (v) => v || '-' },
            {
              title: '对象/字段',
              dataIndex: 'field_name',
              width: 180,
              ellipsis: { showTitle: true },
              render: (v, r) => v || r.entity_id || '-',
            },
            {
              title: '变更内容',
              dataIndex: 'new_value',
              width: 360,
              ellipsis: { showTitle: true },
              render: (v) => v || '-',
            },
            { title: 'IP', dataIndex: 'ip_address', width: 130, render: (v) => v || '-' },
          ]}
        />
      </Card>
    </>
  )
}

function TableFilterSelect({
  placeholder,
  value,
  options,
  width,
  onChange,
}: {
  placeholder: string
  value?: string
  options: { value: string; label: string }[]
  width: number
  onChange: (value: string | undefined) => void
}) {
  return (
    <Select
      allowClear
      showSearch
      optionFilterProp="label"
      placeholder={placeholder}
      style={{ width }}
      value={value}
      options={options}
      onChange={(v) => onChange(v || undefined)}
    />
  )
}
