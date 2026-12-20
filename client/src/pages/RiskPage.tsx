import { useCallback, useEffect, useState } from 'react'
import { Button, Card, Col, Row, Space, Table, Tabs, Tag, message } from 'antd'
import { ReloadOutlined, SafetyCertificateOutlined, ThunderboltOutlined } from '@ant-design/icons'
import { riskApi, todoApi } from '../api'
import { MetricCard, PageHeader, StatusTag } from '../components/common'
import type { TodoItem } from '../types'
import { fmtDate, getErrorMessage } from '../utils'

const RISK_TYPE_LABELS: Record<string, string> = {
  no_followup: '未跟进',
  level_high: '重要级别',
  stage_stagnant: '阶段停滞',
  due_date_passed: '预计签单日期已过',
  amount_missing: '金额缺失',
  project_risk: '项目风险',
  sign_receive_date_anomaly: '签收日期异常',
  expected_date_passed: '预计落单日期已过',
  sign_receive_interval_short: '签收间隔过短',
  amount_large: '金额过大',
  stage_low_old: '阶段偏低且久未推进',
  budget_not_approved: '预算未批复',
  amount_zero: '金额为零',
  profit_zero: '利润为零',
  gross_margin_rate_low: '毛利率偏低',
  gross_margin_rate_high: '毛利率偏高',
  project_profit_le_profit: '项目总利润异常',
}

