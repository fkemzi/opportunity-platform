import { useCallback, useEffect, useState } from 'react'
import { Button, Card, Col, Empty, Progress, Row, message } from 'antd'
import {
  AlertOutlined,
  ArrowRightOutlined,
  CheckCircleOutlined,
  DollarOutlined,
  ProjectOutlined,
  ReloadOutlined,
  RiseOutlined,
} from '@ant-design/icons'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip as ReTooltip,
  XAxis,
  YAxis,
} from 'recharts'
import dayjs from 'dayjs'
import { useNavigate } from 'react-router-dom'
import { dashboardApi } from '../api'
import { useAuth } from '../auth'
import { MetricCard, PageHeader, StatusTag } from '../components/common'
import { fmtNum, getErrorMessage } from '../utils'

const CHART_COLORS = ['#d24a20', '#2e6b4f', '#c99a2e', '#5b4a7a', '#4c6b8a', '#b5836b', '#7c8c6f', '#a39c8f']
const AXIS_TICK = { fill: '#8a8274', fontSize: 11 }
const GRID_STROKE = 'rgba(27, 25, 20, 0.07)'

function ChartTip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null
  const item = payload[0]
  const name = item.name || label || ''
  return (
    <div className="chart-tooltip">
      <div className="chart-tooltip-label">{name}</div>
      <div className="chart-tooltip-value">{fmtNum(item.value)} 万元</div>
    </div>
  )
}

function SectionTitle({ kicker, children }: { kicker: string; children: string }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'baseline', gap: 10 }}>
      <span className="card-kicker">{kicker}</span>
      <span>{children}</span>
    </span>
  )
}

function greetingByHour() {
  const hour = new Date().getHours()
  if (hour < 6) return '夜深了'
  if (hour < 12) return '上午好'
  if (hour < 18) return '下午好'
  return '晚上好'
}

