import { useCallback, useEffect, useState } from 'react'
import { Button, Card, Col, Empty, Progress, Row, Space, Statistic, Table, Tag, message } from 'antd'
import {
  AlertOutlined,
  ArrowUpOutlined,
  CheckCircleOutlined,
  DollarOutlined,
  ProjectOutlined,
  ReloadOutlined,
  TeamOutlined,
} from '@ant-design/icons'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip as ReTooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { dashboardApi } from '../api'
import { MetricCard, PageHeader, StatusTag } from '../components/common'
import { fmtNum, fmtWan, getErrorMessage } from '../utils'

const CHART_COLORS = ['#1677ff', '#52c41a', '#faad14', '#ff4d4f', '#722ed1', '#13c2c2', '#eb2f96', '#8c8c8c']

export default function DashboardPage() {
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

  return (
    <>
      <PageHeader
        title="工作台"
        description="重点商机经营概况、复核流水线与风险提醒"
        extra={
          <Button icon={<ReloadOutlined />} loading={loading} onClick={load}>
            刷新
          </Button>
        }
      />

      {(data.todoOverdue > 0 || data.todoTodayDue > 0) && (
        <Card size="small" style={{ marginBottom: 16 }} styles={{ body: { padding: '10px 16px' } }}>
          <Space size="large" wrap>
            <span>
              <AlertOutlined style={{ color: '#fa8c16' }} /> 待办提醒：
            </span>
            {data.todoOverdue > 0 ? (
              <span>
                已逾期 <b style={{ color: '#ff4d4f' }}>{data.todoOverdue}</b> 条
              </span>
            ) : null}
            {data.todoTodayDue > 0 ? (
              <span>
                今日到期 <b>{data.todoTodayDue}</b> 条
              </span>
            ) : null}
            {data.todoWeekDue > 0 ? <span>本周到期 {data.todoWeekDue} 条</span> : null}
          </Space>
        </Card>
      )}

      <Row gutter={[16, 16]}>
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
            icon={<ArrowUpOutlined />}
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

      <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
        <Col xs={24} lg={16}>
          <Card title="重点商机阶段分布" size="small" loading={loading}>
            {stageStats.length === 0 ? (
              <Empty description="暂无阶段数据" />
            ) : (
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={stageStats} margin={{ top: 8, right: 16, left: 0, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="stage" tick={{ fontSize: 11 }} interval={0} angle={-18} textAnchor="end" height={58} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <ReTooltip formatter={(value: any) => `${fmtNum(value)} 万元`} />
                  <Legend />
                  <Bar dataKey="amount" name="预计金额(万元)" fill="#1677ff" radius={[4, 4, 0, 0]} maxBarSize={42} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </Card>
        </Col>
        <Col xs={24} lg={8}>
          <Card title="大区金额分布" size="small" loading={loading}>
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
                    cy="48%"
                    innerRadius={52}
                    outerRadius={88}
                    paddingAngle={2}
                  >
                    {regionStats.map((_, index) => (
                      <Cell key={index} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <ReTooltip formatter={(value: any, name: any) => [`${fmtNum(value)} 万元`, name]} />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            )}
          </Card>
        </Col>
      </Row>

      <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
        <Col xs={24} lg={10}>
          <Card title="复核流水线" size="small" loading={loading}>
            <Row gutter={16}>
              <Col span={6}>
                <Statistic title="待复核" value={reviewStats.pending ?? 0} />
              </Col>
              <Col span={6}>
                <Statistic title="已选中" value={reviewStats.selected ?? 0} />
              </Col>
              <Col span={6}>
                <Statistic title="已通过" value={reviewStats.approved ?? 0} valueStyle={{ color: '#52c41a' }} />
              </Col>
              <Col span={6}>
                <Statistic title="已淘汰" value={reviewStats.rejected ?? 0} valueStyle={{ color: '#ff4d4f' }} />
              </Col>
            </Row>
            <div style={{ marginTop: 16 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', color: '#6b7280', fontSize: 12 }}>
                <span>复核通过率</span>
                <span>{reviewStats.passRate ?? 0}%</span>
              </div>
              <Progress percent={Number(reviewStats.passRate || 0)} showInfo={false} strokeColor="#1677ff" />
            </div>
            <Row gutter={16} style={{ marginTop: 12 }}>
              <Col span={12}>
                <Statistic title="累计导入批次" value={pipeline?.batchStats?.totalBatches ?? 0} />
              </Col>
              <Col span={12}>
                <Statistic title="累计导入商机" value={pipeline?.batchStats?.totalImported ?? 0} />
              </Col>
            </Row>
          </Card>
        </Col>
        <Col xs={24} lg={14}>
          <Card title="级别分布" size="small" loading={loading}>
            {levelStats.length === 0 ? (
              <Empty description="暂无级别数据" />
            ) : (
              <ResponsiveContainer width="100%" height={210}>
                <BarChart data={levelStats} layout="vertical" margin={{ top: 4, right: 24, left: 0, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                  <XAxis type="number" tick={{ fontSize: 11 }} />
                  <YAxis type="category" dataKey="level" tick={{ fontSize: 12 }} width={42} />
                  <ReTooltip formatter={(value: any) => [`${fmtNum(value)} 万元`, '金额']} />
                  <Bar dataKey="amount" name="金额(万元)" fill="#52c41a" radius={[0, 4, 4, 0]} maxBarSize={26} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </Card>
        </Col>
      </Row>

      <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
        <Col xs={24} lg={14}>
          <Card title="金额 TOP 10 重点商机" size="small" loading={loading}>
            <Table
              rowKey="id"
              size="small"
              pagination={false}
              dataSource={top10}
              columns={[
                { title: '排名', dataIndex: 'rank', width: 56 },
                { title: '商机名称', dataIndex: 'name', ellipsis: true },
                { title: '客户', dataIndex: 'customerName', ellipsis: true, width: 140 },
                { title: '级别', dataIndex: 'level', width: 84, render: (v: string) => <StatusTag type="level" value={v} /> },
                { title: '金额(万)', dataIndex: 'amount', width: 100, render: (v: number) => fmtNum(v) },
                { title: '负责人', dataIndex: 'ownerName', width: 96, ellipsis: true },
              ]}
            />
          </Card>
        </Col>
        <Col xs={24} lg={10}>
          <Card title="更多经营指标" size="small" loading={loading}>
            <Row gutter={[16, 16]}>
              <Col span={12}>
                <Statistic title="赢单数量" value={data.winCount ?? 0} suffix="条" />
              </Col>
              <Col span={12}>
                <Statistic title="赢单金额" value={fmtNum(data.winAmount ?? 0)} suffix="万元" />
              </Col>
              <Col span={12}>
                <Statistic title="输单数量" value={data.loseCount ?? 0} suffix="条" />
              </Col>
              <Col span={12}>
                <Statistic title="输单金额" value={fmtNum(data.loseAmount ?? 0)} suffix="万元" />
              </Col>
              <Col span={12}>
                <Statistic title="待办总数" value={data.todoCount ?? 0} suffix="条" />
              </Col>
              <Col span={12}>
                <Statistic title="平均单商机金额" value={fmtNum(data.avgAmount ?? 0)} suffix="万元" />
              </Col>
            </Row>
            <div style={{ marginTop: 16, color: '#8c8c8c', fontSize: 12 }}>
              提示：
              {data.todoOverdue > 0 ? (
                <Tag color="red" style={{ marginLeft: 6 }}>
                  {data.todoOverdue} 条待办已逾期
                </Tag>
              ) : (
                <Tag color="green" style={{ marginLeft: 6 }}>
                  暂无逾期待办
                </Tag>
              )}
              {data.reviewPending > 0 ? <Tag color="orange">{data.reviewPending} 条待复核</Tag> : null}
            </div>
          </Card>
        </Col>
      </Row>
    </>
  )
}
