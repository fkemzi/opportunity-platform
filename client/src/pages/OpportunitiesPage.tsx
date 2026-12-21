import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Button,
  Card,
  Col,
  Descriptions,
  Drawer,
  Form,
  Input,
  InputNumber,
  Modal,
  Pagination,
  Popconfirm,
  Row,
  Select,
  Space,
  Spin,
  Table,
  Tabs,
  message,
} from 'antd'
import type { ColDef } from 'ag-grid-community'
import { ReloadOutlined } from '@ant-design/icons'
import { useSearchParams } from 'react-router-dom'
import { opportunityApi, userApi } from '../api'
import { useAuth } from '../auth'
import { DataGrid, PageHeader, StatusTag } from '../components/common'
import type { Opportunity, UserInfo } from '../types'
import {
  LEVEL_OPTIONS,
  PROJECT_RISK_OPTIONS,
  REGION_OPTIONS,
  STAGE_OPTIONS,
  fmtDate,
  fmtNum,
  fmtWanFromYuan,
  getErrorMessage,
} from '../utils'

interface Filters {
  keyword?: string
  level?: string
  stage?: string
  region?: string
}

export default function OpportunitiesPage() {
  const { user } = useAuth()
  const isAdmin = user?.role === 'admin'
  const [searchParams] = useSearchParams()
  const urlKeyword = searchParams.get('keyword') || ''

  const [tab, setTab] = useState('active')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [filters, setFilters] = useState<Filters>({ keyword: urlKeyword })
  const [list, setList] = useState<Opportunity[]>([])
  const [total, setTotal] = useState(0)
  const [stats, setStats] = useState<{ totalAmount: number; totalProfit: number; highLevelCount: number }>({
    totalAmount: 0,
    totalProfit: 0,
    highLevelCount: 0,
  })
  const [loading, setLoading] = useState(false)

  const [users, setUsers] = useState<UserInfo[]>([])
  const [detail, setDetail] = useState<Opportunity | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)

  const [editOpen, setEditOpen] = useState(false)
  const [editing, setEditing] = useState<Opportunity | null>(null)
  const [saving, setSaving] = useState(false)
  const [form] = Form.useForm()

  const [progressOpen, setProgressOpen] = useState(false)
  const [progressForm] = Form.useForm()

  useEffect(() => {
    setFilters((prev) => (prev.keyword === urlKeyword ? prev : { ...prev, keyword: urlKeyword }))
    setPage(1)
  }, [urlKeyword])

  useEffect(() => {
    if (isAdmin) {
      userApi
        .list()
        .then((rows) => setUsers(rows || []))
        .catch(() => setUsers([]))
    }
  }, [isAdmin])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await opportunityApi.list({
        page,
        pageSize,
        keyword: filters.keyword || undefined,
        level: filters.level || undefined,
        stage: filters.stage || undefined,
        region: filters.region || undefined,
      })
      setList(res.list || [])
      setTotal(res.total || 0)
      setStats({
        totalAmount: res.totalAmount || 0,
        totalProfit: res.totalProfit || 0,
        highLevelCount: res.highLevelCount || 0,
      })
    } catch (error) {
      message.error(getErrorMessage(error, '商机列表加载失败'))
    } finally {
      setLoading(false)
    }
  }, [page, pageSize, filters])

  useEffect(() => {
    if (tab === 'active') load()
  }, [tab, load])

  const ownerOptions = useMemo(() => {
    if (isAdmin) return users.map((u) => ({ value: u.id, label: `${u.name}（${u.employeeId}）` }))
    return user ? [{ value: user.id, label: `${user.name}（${user.employeeId}）` }] : []
  }, [users, user, isAdmin])

  const openDetail = async (row: Opportunity) => {
    setDetail(row)
    setDetailLoading(true)
    try {
      const full = await opportunityApi.detail(row.id)
      setDetail({ ...row, ...full })
    } catch (error) {
      message.error(getErrorMessage(error, '商机详情加载失败'))
    } finally {
      setDetailLoading(false)
    }
  }

  const openEdit = (record?: Opportunity) => {
    setEditing(record || null)
    setEditOpen(true)
    if (record) {
      form.setFieldsValue({
        ...record,
        predictedAmount: record.predictedAmount != null ? Number(record.predictedAmount) : undefined,
        profit: record.profit != null ? Number(record.profit) : undefined,
        ownerId: record.ownerId || user?.id,
      })
    } else {
      form.resetFields()
      form.setFieldsValue({
        level: 'C',
        stage: STAGE_OPTIONS[0]?.value,
        ownerId: user?.id,
      })
    }
  }

  const handleSave = async (values: any) => {
    setSaving(true)
    try {
      const ownerId = values.ownerId || user?.id
      const ownerName = users.find((u) => u.id === ownerId)?.name || (ownerId === user?.id ? user?.name : undefined)
      const payload = { ...values, ownerId, ownerName }
      if (editing) {
        const updated = await opportunityApi.update(editing.id, payload)
        message.success('商机更新成功')
        setEditOpen(false)
        if (detail?.id === editing.id) setDetail((prev) => (prev ? { ...prev, ...payload, ...updated } : prev))
      } else {
        await opportunityApi.create(payload)
        message.success('商机创建成功')
        setEditOpen(false)
      }
      load()
    } catch (error) {
      message.error(getErrorMessage(error, '保存商机失败'))
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (id: string) => {
    try {
      await opportunityApi.remove(id)
      message.success('已移入回收站')
      setDetail(null)
      load()
    } catch (error) {
      message.error(getErrorMessage(error, '移入回收站失败'))
    }
  }

  const handleProgressSubmit = async (values: any) => {
    if (!detail) return
    try {
      await opportunityApi.updateProgress(detail.id, values)
      message.success('进展已更新')
      setProgressOpen(false)
      const full = await opportunityApi.detail(detail.id)
      setDetail((prev) => (prev ? { ...prev, ...full } : full))
      load()
    } catch (error) {
      message.error(getErrorMessage(error, '更新进展失败'))
    }
  }

  const handleExport = async () => {
    try {
      await opportunityApi.exportExcel({
        keyword: filters.keyword || undefined,
        level: filters.level || undefined,
        stage: filters.stage || undefined,
        region: filters.region || undefined,
      })
    } catch (error) {
      message.error(getErrorMessage(error, '导出失败'))
    }
  }

  const columnDefs = useMemo<ColDef<Opportunity>[]>(
    () => [
      { field: 'name', headerName: '商机名称', minWidth: 230, flex: 2, cellStyle: { fontWeight: 500 } },
      { field: 'customerName', headerName: '客户名称', minWidth: 160, flex: 1.4 },
      {
        field: 'level',
        headerName: '级别',
        minWidth: 112,
        cellRenderer: (p: any) => <StatusTag type="level" value={p.value} />,
      },
      { field: 'stage', headerName: '阶段', minWidth: 150 },
      { field: 'region', headerName: '大区', minWidth: 84 },
      {
        headerName: '负责人',
        minWidth: 100,
        valueGetter: (p) => p.data?.owner?.name || p.data?.ownerName || '-',
      },
      { field: 'presalesOwner', headerName: '主责售前', minWidth: 100 },
      {
        headerName: '预计金额(万)',
        minWidth: 120,
        type: 'rightAligned',
        valueGetter: (p) => Number(p.data?.predictedAmount || 0) / 10000,
        valueFormatter: (p) => fmtNum(p.value),
      },
      {
        headerName: '预计毛利(万)',
        minWidth: 118,
        type: 'rightAligned',
        valueGetter: (p) => Number(p.data?.profit || 0) / 10000,
        valueFormatter: (p) => fmtNum(p.value),
      },
      {
        field: 'grossMarginRate',
        headerName: '毛利率%',
        minWidth: 92,
        type: 'rightAligned',
        valueFormatter: (p) => (p.value == null ? '-' : `${p.value}`),
      },
      { field: 'expectedCloseDate', headerName: '预计签约', minWidth: 110, valueFormatter: (p) => p.value || '-' },
      {
        field: 'projectRisk',
        headerName: '项目风险',
        minWidth: 96,
        cellRenderer: (p: any) => <StatusTag type="projectRisk" value={p.value} />,
      },
      {
        field: 'riskLevel',
        headerName: '活跃风险',
        minWidth: 96,
        cellRenderer: (p: any) => (p.data?.riskCount ? <StatusTag type="risk" value={p.value} /> : <span>-</span>),
      },
      {
        headerName: '最近更新',
        minWidth: 150,
        valueGetter: (p) => p.data?.lastProgressUpdate || p.data?.updatedAt,
        valueFormatter: (p) => fmtDate(p.value, 'YYYY-MM-DD HH:mm'),
      },
    ],
    []
  )

  const detailItems = detail
    ? [
        { key: 'customer', label: '客户名称', children: detail.customerName || '-' },
        { key: 'level', label: '级别', children: <StatusTag type="level" value={detail.level} /> },
        { key: 'stage', label: '阶段', children: detail.stage || '-' },
        { key: 'region', label: '大区', children: detail.region || '-' },
        { key: 'province', label: '省份 / 地市', children: [detail.province, detail.city].filter(Boolean).join(' / ') || '-' },
        { key: 'owner', label: '负责人', children: detail.owner?.name || detail.ownerName || '-' },
        { key: 'presales', label: '主责售前', children: detail.presalesOwner || '-' },
        { key: 'amount', label: '预计签约金额', children: fmtWanFromYuan(detail.predictedAmount) },
        { key: 'profit', label: '预计毛利', children: fmtWanFromYuan(detail.profit) },
        { key: 'margin', label: '毛利率', children: detail.grossMarginRate != null ? `${detail.grossMarginRate}%` : '-' },
        { key: 'closeDate', label: '预计签约日期', children: detail.expectedCloseDate || '-' },
        { key: 'projectRisk', label: '项目风险', children: <StatusTag type="projectRisk" value={detail.projectRisk} /> },
        { key: 'products', label: '产品', children: detail.products || '-', span: 2 },
        { key: 'currentProgress', label: '当前进展', children: <span className="pre-wrap">{detail.currentProgress || '-'}</span>, span: 2 },
        { key: 'nextPlan', label: '下一步计划', children: <span className="pre-wrap">{detail.nextPlan || '-'}</span>, span: 2 },
        { key: 'risks', label: '风险与应对', children: <span className="pre-wrap">{detail.risks || detail.riskDescription || '-'}</span>, span: 2 },
        { key: 'updatedAt', label: '最近更新', children: fmtDate(detail.lastProgressUpdate || detail.updatedAt), span: 2 },
      ]
    : []

  const activeTab = (
    <Card size="small" styles={{ body: { padding: 16 } }}>
      <div className="filter-bar">
        <Input.Search
          allowClear
          placeholder="搜索商机名称"
          defaultValue={urlKeyword}
          key={urlKeyword}
          style={{ width: 240 }}
          onSearch={(value) => {
            setFilters((prev) => ({ ...prev, keyword: value.trim() }))
            setPage(1)
          }}
        />
        <Select
          allowClear
          placeholder="级别"
          style={{ width: 160 }}
          options={LEVEL_OPTIONS}
          value={filters.level}
          onChange={(value) => {
            setFilters((prev) => ({ ...prev, level: value }))
            setPage(1)
          }}
        />
        <Select
          allowClear
          placeholder="阶段"
          style={{ width: 190 }}
          options={STAGE_OPTIONS}
          value={filters.stage}
          onChange={(value) => {
            setFilters((prev) => ({ ...prev, stage: value }))
            setPage(1)
          }}
        />
        <Select
          allowClear
          placeholder="大区"
          style={{ width: 120 }}
          options={REGION_OPTIONS}
          value={filters.region}
          onChange={(value) => {
            setFilters((prev) => ({ ...prev, region: value }))
            setPage(1)
          }}
        />
        <Button
          onClick={() => {
            setFilters({ keyword: '' })
            setPage(1)
          }}
        >
          重置
        </Button>
        <div style={{ flex: 1 }} />
        <Space>
          <Button icon={<ReloadOutlined />} onClick={load}>
            刷新
          </Button>
          <Button onClick={handleExport}>导出 Excel</Button>
          <Button type="primary" onClick={() => openEdit()}>
            新建重点商机
          </Button>
        </Space>
      </div>
      <Space size="large" wrap style={{ marginBottom: 12, color: '#6b7280', fontSize: 13 }}>
        <span>
          筛选结果预计总金额：<b style={{ color: 'var(--accent)' }}>{fmtWanFromYuan(stats.totalAmount)}</b>
        </span>
        <span>
          预计总毛利：<b style={{ color: 'var(--green)' }}>{fmtWanFromYuan(stats.totalProfit)}</b>
        </span>
        <span>
          S/A 级重点商机：<b>{stats.highLevelCount}</b> 条
        </span>
      </Space>
      <DataGrid<Opportunity>
        rowData={list}
        columnDefs={columnDefs}
        loading={loading}
        height={560}
        getRowId={(p) => p.data.id}
        onRowClicked={(e) => e.data && openDetail(e.data)}
        gridOptions={{ rowStyle: { cursor: 'pointer' } }}
      />
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 12 }}>
        <Pagination
          current={page}
          pageSize={pageSize}
          total={total}
          showSizeChanger
          pageSizeOptions={[10, 20, 50, 100]}
          showTotal={(t) => `共 ${t} 条`}
          onChange={(p, ps) => {
            setPage(ps !== pageSize ? 1 : p)
            setPageSize(ps)
          }}
        />
      </div>
    </Card>
  )

  const tabItems = [
    { key: 'active', label: '商机跟进', children: activeTab },
    ...(isAdmin
      ? [
          { key: 'won', label: '赢单光荣榜', children: <WonListPanel /> },
          { key: 'recycle', label: '商机回收站', children: <RecycleBinPanel /> },
        ]
      : []),
  ]

  return (
    <>
      <PageHeader title="重点商机" description="重点项目商机跟进、详情查看与状态维护" />
      <Tabs activeKey={tab} onChange={setTab} items={tabItems} destroyInactiveTabPane />

      <Drawer
        open={!!detail}
        width={760}
        title={detail ? `商机详情 · ${detail.name}` : '商机详情'}
        onClose={() => setDetail(null)}
        extra={
          detail ? (
            <Space>
              <Button
                onClick={() => {
                  progressForm.setFieldsValue({
                    currentProgress: detail.currentProgress || '',
                    nextPlan: detail.nextPlan || '',
                    risks: detail.risks || '',
                  })
                  setProgressOpen(true)
                }}
              >
                更新进展
              </Button>
              <Button onClick={() => openEdit(detail)}>编辑</Button>
              <Popconfirm title="确认将该商机移入回收站？" onConfirm={() => handleDelete(detail.id)}>
                <Button danger>移入回收站</Button>
              </Popconfirm>
            </Space>
          ) : null
        }
      >
        <Spin spinning={detailLoading}>
          <Descriptions bordered size="small" column={2} items={detailItems} />
        </Spin>
      </Drawer>

      <Modal
        open={editOpen}
        title={editing ? `编辑商机 · ${editing.name}` : '新建重点商机'}
        onCancel={() => setEditOpen(false)}
        onOk={() => form.submit()}
        confirmLoading={saving}
        width={780}
        forceRender
      >
        <Form form={form} layout="vertical" onFinish={handleSave} style={{ marginTop: 8 }}>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="name" label="商机名称" rules={[{ required: true, message: '请输入商机名称' }]}>
                <Input placeholder="请输入商机名称" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="customerName" label="客户名称">
                <Input placeholder="请输入客户名称" />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="level" label="级别">
                <Select options={LEVEL_OPTIONS} />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="stage" label="阶段">
                <Select options={STAGE_OPTIONS} />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="projectRisk" label="项目风险">
                <Select allowClear options={PROJECT_RISK_OPTIONS} placeholder="请选择" />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="region" label="大区">
                <Select allowClear options={REGION_OPTIONS} placeholder="请选择" />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="province" label="省份">
                <Input />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="city" label="地市">
                <Input />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="predictedAmount" label="预计签约金额（元）">
                <InputNumber style={{ width: '100%' }} min={0} step={10000} />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="profit" label="预计毛利（元）">
                <InputNumber style={{ width: '100%' }} min={0} step={10000} />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="expectedCloseDate" label="预计签约日期">
                <Input placeholder="YYYY-MM-DD" />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="ownerId" label="负责人" rules={[{ required: true, message: '请选择负责人' }]}>
                <Select showSearch optionFilterProp="label" options={ownerOptions} disabled={!isAdmin} />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="presalesOwner" label="主责售前">
                <Input />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="products" label="产品">
                <Input placeholder="多个产品用逗号分隔" />
              </Form.Item>
            </Col>
            <Col span={24}>
              <Form.Item name="currentProgress" label="当前进展">
                <Input.TextArea rows={2} />
              </Form.Item>
            </Col>
            <Col span={24}>
              <Form.Item name="nextPlan" label="下一步计划">
                <Input.TextArea rows={2} />
              </Form.Item>
            </Col>
          </Row>
        </Form>
      </Modal>

      <Modal
        open={progressOpen}
        title="更新商机进展"
        onCancel={() => setProgressOpen(false)}
        onOk={() => progressForm.submit()}
        width={620}
        forceRender
      >
        <Form form={progressForm} layout="vertical" onFinish={handleProgressSubmit} style={{ marginTop: 8 }}>
          <Form.Item name="currentProgress" label="当前进展">
            <Input.TextArea rows={3} placeholder="描述当前阶段的关键进展" />
          </Form.Item>
          <Form.Item name="nextPlan" label="下一步计划">
            <Input.TextArea rows={3} placeholder="下一步推进计划" />
          </Form.Item>
          <Form.Item name="risks" label="风险与应对">
            <Input.TextArea rows={3} placeholder="识别的风险及应对措施" />
          </Form.Item>
        </Form>
      </Modal>
    </>
  )
}

