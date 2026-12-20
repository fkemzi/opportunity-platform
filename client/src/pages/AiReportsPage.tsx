import { useCallback, useEffect, useState } from 'react'
import {
  Alert,
  Button,
  Card,
  Col,
  Empty,
  Form,
  Modal,
  Popconfirm,
  Row,
  Select,
  Space,
  Table,
  Tag,
  message,
} from 'antd'
import {
  DeleteOutlined,
  DownloadOutlined,
  EyeOutlined,
  FileAddOutlined,
  ReloadOutlined,
  RobotOutlined,
  ThunderboltOutlined,
} from '@ant-design/icons'
import { aiReportApi, opportunityApi } from '../api'
import { MetricCard, PageHeader, StatusTag } from '../components/common'
import type { AIReport } from '../types'
import { fmtDate, fmtNum, getErrorMessage } from '../utils'

const REPORT_TYPE_OPTIONS = [
  { value: 'analysis', label: '商机分析' },
  { value: 'risk', label: '风险分析' },
  { value: 'weekly', label: '周报分析' },
  { value: 'custom', label: '自定义' },
]

const REPORT_TYPE_LABELS: Record<string, string> = Object.fromEntries(
  REPORT_TYPE_OPTIONS.map((o) => [o.value, o.label])
)

export default function AiReportsPage() {
  const [status, setStatus] = useState<any>(null)
  const [usage, setUsage] = useState<any>(null)
  const [list, setList] = useState<AIReport[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [reportType, setReportType] = useState<string | undefined>()
  const [reportStatus, setReportStatus] = useState<string | undefined>()
  const [loading, setLoading] = useState(false)

  const [opportunities, setOpportunities] = useState<any[]>([])
  const [genOpen, setGenOpen] = useState(false)
  const [genForm] = Form.useForm()
  const [generating, setGenerating] = useState(false)
  const [batchBusy, setBatchBusy] = useState(false)

  const [detail, setDetail] = useState<AIReport | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)

  const loadStatus = useCallback(async () => {
    try {
      const [s, u] = await Promise.all([aiReportApi.status(), aiReportApi.usage().catch(() => null)])
      setStatus(s || null)
      setUsage(u || null)
    } catch {
      setStatus(null)
    }
  }, [])

  const loadList = useCallback(async () => {
    setLoading(true)
    try {
      const res = await aiReportApi.list({
        page,
        pageSize,
        reportType: reportType || undefined,
        status: reportStatus || undefined,
      })
      setList(res.list || [])
      setTotal(res.total || 0)
    } catch (error) {
      message.error(getErrorMessage(error, '报告列表加载失败'))
    } finally {
      setLoading(false)
    }
  }, [page, pageSize, reportType, reportStatus])

  useEffect(() => {
    loadStatus()
    opportunityApi
      .list({ page: 1, pageSize: 200 })
      .then((res) => setOpportunities(res.list || []))
      .catch(() => setOpportunities([]))
  }, [loadStatus])

  useEffect(() => {
    loadList()
  }, [loadList])

  const handleGenerate = async () => {
    const values = await genForm.validateFields()
    setGenerating(true)
    try {
      await aiReportApi.generate(values.opportunityId, values.reportType || 'analysis')
      message.success('已提交生成任务，报告将在后台生成')
      setGenOpen(false)
      loadList()
      loadStatus()
    } catch (error) {
      message.error(getErrorMessage(error, '生成报告失败'))
    } finally {
      setGenerating(false)
    }
  }

  const handleAnalyzeAll = async () => {
    setBatchBusy(true)
    try {
      await aiReportApi.analyzeAll()
      message.success('已提交批量分析任务')
      loadList()
      loadStatus()
    } catch (error) {
      message.error(getErrorMessage(error, '批量分析失败'))
    } finally {
      setBatchBusy(false)
    }
  }

  const handleResourcePool = async () => {
    setBatchBusy(true)
    try {
      await aiReportApi.generateResourcePool()
      message.success('已提交资源池报告生成任务')
      loadList()
      loadStatus()
    } catch (error) {
      message.error(getErrorMessage(error, '生成资源池报告失败'))
    } finally {
      setBatchBusy(false)
    }
  }

  const openDetail = async (record: AIReport) => {
    setDetail(record)
    setDetailLoading(true)
    try {
      const full = await aiReportApi.detail(record.id)
      setDetail(full || record)
    } catch (error) {
      message.error(getErrorMessage(error, '报告详情加载失败'))
    } finally {
      setDetailLoading(false)
    }
  }

  const handleDelete = async (id: string) => {
    try {
      await aiReportApi.remove(id)
      message.success('报告已删除')
      loadList()
    } catch (error) {
      message.error(getErrorMessage(error, '删除报告失败'))
    }
  }

  const handleDownload = async (record: AIReport) => {
    try {
      await aiReportApi.download(record.id)
    } catch (error) {
      message.error(getErrorMessage(error, '下载报告失败'))
    }
  }

  const openclawAvailable = !!status?.openclaw?.available
  const cloudConfigured = !!status?.cloud?.configured
  const totals = usage?.totals || {}

  return (
    <>
      <PageHeader
        title="AI 分析报告"
        description="调用本地 OpenClaw 或云端大模型，为商机生成分析报告与资源池报告"
        extra={
          <Space wrap>
            <Button icon={<ReloadOutlined />} onClick={() => { loadStatus(); loadList() }}>
              刷新
            </Button>
            <Button icon={<ThunderboltOutlined />} loading={batchBusy} onClick={handleAnalyzeAll}>
              批量分析
            </Button>
            <Button icon={<FileAddOutlined />} loading={batchBusy} onClick={handleResourcePool}>
              资源池报告
            </Button>
            <Button
              type="primary"
              icon={<RobotOutlined />}
              onClick={() => {
                genForm.resetFields()
                genForm.setFieldsValue({ reportType: 'analysis' })
                setGenOpen(true)
              }}
            >
              生成报告
            </Button>
          </Space>
        }
      />

      <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
        <Col xs={24} md={12} xl={6}>
          <MetricCard
            title="OpenClaw 本地服务"
            value={openclawAvailable ? '可用' : '不可用'}
            color={openclawAvailable ? '#52c41a' : '#ff4d4f'}
            hint={status?.openclaw?.url || '未配置服务地址'}
          />
        </Col>
        <Col xs={24} md={12} xl={6}>
          <MetricCard
            title="云端大模型"
            value={cloudConfigured ? '已配置' : '未配置'}
            color={cloudConfigured ? '#52c41a' : '#fa8c16'}
            hint={`${status?.cloud?.provider || '-'} / ${status?.cloud?.model || '-'}`}
          />
        </Col>
        <Col xs={24} md={12} xl={6}>
          <MetricCard
            title="累计报告 / 今日"
            value={totals.totalReports ?? 0}
            suffix={`/ ${totals.todayReports ?? 0} 份`}
            color="#1677ff"
            hint={`累计 Token：${fmtNum(totals.totalTokens ?? 0, 0)}`}
          />
        </Col>
        <Col xs={24} md={12} xl={6}>
          <MetricCard
            title="本月 Token / 估算费用"
            value={fmtNum(totals.monthTokens ?? 0, 0)}
            color="#722ed1"
            hint={`今日估算 ¥${usage?.estimatedCost?.today ?? '0.0000'}，本月 ¥${usage?.estimatedCost?.month ?? '0.0000'}`}
          />
        </Col>
      </Row>

      {!openclawAvailable && !cloudConfigured ? (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 16 }}
          message="AI 服务尚未配置"
          description="可在「系统设置 → AI 配置」中填写 OpenClaw 地址/Token 或云端大模型 API Key（管理员可修改）。未配置时报告仍可能由规则引擎生成。"
        />
      ) : null}

      <Card size="small">
        <div className="filter-bar">
          <Space wrap>
            <Select
              allowClear
              placeholder="报告类型"
              style={{ width: 140 }}
              options={REPORT_TYPE_OPTIONS}
              value={reportType}
              onChange={(v) => {
                setReportType(v)
                setPage(1)
              }}
            />
            <Select
              allowClear
              placeholder="状态"
              style={{ width: 130 }}
              options={[
                { value: 'generating', label: '生成中' },
                { value: 'completed', label: '已完成' },
                { value: 'failed', label: '失败' },
              ]}
              value={reportStatus}
              onChange={(v) => {
                setReportStatus(v)
                setPage(1)
              }}
            />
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
            {
              title: '报告标题',
              dataIndex: 'title',
              width: 280,
              ellipsis: { showTitle: true },
              render: (v, r) => v || `${r.opportunity?.name || '商机'} - AI 分析报告`,
            },
            {
              title: '关联商机',
              dataIndex: ['opportunity', 'name'],
              width: 180,
              ellipsis: { showTitle: true },
              render: (v) => v || '-',
            },
            {
              title: '类型',
              dataIndex: 'reportType',
              width: 100,
              render: (v) => REPORT_TYPE_LABELS[v] || v || '-',
            },
            {
              title: '状态',
              dataIndex: 'status',
              width: 96,
              render: (v, r) => (
                <span title={r.errorMessage || undefined}>
                  <StatusTag type="ai" value={v} />
                </span>
              ),
            },
            {
              title: '来源',
              dataIndex: 'source',
              width: 90,
              render: (v) => (v ? <Tag>{v}</Tag> : '-'),
            },
            {
              title: 'Token',
              dataIndex: 'promptTokens',
              width: 90,
              render: (v) => (v ? fmtNum(v, 0) : '-'),
            },
            { title: '创建时间', dataIndex: 'createdAt', width: 150, render: (v) => fmtDate(v) },
            {
              title: '操作',
              width: 210,
              fixed: 'right',
              render: (_, record) => (
                <Space size={4}>
                  <Button type="link" size="small" icon={<EyeOutlined />} onClick={() => openDetail(record)}>
                    查看
                  </Button>
                  <Button
                    type="link"
                    size="small"
                    icon={<DownloadOutlined />}
                    disabled={record.status !== 'completed'}
                    onClick={() => handleDownload(record)}
                  >
                    下载
                  </Button>
                  <Popconfirm title="确认删除该报告？" onConfirm={() => handleDelete(record.id)}>
                    <Button type="link" size="small" danger icon={<DeleteOutlined />}>
                      删除
                    </Button>
                  </Popconfirm>
                </Space>
              ),
            },
          ]}
        />
      </Card>

      <Modal
        open={genOpen}
        title="生成 AI 分析报告"
        onCancel={() => setGenOpen(false)}
        onOk={handleGenerate}
        confirmLoading={generating}
        destroyOnClose
      >
        <Form form={genForm} layout="vertical" style={{ marginTop: 8 }}>
          <Form.Item name="opportunityId" label="选择商机" rules={[{ required: true, message: '请选择商机' }]}>
            <Select
              showSearch
              optionFilterProp="label"
              placeholder="搜索并选择商机"
              options={opportunities.map((o) => ({ value: o.id, label: o.name }))}
            />
          </Form.Item>
          <Form.Item name="reportType" label="报告类型" rules={[{ required: true }]}>
            <Select options={REPORT_TYPE_OPTIONS} />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        open={!!detail}
        title={detail?.title || '报告详情'}
        width="min(980px, 94vw)"
        footer={
          detail ? (
            <Space>
              <Button
                icon={<DownloadOutlined />}
                disabled={detail.status !== 'completed'}
                onClick={() => handleDownload(detail)}
              >
                下载 HTML
              </Button>
              <Button onClick={() => setDetail(null)}>关闭</Button>
            </Space>
          ) : null
        }
        onCancel={() => setDetail(null)}
        loading={detailLoading}
      >
        {detail?.status === 'failed' ? (
          <Alert type="error" showIcon message="报告生成失败" description={detail.errorMessage || '未知错误'} />
        ) : detail?.htmlContent ? (
          <iframe
            title="AI 报告内容"
            sandbox=""
            srcDoc={detail.htmlContent}
            style={{ width: '100%', height: '68vh', border: '1px solid #f0f0f0', borderRadius: 8, background: '#fff' }}
          />
        ) : detail?.summary ? (
          <div className="pre-wrap">{detail.summary}</div>
        ) : (
          <Empty description={detail?.status === 'generating' ? '报告生成中，请稍后刷新查看' : '暂无报告内容'} />
        )}
      </Modal>
    </>
  )
}