export default function DashboardPage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [data, setData] = useState<any>(null)
  const [pipeline, setPipeline] = useState<any>(null)
  const [loading, setLoading] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [overview, pipe] = await Promise.all([dashboardApi.overview(), dashboardApi.reviewPipeline()])
      setData(overview)
      setPipeline(pipe)
    } catch (error) {
      message.error(getErrorMessage(error, '看板数据加载失败'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  if (!data) {
    return (
      <>
        <PageHeader title="工作台" description="重点商机经营概况与待办提醒" />
        <Card loading={loading}>
          <div style={{ height: 320 }} />
        </Card>
      </>
    )
  }

  const stageStats: any[] = data.stageStats || []
  const regionStats: any[] = data.regionStats || []
  const levelStats: any[] = data.levelStats || []
  const top10: any[] = data.top10 || []
  const reviewStats = pipeline?.reviewStats || {}
  const keyPercent = Number(data.keyPercent ?? 0)
  const gaugeOffset = 100 - Math.min(100, Math.max(0, keyPercent))

  return (
    <>
      <PageHeader
        title="工作台"
        description="重点商机经营概况、复核流水线与风险提醒"
        extra={
          <Button icon={<ReloadOutlined />} loading={loading} onClick={load}>
            刷新数据
          </Button>
        }
      />

      <section className="dash-hero">
        <div className="dash-hero-top">
          <div className="dash-hero-eyebrow">
            <b>●</b>
            <span>Daily Briefing</span>
            <span>/</span>
            <span>Opportunity OS</span>
          </div>
          <div className="dash-hero-date">{dayjs().format('YYYY . MM . DD · dddd')}</div>
        </div>

        <div className="dash-hero-grid">
          <div>
            <h1>
              {greetingByHour()}，{user?.name || '伙伴'}。
              <br />
              今天，把关键商机
              <br />
              <em>往前再推一步。</em>
            </h1>
            <p className="dash-hero-sub">
              当前在途重点商机 {data.totalKey ?? 0} 条，预计签约总额 {fmtNum(data.totalAmount ?? 0)} 万元。
              {data.reviewPending > 0
                ? ` 还有 ${data.reviewPending} 条商机等待复核，别让好线索停在队列里。`
                : ' 复核流水线已清空，节奏正好。'}
            </p>
            <div className="dash-hero-actions">
              <button type="button" className="btn-paper" onClick={() => navigate('/opportunities')}>
                查看重点商机
                <ArrowRightOutlined />
              </button>
              <button type="button" className="btn-ghost" onClick={load}>
                <ReloadOutlined spin={loading} />
                同步最新数据
              </button>
            </div>
          </div>

          <div className="dash-hero-gauge">
            <div className="gauge" aria-label={`重点商机占比 ${keyPercent}%`}>
              <svg viewBox="0 0 120 120">
                <circle className="gauge-track" cx="60" cy="60" r="50" />
                <circle
                  className="gauge-value"
                  cx="60"
                  cy="60"
                  r="50"
                  pathLength={100}
                  strokeDasharray="100"
                  strokeDashoffset={gaugeOffset}
                />
              </svg>
              <div className="gauge-label">
                <strong>{keyPercent}%</strong>
                <span>Key Share</span>
              </div>
            </div>
            <div className="dash-hero-side">
              <div className="dash-hero-side-item">
                <span>预计毛利</span>
                <strong>
                  {fmtNum(data.totalProfit ?? 0)}
                  <small>万元</small>
                </strong>
              </div>
              <div className="dash-hero-side-item">
                <span>赢单金额</span>
                <strong>
                  {fmtNum(data.winAmount ?? 0)}
                  <small>万元</small>
                </strong>
              </div>
              <div className="dash-hero-side-item">
                <span>本月新增</span>
                <strong>
                  {data.thisMonthNew ?? 0}
                  <small>条</small>
                </strong>
              </div>
            </div>
          </div>
        </div>
      </section>

      {(data.todoOverdue > 0 || data.todoTodayDue > 0) && (
        <div className="dash-notice">
          <span className="dash-notice-title">
            <AlertOutlined />
            待办提醒
          </span>
          {data.todoOverdue > 0 ? (
            <span className="dash-notice-urgent">
              已逾期 <b>{data.todoOverdue}</b> 条，建议优先处理
            </span>
          ) : null}
          {data.todoTodayDue > 0 ? (
            <span>
              今日到期 <b>{data.todoTodayDue}</b> 条
            </span>
          ) : null}
          {data.todoWeekDue > 0 ? (
            <span>
              本周到期 <b>{data.todoWeekDue}</b> 条
            </span>
          ) : null}
        </div>
      )}

      <Row gutter={[20, 20]}>
        <Col xs={24} sm={12} xl={6}>
          <MetricCard
            title="在途重点商机"
            value={data.totalKey ?? 0}
            suffix="条"
            icon={<ProjectOutlined />}
            color="#1677ff"
            hint={`全部商机 ${data.totalAll ?? 0} 条，重点占比 ${data.keyPercent ?? 0}%`}
          />
        </Col>
        <Col xs={24} sm={12} xl={6}>
          <MetricCard
            title="预计签约总额"
            value={fmtNum(data.totalAmount ?? 0)}
            suffix="万元"
            icon={<DollarOutlined />}
            color="#52c41a"
            hint={`单均 ${fmtNum(data.avgAmount ?? 0)} 万元`}
          />
        </Col>
        <Col xs={24} sm={12} xl={6}>
          <MetricCard
            title="预计毛利总额"
            value={fmtNum(data.totalProfit ?? 0)}
            suffix="万元"
            icon={<RiseOutlined />}
            color="#722ed1"
            hint={`本月新增 ${data.thisMonthNew ?? 0} 条`}
          />
        </Col>
        <Col xs={24} sm={12} xl={6}>
          <MetricCard
            title="待复核商机"
            value={data.reviewPending ?? 0}
            suffix="条"
            icon={<CheckCircleOutlined />}
            color="#fa8c16"
            hint={`已选中待审批 ${data.reviewSelected ?? 0} 条`}
          />
        </Col>
      </Row>

      <Row gutter={[20, 20]} style={{ marginTop: 20 }}>
        <Col xs={24} lg={15}>
          <Card
            className="chart-card"
            title={<SectionTitle kicker="Pipeline · 01">重点商机阶段分布</SectionTitle>}
            size="small"
            loading={loading}
          >
            {stageStats.length === 0 ? (
              <Empty description="暂无阶段数据" />
            ) : (
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={stageStats} margin={{ top: 12, right: 12, left: -8, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="2 6" vertical={false} stroke={GRID_STROKE} />
                  <XAxis
                    dataKey="stage"
                    tick={AXIS_TICK}
                    tickLine={false}
                    axisLine={{ stroke: GRID_STROKE }}
                    interval={0}
                    angle={-16}
                    textAnchor="end"
                    height={58}
                  />
                  <YAxis tick={AXIS_TICK} tickLine={false} axisLine={false} />
                  <ReTooltip cursor={{ fill: 'rgba(27,25,20,0.04)' }} content={<ChartTip />} />
                  <Bar dataKey="amount" name="预计金额(万元)" fill="#d24a20" radius={[8, 8, 0, 0]} maxBarSize={40} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </Card>
        </Col>
        <Col xs={24} lg={9}>
          <Card
            className="chart-card"
            title={<SectionTitle kicker="Territory · 02">大区金额分布</SectionTitle>}
            size="small"
            loading={loading}
          >
            {regionStats.length === 0 ? (
              <Empty description="暂无区域数据" />
            ) : (
              <ResponsiveContainer width="100%" height={300}>
                <PieChart>
                  <Pie
                    data={regionStats}
                    dataKey="amount"
                    nameKey="region"
                    cx="50%"
                    cy="46%"
                    innerRadius={58}
                    outerRadius={92}
                    paddingAngle={3}
                    stroke="none"
                  >
                    {regionStats.map((_, index) => (
                      <Cell key={index} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <ReTooltip content={<ChartTip />} />
                </PieChart>
              </ResponsiveContainer>
            )}
            {regionStats.length > 0 ? (
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: '8px 16px',
                  justifyContent: 'center',
                  marginTop: -6,
                  fontSize: 12,
                  color: 'var(--ink-mute)',
                }}
              >
                {regionStats.map((item, index) => (
                  <span key={item.region} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <i
                      style={{
                        width: 8,
                        height: 8,
                        borderRadius: '50%',
                        background: CHART_COLORS[index % CHART_COLORS.length],
                        display: 'inline-block',
                      }}
                    />
                    {item.region}
                  </span>
                ))}
              </div>
            ) : null}
          </Card>
        </Col>
      </Row>

      <Row gutter={[20, 20]} style={{ marginTop: 20 }}>
        <Col xs={24} lg={10}>
          <Card
            className="chart-card"
            title={<SectionTitle kicker="Review · 03">复核流水线</SectionTitle>}
            size="small"
            loading={loading}
          >
            <div className="dash-pipeline">
              <div className="dash-pipeline-cell">
                <span>待复核</span>
                <strong>{reviewStats.pending ?? 0}</strong>
              </div>
              <div className="dash-pipeline-cell">
                <span>已选中</span>
                <strong>{reviewStats.selected ?? 0}</strong>
              </div>
              <div className="dash-pipeline-cell is-green">
                <span>已通过</span>
                <strong>{reviewStats.approved ?? 0}</strong>
              </div>
              <div className="dash-pipeline-cell is-red">
                <span>已淘汰</span>
                <strong>{reviewStats.rejected ?? 0}</strong>
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--ink-mute)', fontSize: 12 }}>
              <span>复核通过率</span>
              <b style={{ color: 'var(--ink)' }}>{reviewStats.passRate ?? 0}%</b>
            </div>
            <Progress percent={Number(reviewStats.passRate || 0)} showInfo={false} strokeColor="#d24a20" />
            <Row gutter={16} style={{ marginTop: 14 }}>
              <Col span={12}>
                <div className="dash-stat" style={{ padding: '12px 0', background: 'transparent' }}>
                  <span>累计导入批次</span>
                  <strong>{pipeline?.batchStats?.totalBatches ?? 0}</strong>
                </div>
              </Col>
              <Col span={12}>
                <div className="dash-stat" style={{ padding: '12px 0', background: 'transparent' }}>
                  <span>累计导入商机</span>
                  <strong>{pipeline?.batchStats?.totalImported ?? 0}</strong>
                </div>
              </Col>
            </Row>
          </Card>
        </Col>
        <Col xs={24} lg={14}>
          <Card
            className="chart-card"
            title={<SectionTitle kicker="Levels · 04">级别分布</SectionTitle>}
            size="small"
            loading={loading}
          >
            {levelStats.length === 0 ? (
              <Empty description="暂无级别数据" />
            ) : (
              <ResponsiveContainer width="100%" height={232}>
                <BarChart data={levelStats} layout="vertical" margin={{ top: 4, right: 24, left: -10, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="2 6" horizontal={false} stroke={GRID_STROKE} />
                  <XAxis type="number" tick={AXIS_TICK} tickLine={false} axisLine={false} />
                  <YAxis type="category" dataKey="level" tick={{ ...AXIS_TICK, fontSize: 12 }} tickLine={false} axisLine={false} width={48} />
                  <ReTooltip cursor={{ fill: 'rgba(27,25,20,0.04)' }} content={<ChartTip />} />
                  <Bar dataKey="amount" name="金额(万元)" fill="#2e6b4f" radius={[0, 8, 8, 0]} maxBarSize={24} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </Card>
        </Col>
      </Row>

      <Row gutter={[20, 20]} style={{ marginTop: 20 }}>
        <Col xs={24} lg={14}>
          <Card
            className="chart-card"
            title={<SectionTitle kicker="Top Deals · 05">金额 TOP 10 重点商机</SectionTitle>}
            size="small"
            loading={loading}
          >
            {top10.length === 0 ? (
              <Empty description="暂无商机数据" />
            ) : (
              <div className="dash-list">
                {top10.map((item) => (
                  <div className="dash-rank-item" key={item.id ?? item.rank}>
                    <span className="dash-rank-no">{String(item.rank ?? '').padStart(2, '0')}</span>
                    <div className="dash-rank-main">
                      <strong>{item.name}</strong>
                      <span>
                        {item.customerName} · 负责人 {item.ownerName}
                      </span>
                    </div>
                    <StatusTag type="level" value={item.level} />
                    <span className="dash-rank-amount">
                      {fmtNum(item.amount)}
                      <small>万</small>
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </Col>
        <Col xs={24} lg={10}>
          <Card
            className="chart-card"
            title={<SectionTitle kicker="Ledger · 06">更多经营指标</SectionTitle>}
            size="small"
            loading={loading}
          >
            <div className="dash-stats-grid">
              <div className="dash-stat">
                <span>赢单数量</span>
                <strong>
                  {data.winCount ?? 0}
                  <small>条</small>
                </strong>
              </div>
              <div className="dash-stat">
                <span>赢单金额</span>
                <strong>
                  {fmtNum(data.winAmount ?? 0)}
                  <small>万元</small>
                </strong>
              </div>
              <div className="dash-stat">
                <span>输单数量</span>
                <strong>
                  {data.loseCount ?? 0}
                  <small>条</small>
                </strong>
              </div>
              <div className="dash-stat">
                <span>输单金额</span>
                <strong>
                  {fmtNum(data.loseAmount ?? 0)}
                  <small>万元</small>
                </strong>
              </div>
              <div className="dash-stat">
                <span>待办总数</span>
                <strong>
                  {data.todoCount ?? 0}
                  <small>条</small>
                </strong>
              </div>
              <div className="dash-stat">
                <span>平均单商机金额</span>
                <strong>
                  {fmtNum(data.avgAmount ?? 0)}
                  <small>万元</small>
                </strong>
              </div>
            </div>
            <div style={{ marginTop: 16, display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, letterSpacing: '0.12em', color: 'var(--ink-faint)' }}>
                STATUS
              </span>
              {data.todoOverdue > 0 ? (
                <span className="dash-tag dash-tag-red">{data.todoOverdue} 条待办已逾期</span>
              ) : (
                <span className="dash-tag dash-tag-green">暂无逾期待办</span>
              )}
              {data.reviewPending > 0 ? (
                <span className="dash-tag dash-tag-amber">{data.reviewPending} 条待复核</span>
              ) : null}
            </div>
          </Card>
        </Col>
      </Row>
    </>
  )
}