function WonListPanel() {
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [list, setList] = useState<any[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await opportunityApi.wonList({ page, pageSize })
      setList(res.list || [])
      setTotal(res.total || 0)
    } catch (error) {
      message.error(getErrorMessage(error, '赢单列表加载失败'))
    } finally {
      setLoading(false)
    }
  }, [page, pageSize])

  useEffect(() => {
    load()
  }, [load])

  return (
    <Card size="small">
      <Table
        rowKey="id"
        loading={loading}
        dataSource={list}
        pagination={{
          current: page,
          pageSize,
          total,
          showSizeChanger: true,
          showTotal: (t) => `共 ${t} 条`,
          onChange: (p, ps) => {
            setPage(ps !== pageSize ? 1 : p)
            setPageSize(ps)
          },
        }}
        columns={[
          { title: '商机名称', dataIndex: 'name', ellipsis: true },
          { title: '客户名称', dataIndex: 'customerName', ellipsis: true },
          { title: '级别', dataIndex: 'level', width: 110, render: (v) => <StatusTag type="level" value={v} /> },
          { title: '预计金额', dataIndex: 'predictedAmount', width: 140, render: (v) => fmtWanFromYuan(v) },
          { title: '负责人', dataIndex: 'ownerName', width: 110, render: (v, r: any) => r.owner?.name || v || '-' },
          { title: '赢单时间', dataIndex: 'wonAt', width: 160, render: (v) => fmtDate(v) },
        ]}
      />
    </Card>
  )
}