export default function RiskPage() {
  const [stats, setStats] = useState<any>(null)

  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [level, setLevel] = useState<string | undefined>()
  const [list, setList] = useState<TodoItem[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)

  const [logs, setLogs] = useState<any[]>([])
  const [logTotal, setLogTotal] = useState(0)
  const [logPage, setLogPage] = useState(1)
  const [logPageSize, setLogPageSize] = useState(20)
  const [logLoading, setLogLoading] = useState(false)

  const [scanning, setScanning] = useState(false)
  const [userMap, setUserMap] = useState<Record<string, string>>({})

  const loadStats = useCallback(async () => {
    try {
      const res = await riskApi.statsLevel()
      setStats(res || null)
    } catch {
      setStats(null)
    }
  }, [])

  const loadActive = useCallback(async () => {
    setLoading(true)
    try {
      const res = await riskApi.active({ page, pageSize, level: level || undefined })
      setList(res.list || [])
      setTotal(res.total || 0)
    } catch (error) {
      message.error(getErrorMessage(error, '活跃风险加载失败'))
    } finally {
      setLoading(false)
    }
  }, [page, pageSize, level])

  const loadLogs = useCallback(async () => {
    setLogLoading(true)
    try {
      const res = await riskApi.scanLogs({ page: logPage, pageSize: logPageSize })
      setLogs(res.list || [])
      setLogTotal(res.total || 0)
    } catch (error) {
      message.error(getErrorMessage(error, '扫描日志加载失败'))
    } finally {
      setLogLoading(false)
    }
  }, [logPage, logPageSize])

  useEffect(() => {
    loadStats()
  }, [loadStats])

  useEffect(() => {
    loadActive()
  }, [loadActive])

  useEffect(() => {
    loadLogs()
  }, [loadLogs])

  useEffect(() => {
    todoApi
      .users()
      .then((users) => {
        const map: Record<string, string> = {}
        for (const u of users || []) {
          map[u.id] = u.name
          map[u.name] = u.name
        }
        setUserMap(map)
      })
      .catch(() => setUserMap({}))
  }, [])

  const handleScan = async () => {
    setScanning(true)
    try {
      const res = await riskApi.scan()
      message.success(
        `扫描完成：扫描 ${res?.scanned ?? 0} 条商机，命中 ${res?.matched ?? 0} 条，新增待办 ${res?.created ?? 0} 条`
      )
      loadStats()
      loadActive()
      loadLogs()
    } catch (error) {
      message.error(getErrorMessage(error, '风险扫描失败'))
    } finally {
      setScanning(false)
    }
  }

  const activeByLevel = stats?.activeTodosByLevel || {}
  const rulesByLevel = stats?.rulesByLevel || {}
  const last30 = stats?.last30Days || {}
  const LEVEL_OPTIONS = [
    { value: 'high', label: '高风险' },
    { value: 'medium', label: '中风险' },
    { value: 'low', label: '低风险' },
  ]

  return (
    <>
      <PageHeader
        title="风险中心"
        description="按风险规则扫描重点商机，汇总当前未关闭的风险事项与扫描记录"
        extra={
          <Space>
            <Button icon={<ReloadOutlined />} onClick={() => { loadStats(); loadActive(); loadLogs() }}>
              刷新
            </Button>
            <Button
              type="primary"
              danger
              icon={<ThunderboltOutlined />}
              loading={scanning}
              onClick={handleScan}
            >
              立即扫描
            </Button>
          </Space>
        }
      />

      <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
        <Col xs={24} sm={12} xl={6}>
          <MetricCard
            title="高风险待办"
            value={activeByLevel.high ?? 0}
            suffix="条"
            icon={<SafetyCertificateOutlined />}
            color="#ff4d4f"
            hint={`规则 ${rulesByLevel.high ?? 0} 条 · 中风险 ${activeByLevel.medium ?? 0} 条 · 低风险 ${activeByLevel.low ?? 0} 条`}
          />
        </Col>
        <Col xs={24} sm={12} xl={6}>
          <MetricCard
            title="近 30 天扫描次数"
            value={last30.scanCount ?? 0}
            suffix="次"
            icon={<ThunderboltOutlined />}
            color="#1677ff"
            hint="含定时任务与手动触发"
          />
        </Col>
        <Col xs={24} sm={12} xl={6}>
          <MetricCard
            title="近 30 天命中次数"
            value={last30.matchedTotal ?? 0}
            suffix="次"
            color="#fa8c16"
            hint="命中的风险规则记录总数"
          />
        </Col>
        <Col xs={24} sm={12} xl={6}>
          <MetricCard
            title="近 30 天新增待办"
            value={last30.createdTotal ?? 0}
            suffix="条"
            color="#722ed1"
            hint="扫描生成的未关闭风险待办"
          />
        </Col>
      </Row>

      <Card size="small">
        <Tabs
          defaultActiveKey="active"
          items={[
            {
              key: 'active',
              label: '活跃风险',
              children: (
                <>
                  <div className="filter-bar">
                    <Space wrap>
                      {LEVEL_OPTIONS.map((opt) => (
                        <Tag.CheckableTag
                          key={opt.value}
                          checked={level === opt.value}
                          onChange={(checked) => {
                            setLevel(checked ? opt.value : undefined)
                            setPage(1)
                          }}
                        >
                          {opt.label}（{activeByLevel[opt.value] ?? 0}）
                        </Tag.CheckableTag>
                      ))}
                    </Space>
                  </div>
                  <Table
                    rowKey="id"
                    loading={loading}
                    dataSource={list}
                    scroll={{ x: 1100 }}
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
                      { title: '风险事项', dataIndex: 'content', width: 300, ellipsis: { showTitle: true } },
                      {
                        title: '风险等级',
                        dataIndex: 'riskLevel',
                        width: 96,
                        render: (v) => <StatusTag type="risk" value={v} />,
                      },
                      { title: '命中规则', dataIndex: 'ruleName', width: 150, render: (v) => v || '-' },
                      {
                        title: '风险类型',
                        dataIndex: 'riskType',
                        width: 150,
                        render: (v) => (v ? RISK_TYPE_LABELS[v] || v : '-'),
                      },
                      {
                        title: '责任人',
                        dataIndex: 'assigneeId',
                        width: 100,
                        render: (v) => (v ? userMap[v] || v : '-'),
                      },
                      { title: '截止日期', dataIndex: 'dueDate', width: 120, render: (v) => fmtDate(v, 'YYYY-MM-DD') },
                      {
                        title: '状态',
                        dataIndex: 'status',
                        width: 96,
                        render: (v) => <StatusTag type="todo" value={v} />,
                      },
                      { title: '创建时间', dataIndex: 'createdAt', width: 150, render: (v) => fmtDate(v) },
                    ]}
                  />
                </>
              ),
            },
            {
              key: 'logs',
              label: '扫描记录',
              children: (
                <Table
                  rowKey="id"
                  loading={logLoading}
                  dataSource={logs}
                  scroll={{ x: 900 }}
                  pagination={{
                    current: logPage,
                    pageSize: logPageSize,
                    total: logTotal,
                    showSizeChanger: true,
                    showTotal: (t) => `共 ${t} 条`,
                    onChange: (p, ps) => {
                      setLogPage(ps !== logPageSize ? 1 : p)
                      setLogPageSize(ps)
                    },
                  }}
                  columns={[
                    { title: '扫描时间', dataIndex: 'scanDate', width: 170, render: (v) => fmtDate(v) },
                    { title: '扫描商机数', dataIndex: 'scannedCount', width: 110 },
                    { title: '命中数', dataIndex: 'matchedCount', width: 90 },
                    { title: '新增待办', dataIndex: 'createdTodoCount', width: 100 },
                    {
                      title: '触发方式',
                      dataIndex: 'triggerType',
                      width: 110,
                      render: (v) => (v === 'manual' ? '手动' : v === 'cron' ? '定时' : v || '-'),
                    },
                    { title: '操作人', dataIndex: 'operatorId', width: 180, render: (v) => v || '-' },
                  ]}
                />
              ),
            },
          ]}
        />
      </Card>
    </>
  )
}
