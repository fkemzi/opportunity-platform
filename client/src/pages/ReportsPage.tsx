import { useCallback, useEffect, useState } from 'react'
import {
  Alert,
  Button,
  Card,
  Col,
  Drawer,
  Modal,
  Row,
  Space,
  Table,
  Tabs,
  Tag,
  message,
} from 'antd'
import { CameraOutlined, FileTextOutlined, ReloadOutlined } from '@ant-design/icons'
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip as ReTooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { archiveApi, weeklyApi } from '../api'
import { useAuth } from '../auth'
import { MetricCard, PageHeader, StatusTag } from '../components/common'
import { fmtDate, fmtWanFromYuan, getErrorMessage } from '../utils'

interface StatItem {
  name: string
  value: number
  totalAmount?: number
}

function SimpleBarChart({ data, color = '#d24a20' }: { data: StatItem[]; color?: string }) {
  if (!data || data.length === 0) {
    return <div style={{ height: 240, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--ink-faint)' }}>暂无数据</div>
  }
  return (
    <div style={{ height: 240 }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
          <CartesianGrid strokeDasharray="2 6" vertical={false} stroke="rgba(27,25,20,0.07)" />
          <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#8a8274' }} tickLine={false} axisLine={{ stroke: 'rgba(27,25,20,0.07)' }} interval={0} angle={-15} textAnchor="end" height={50} />
          <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#8a8274' }} tickLine={false} axisLine={false} />
          <ReTooltip />
          <Bar dataKey="value" name="数量" fill={color} radius={[8, 8, 0, 0]} maxBarSize={40} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

export default function ReportsPage() {
  const { user } = useAuth()
  const isAdmin = user?.role === 'admin'

  const [summary, setSummary] = useState<any>(null)
  const [summaryLoading, setSummaryLoading] = useState(false)
  const [generating, setGenerating] = useState(false)
  const [reportText, setReportText] = useState('')

  const [weeks, setWeeks] = useState<any[]>([])
  const [weekTotal, setWeekTotal] = useState(0)
  const [weekPage, setWeekPage] = useState(1)
  const [weekPageSize, setWeekPageSize] = useState(20)
  const [weekLoading, setWeekLoading] = useState(false)
  const [snapshotting, setSnapshotting] = useState(false)

  const [detailOpen, setDetailOpen] = useState(false)
  const [detailWeek, setDetailWeek] = useState('')
  const [detailList, setDetailList] = useState<any[]>([])
  const [detailTotal, setDetailTotal] = useState(0)
  const [detailLoading, setDetailLoading] = useState(false)

  const [stalled, setStalled] = useState<any[]>([])
  const [stalledLoading, setStalledLoading] = useState(false)

  const loadSummary = useCallback(async () => {
    setSummaryLoading(true)
    try {
      const res = await weeklyApi.summary()
      setSummary(res || null)
    } catch (error) {
      message.error(getErrorMessage(error, '周报数据加载失败'))
    } finally {
      setSummaryLoading(false)
    }
  }, [])

  const loadWeeks = useCallback(async () => {
    setWeekLoading(true)
    try {
      const res = await archiveApi.list({ page: weekPage, pageSize: weekPageSize })
      setWeeks(res.list || [])
      setWeekTotal(res.total || 0)
    } catch (error) {
      message.error(getErrorMessage(error, '周存档加载失败'))
    } finally {
      setWeekLoading(false)
    }
  }, [weekPage, weekPageSize])

  const loadStalled = useCallback(async () => {
    setStalledLoading(true)
    try {
      const res = await weeklyApi.stalled()
      setStalled(res?.stalledList || [])
    } catch (error) {
      message.error(getErrorMessage(error, '停滞预警加载失败'))
    } finally {
      setStalledLoading(false)
    }
  }, [])

  useEffect(() => {
    loadSummary()
    loadWeeks()
    loadStalled()
  }, [loadSummary, loadWeeks, loadStalled])

  const handleGenerate = async () => {
    setGenerating(true)
    try {
      const res = await weeklyApi.generate()
      setReportText(res?.report || '')
    } catch (error) {
      message.error(getErrorMessage(error, '生成周报失败'))
    } finally {
      setGenerating(false)
    }
  }

  const handleSnapshot = async () => {
    setSnapshotting(true)
    try {
      const res = await archiveApi.snapshot()
      message.success(`快照完成：${res?.weekNumber || ''} 共 ${res?.inserted ?? 0} 条`)
      loadWeeks()
    } catch (error) {
      message.error(getErrorMessage(error, '生成快照失败'))
    } finally {
      setSnapshotting(false)
    }
  }

  const openWeekDetail = async (weekNumber: string) => {
    setDetailWeek(weekNumber)
    setDetailOpen(true)
    setDetailLoading(true)
    try {
      const res = await archiveApi.weekDetail(weekNumber, { page: 1, pageSize: 200 })
      setDetailList(res.list || [])
      setDetailTotal(res.total || 0)
    } catch (error) {
      message.error(getErrorMessage(error, '存档明细加载失败'))
    } finally {
      setDetailLoading(false)
    }
  }

  const regionStats: StatItem[] = summary?.regionStats || []
  const ownerStats: StatItem[] = summary?.ownerStats || []
  const productStats: StatItem[] = summary?.productStats || []

  return (
    <>
      <PageHeader
        title="周报与归档"
        description="重点项目运营周报、每周快照存档与商机停滞预警"
        extra={
          <Button
            icon={<ReloadOutlined />}
            onClick={() => {
              loadSummary()
              loadWeeks()
              loadStalled()
            }}
          >
            刷新
          </Button>
        }
      />

      <Card size="small">
        <Tabs
          defaultActiveKey="summary"
          items={[
            {
              key: 'summary',
              label: '运营周报',
              children: (
                <>
                  <div className="filter-bar">
                    <span style={{ color: '#8c8c8c' }}>
                      当前在途重点商机分布与待办、风险汇总，可一键生成文字周报。
                    </span>
                    <Button
                      type="primary"
                      icon={<FileTextOutlined />}
                      loading={generating}
                      onClick={handleGenerate}
                    >
                      生成周报
                    </Button>
                  </div>

                  <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
                    <Col xs={12} md={8} xl={4}>
                      <MetricCard title="在途重点商机" value={summary?.totalOpportunities ?? 0} suffix="条" color="#d24a20" />
                    </Col>
                    <Col xs={12} md={8} xl={4}>
                      <MetricCard title="待办总数" value={summary?.totalTodos ?? 0} suffix="条" />
                    </Col>
                    <Col xs={12} md={8} xl={4}>
                      <MetricCard title="未完成待办" value={summary?.pendingTodos ?? 0} suffix="条" color="#b9791a" />
                    </Col>
                    <Col xs={12} md={8} xl={4}>
                      <MetricCard title="已完成待办" value={summary?.completedTodos ?? 0} suffix="条" color="#2e6b4f" />
                    </Col>
                    <Col xs={12} md={8} xl={4}>
                      <MetricCard title="高风险商机" value={summary?.highRiskCount ?? 0} suffix="条" color="#ff4d4f" />
                    </Col>
                    <Col xs={12} md={8} xl={4}>
                      <MetricCard title="中风险商机" value={summary?.mediumRiskCount ?? 0} suffix="条" color="#faad14" />
                    </Col>
                  </Row>

                  <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
                    <Col xs={24} lg={8}>
                      <Card size="small" title="按大区分布（商机数）" loading={summaryLoading}>
                        <SimpleBarChart data={regionStats} color="#d24a20" />
                      </Card>
                    </Col>
                    <Col xs={24} lg={8}>
                      <Card size="small" title="按负责人分布（商机数）" loading={summaryLoading}>
                        <SimpleBarChart data={ownerStats} color="#2e6b4f" />
                      </Card>
                    </Col>
                    <Col xs={24} lg={8}>
                      <Card size="small" title="按产品类目分布（商机数）" loading={summaryLoading}>
                        <SimpleBarChart data={productStats} color="#b9791a" />
                      </Card>
                    </Col>
                  </Row>

                  <Row gutter={[16, 16]}>
                    <Col xs={24} xl={12}>
                      <Card size="small" title={`待办事项（${(summary?.todoList || []).length}）`}>
                        <Table
                          size="small"
                          rowKey="id"
                          loading={summaryLoading}
                          dataSource={summary?.todoList || []}
                          pagination={{ pageSize: 6, size: 'small' }}
                          scroll={{ x: 620 }}
                          columns={[
                            { title: '待办内容', dataIndex: 'content', width: 220, ellipsis: { showTitle: true } },
                            {
                              title: '关联商机',
                              dataIndex: 'opportunityName',
                              width: 160,
                              ellipsis: { showTitle: true },
                              render: (v) => v || '-',
                            },
                            { title: '截止日期', dataIndex: 'dueDate', width: 110, render: (v) => fmtDate(v, 'YYYY-MM-DD') },
                            {
                              title: '状态',
                              dataIndex: 'status',
                              width: 90,
                              render: (v) => <StatusTag type="todo" value={v} />,
                            },
                          ]}
                        />
                      </Card>
                    </Col>
                    <Col xs={24} xl={12}>
                      <Card size="small" title={`风险商机（${(summary?.riskList || []).length}）`}>
                        <Table
                          size="small"
                          rowKey="id"
                          loading={summaryLoading}
                          dataSource={summary?.riskList || []}
                          pagination={{ pageSize: 6, size: 'small' }}
                          scroll={{ x: 620 }}
                          columns={[
                            { title: '商机名称', dataIndex: 'name', width: 200, ellipsis: { showTitle: true } },
                            { title: '级别', dataIndex: 'level', width: 90, render: (v) => <StatusTag type="level" value={v} /> },
                            { title: '阶段', dataIndex: 'stage', width: 120, ellipsis: { showTitle: true } },
                            {
                              title: '项目风险',
                              dataIndex: 'projectRisk',
                              width: 90,
                              render: (v) => {
                                const color = v === '高' ? 'red' : v === '中' ? 'orange' : 'default'
                                return <Tag color={color}>{v || '-'}</Tag>
                              },
                            },
                            {
                              title: '预计金额',
                              dataIndex: 'predictedAmount',
                              width: 110,
                              render: (v) => fmtWanFromYuan(v),
                            },
                          ]}
                        />
                      </Card>
                    </Col>
                  </Row>
                </>
              ),
            },
            {
              key: 'archives',
              label: '周存档',
              children: (
                <>
                  <div className="filter-bar">
                    <span style={{ color: '#8c8c8c' }}>
                      每周对在途重点商机做一次快照存档，可查看每周商机明细。
                    </span>
                    {isAdmin ? (
                      <Button
                        type="primary"
                        icon={<CameraOutlined />}
                        loading={snapshotting}
                        onClick={handleSnapshot}
                      >
                        生成本周快照
                      </Button>
                    ) : null}
                  </div>
                  <Table
                    rowKey="weekNumber"
                    loading={weekLoading}
                    dataSource={weeks}
                    scroll={{ x: 900 }}
                    pagination={{
                      current: weekPage,
                      pageSize: weekPageSize,
                      total: weekTotal,
                      showSizeChanger: true,
                      showTotal: (t) => `共 ${t} 周`,
                      onChange: (p, ps) => {
                        setWeekPage(ps !== weekPageSize ? 1 : p)
                        setWeekPageSize(ps)
                      },
                    }}
                    columns={[
                      { title: '周次', dataIndex: 'weekNumber', width: 120 },
                      { title: '快照日期', dataIndex: 'snapshotDate', width: 140, render: (v) => fmtDate(v, 'YYYY-MM-DD') },
                      { title: '商机数', dataIndex: 'total', width: 100 },
                      { title: 'S/A 级数量', dataIndex: 'keyLevelCount', width: 110 },
                      {
                        title: '预测总金额',
                        dataIndex: 'totalAmount',
                        width: 140,
                        render: (v) => fmtWanFromYuan(v),
                      },
                      { title: '预计总利润', dataIndex: 'totalProfit', width: 140, render: (v) => fmtWanFromYuan(v) },
                      {
                        title: '操作',
                        width: 110,
                        fixed: 'right',
                        render: (_, record) => (
                          <Button type="link" size="small" onClick={() => openWeekDetail(record.weekNumber)}>
                            查看明细
                          </Button>
                        ),
                      },
                    ]}
                  />
                </>
              ),
            },
            {
              key: 'stalled',
              label: '停滞预警',
              children: (
                <>
                  <Alert
                    type="info"
                    showIcon
                    style={{ marginBottom: 12 }}
                    message="阶段或进展超过 30 天未更新的重点商机将出现在下方列表中"
                  />
                  <Table
                    rowKey="id"
                    loading={stalledLoading}
                    dataSource={stalled}
                    scroll={{ x: 1000 }}
                    pagination={{ pageSize: 20, showTotal: (t) => `共 ${t} 条` }}
                    columns={[
                      { title: '商机名称', dataIndex: 'name', width: 220, ellipsis: { showTitle: true } },
                      { title: '大区', dataIndex: 'region', width: 100, render: (v) => v || '-' },
                      { title: '阶段', dataIndex: 'stage', width: 130, render: (v) => v || '-' },
                      { title: '级别', dataIndex: 'level', width: 90, render: (v) => <StatusTag type="level" value={v} /> },
                      {
                        title: '最近进展更新',
                        dataIndex: 'lastProgressUpdate',
                        width: 150,
                        render: (v) => fmtDate(v),
                      },
                      { title: '停滞天数', dataIndex: 'stalledDays', width: 100 },
                      {
                        title: '停滞类型',
                        dataIndex: 'stalledType',
                        width: 110,
                        render: (v) => <Tag color="orange">{v || '-'}</Tag>,
                      },
                      { title: '原因', dataIndex: 'stalledReason', width: 200, ellipsis: { showTitle: true } },
                    ]}
                  />
                </>
              ),
            },
          ]}
        />
      </Card>

      <Modal
        open={!!reportText}
        title="运营周报"
        width={760}
        footer={null}
        onCancel={() => setReportText('')}
      >
        <pre className="pre-wrap" style={{ margin: 0, fontFamily: 'inherit', lineHeight: 1.8 }}>
          {reportText}
        </pre>
      </Modal>

      <Drawer
        open={detailOpen}
        title={`周存档明细 · ${detailWeek}（${detailTotal} 条）`}
        width="min(1100px, 92vw)"
        onClose={() => setDetailOpen(false)}
      >
        <Table
          size="small"
          rowKey={(r) => `${r.weekNumber}-${r.opportunityId}`}
          loading={detailLoading}
          dataSource={detailList}
          pagination={{ pageSize: 20, showTotal: (t) => `共 ${t} 条` }}
          scroll={{ x: 1200 }}
          columns={[
            { title: '商机名称', dataIndex: 'name', width: 220, ellipsis: { showTitle: true } },
            { title: '客户名称', dataIndex: 'customerName', width: 160, ellipsis: { showTitle: true }, render: (v) => v || '-' },
            { title: '大区', dataIndex: 'region', width: 90, render: (v) => v || '-' },
            { title: '级别', dataIndex: 'level', width: 90, render: (v) => <StatusTag type="level" value={v} /> },
            { title: '阶段', dataIndex: 'stage', width: 130, ellipsis: { showTitle: true }, render: (v) => v || '-' },
            { title: '预测金额', dataIndex: 'predictedAmount', width: 120, render: (v) => fmtWanFromYuan(v) },
            { title: '预计利润', dataIndex: 'profit', width: 120, render: (v) => fmtWanFromYuan(v) },
            { title: '项目风险', dataIndex: 'projectRisk', width: 86, render: (v) => v || '-' },
            { title: '售前负责人', dataIndex: 'presalesOwner', width: 110, render: (v) => v || '-' },
          ]}
        />
      </Drawer>
    </>
  )
}