function RecycleBinPanel() {
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [list, setList] = useState<any[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await opportunityApi.recycleBin({ page, pageSize })
      setList(res.list || [])
      setTotal(res.total || 0)
    } catch (error) {
      message.error(getErrorMessage(error, '回收站加载失败'))
    } finally {
      setLoading(false)
    }
  }, [page, pageSize])

  useEffect(() => {
    load()
  }, [load])

  return (
    <Card size="small">
      <Table
        rowKey="id"
        loading={loading}
        dataSource={list}
        pagination={{
          current: page,
          pageSize,
          total,
          showSizeChanger: true,
          showTotal: (t) => `共 ${t} 条`,
          onChange: (p, ps) => {
            setPage(ps !== pageSize ? 1 : p)
            setPageSize(ps)
          },
        }}
        columns={[
          { title: '商机名称', dataIndex: 'name', ellipsis: true },
          { title: '客户名称', dataIndex: 'customerName', ellipsis: true },
          { title: '负责人', dataIndex: 'ownerName', width: 110, render: (v, r: any) => r.owner?.name || v || '-' },
          { title: '级别', dataIndex: 'level', width: 110, render: (v) => <StatusTag type="level" value={v} /> },
          { title: '关闭原因', dataIndex: 'closeReason', width: 160, ellipsis: true, render: (v) => v || '-' },
          { title: '关闭时间', dataIndex: 'closedAt', width: 160, render: (v) => fmtDate(v) },
          {
            title: '操作',
            width: 180,
            render: (_: any, record: any) => (
              <Space>
                <Popconfirm
                  title="确认恢复该商机到重点商机列表？"
                  onConfirm={async () => {
                    try {
                      await opportunityApi.restore(record.id)
                      message.success('已恢复')
                      load()
                    } catch (error) {
                      message.error(getErrorMessage(error, '恢复失败'))
                    }
                  }}
                >
                  <Button type="link" size="small">
                    恢复
                  </Button>
                </Popconfirm>
                <Popconfirm
                  title="永久删除后不可恢复，确认继续？"
                  okButtonProps={{ danger: true }}
                  onConfirm={async () => {
                    try {
                      await opportunityApi.permanentDelete(record.id)
                      message.success('已永久删除')
                      load()
                    } catch (error) {
                      message.error(getErrorMessage(error, '删除失败'))
                    }
                  }}
                >
                  <Button type="link" danger size="small">
                    永久删除
                  </Button>
                </Popconfirm>
              </Space>
            ),
          },
        ]}
      />
    </Card>
  )
}
