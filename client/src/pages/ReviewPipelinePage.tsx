import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Button, Card, Input, Popconfirm, Segmented, Select, Space, Table, Tabs, message } from 'antd'
import { ReloadOutlined } from '@ant-design/icons'
import { importBatchApi, reviewApi } from '../api'
import { PageHeader, StatusTag } from '../components/common'
import type { ImportBatch, ReviewOpportunity } from '../types'
import { fmtDate, fmtWanFromYuan, getErrorMessage } from '../utils'

export default function ReviewPipelinePage() {
  const [searchParams] = useSearchParams()
  const tabParam = searchParams.get('tab') === 'batches' ? 'batches' : 'pool'
  const [tab, setTab] = useState(tabParam)

  useEffect(() => {
    setTab(tabParam)
  }, [tabParam])

  return (
    <>
      <PageHeader
        title="复核流水线"
        description="普通商机升级 / Excel 导入进入复核池后，在这里完成选中、淘汰与批量审批"
      />
      <Tabs
        activeKey={tab}
        onChange={setTab}
        items={[
          { key: 'pool', label: '复核池', children: <ReviewPoolPanel /> },
          { key: 'batches', label: '导入批次', children: <BatchesPanel /> },
        ]}
      />
    </>
  )
}

function ReviewPoolPanel() {
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [status, setStatus] = useState<string | undefined>()
  const [keyword, setKeyword] = useState('')
  const [batchId, setBatchId] = useState<string | undefined>()
  const [list, setList] = useState<ReviewOpportunity[]>([])
  const [total, setTotal] = useState(0)
  const [statusCounts, setStatusCounts] = useState<Record<string, number>>({})
  const [loading, setLoading] = useState(false)
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [actionLoading, setActionLoading] = useState(false)
  const [batches, setBatches] = useState<ImportBatch[]>([])

  const loadBatches = useCallback(async () => {
    try {
      const rows = await importBatchApi.list()
      setBatches(rows || [])
    } catch {
      /* 批次仅用于筛选，失败不阻塞 */
    }
  }, [])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await reviewApi.list({
        page,
        pageSize,
        status: status || undefined,
        keyword: keyword || undefined,
        batchId: batchId || undefined,
      })
      setList(res.list || [])
      setTotal(res.total || 0)
      setStatusCounts((res as any).statusCounts || {})
    } catch (error) {
      message.error(getErrorMessage(error, '复核池加载失败'))
    } finally {
      setLoading(false)
    }
  }, [page, pageSize, status, keyword, batchId])

  useEffect(() => {
    loadBatches()
  }, [loadBatches])

  useEffect(() => {
    load()
  }, [load])

  const allCount = useMemo(
    () => Object.values(statusCounts).reduce((s, v) => s + Number(v || 0), 0),
    [statusCounts]
  )

  const resetAndLoad = () => {
    setSelectedIds([])
    load()
    loadBatches()
  }

  const handleSingle = async (id: string, action: 'select' | 'reject') => {
    try {
      if (action === 'select') await reviewApi.select(id)
      else await reviewApi.reject(id)
      message.success(action === 'select' ? '已标记为选中' : '已淘汰')
      resetAndLoad()
    } catch (error) {
      message.error(getErrorMessage(error, '操作失败'))
    }
  }

  const handleBatch = async (action: 'select' | 'reject') => {
    if (selectedIds.length === 0) {
      message.warning('请先勾选复核记录')
      return
    }
    setActionLoading(true)
    try {
      await reviewApi.batch({ ids: selectedIds, action })
      message.success(`批量${action === 'select' ? '选中' : '淘汰'}完成`)
      setSelectedIds([])
      resetAndLoad()
    } catch (error) {
      message.error(getErrorMessage(error, '批量操作失败'))
    } finally {
      setActionLoading(false)
    }
  }

  const handleApprove = async () => {
    if (selectedIds.length === 0) {
      message.warning('请先勾选复核记录')
      return
    }
    setActionLoading(true)
    try {
      const res: any = await reviewApi.approve(selectedIds)
      const promoted = res?.promoted?.length ?? 0
      const skipped = res?.skipped?.length ?? 0
      message.success(`审批完成：写入重点商机 ${promoted} 条，跳过 ${skipped} 条`)
      setSelectedIds([])
      resetAndLoad()
    } catch (error) {
      message.error(getErrorMessage(error, '审批失败'))
    } finally {
      setActionLoading(false)
    }
  }

  return (
    <Card size="small">
      <div className="filter-bar">
        <Segmented
          value={status ?? 'all'}
          onChange={(value) => {
            const next = String(value)
            setStatus(next === 'all' ? undefined : next)
            setPage(1)
            setSelectedIds([])
          }}
          options={[
            { label: `全部（${allCount}）`, value: 'all' },
            { label: `待复核（${statusCounts.pending || 0}）`, value: 'pending' },
            { label: `已选中（${statusCounts.selected || 0}）`, value: 'selected' },
            { label: `已通过（${statusCounts.approved || 0}）`, value: 'approved' },
            { label: `已淘汰（${statusCounts.rejected || 0}）`, value: 'rejected' },
          ]}
        />
        <Select
          allowClear
          placeholder="导入批次"
          style={{ width: 230 }}
          value={batchId}
          onChange={(value) => {
            setBatchId(value)
            setPage(1)
            setSelectedIds([])
          }}
          options={batches.map((b) => ({
            value: b.id,
            label: `${b.batchName || b.id}（${b.totalCount ?? b.total_count ?? 0} 条）`,
          }))}
        />
        <Input.Search
          allowClear
          placeholder="搜索商机名称"
          style={{ width: 220 }}
          onSearch={(value) => {
            setKeyword(value.trim())
            setPage(1)
          }}
        />
        <div style={{ flex: 1 }} />
        <Button icon={<ReloadOutlined />} onClick={resetAndLoad}>
          刷新
        </Button>
      </div>

      <Space style={{ marginBottom: 12 }} wrap>
        <span style={{ color: '#6b7280' }}>已勾选 {selectedIds.length} 条</span>
        <Button loading={actionLoading} disabled={selectedIds.length === 0} onClick={() => handleBatch('select')}>
          批量选中
        </Button>
        <Popconfirm
          title={`确认淘汰选中的 ${selectedIds.length} 条复核商机？`}
          disabled={selectedIds.length === 0}
          onConfirm={() => handleBatch('reject')}
        >
          <Button danger disabled={selectedIds.length === 0}>
            批量淘汰
          </Button>
        </Popconfirm>
        <Popconfirm
          title={`确认审批通过选中的 ${selectedIds.length} 条？通过后将写入重点商机`}
          disabled={selectedIds.length === 0}
          onConfirm={handleApprove}
        >
          <Button type="primary" disabled={selectedIds.length === 0}>
            批量审批通过
          </Button>
        </Popconfirm>
      </Space>

      <Table
        rowKey="id"
        size="middle"
        loading={loading}
        dataSource={list}
        rowSelection={{
          selectedRowKeys: selectedIds,
          onChange: (keys) => setSelectedIds(keys as string[]),
          getCheckboxProps: (record) => ({
            disabled: record.reviewStatus === 'approved' || record.reviewStatus === 'rejected',
          }),
        }}
        pagination={{
          current: page,
          pageSize,
          total,
          showSizeChanger: true,
          showTotal: (t) => `共 ${t} 条`,
          onChange: (p, ps) => {
            setPage(ps !== pageSize ? 1 : p)
            setPageSize(ps)
            setSelectedIds([])
          },
        }}
        scroll={{ x: 1180 }}
        columns={[
          { title: '商机名称', dataIndex: 'name', width: 220, ellipsis: true },
          { title: '客户名称', dataIndex: 'customerName', width: 170, ellipsis: true },
          { title: '级别', dataIndex: 'level', width: 110, render: (v) => <StatusTag type="level" value={v} /> },
          { title: '阶段', dataIndex: 'stage', width: 150, ellipsis: true },
          { title: '预计金额', dataIndex: 'predictedAmount', width: 130, render: (v) => fmtWanFromYuan(v) },
          { title: '大区', dataIndex: 'region', width: 84 },
          { title: '负责人', dataIndex: 'ownerName', width: 100, render: (v) => v || '-' },
          { title: '主责售前', dataIndex: 'presalesOwner', width: 100, render: (v) => v || '-' },
          {
            title: '所属批次',
            width: 150,
            ellipsis: true,
            render: (_: any, r) => r.batch?.batchName || r.batchId || '-',
          },
          {
            title: '复核状态',
            dataIndex: 'reviewStatus',
            width: 100,
            render: (v) => <StatusTag type="review" value={v} />,
          },
          {
            title: '操作',
            width: 130,
            fixed: 'right',
            render: (_: any, record) => {
              if (record.reviewStatus === 'approved' || record.reviewStatus === 'rejected') return <span>-</span>
              return (
                <Space size={4}>
                  {record.reviewStatus === 'pending' ? (
                    <Button type="link" size="small" onClick={() => handleSingle(record.id, 'select')}>
                      选中
                    </Button>
                  ) : null}
                  <Popconfirm title="确认淘汰该复核商机？" onConfirm={() => handleSingle(record.id, 'reject')}>
                    <Button type="link" size="small" danger>
                      淘汰
                    </Button>
                  </Popconfirm>
                </Space>
              )
            },
          },
        ]}
      />
    </Card>
  )
}

function BatchesPanel() {
  const [list, setList] = useState<ImportBatch[]>([])
  const [loading, setLoading] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const rows = await importBatchApi.list()
      setList(rows || [])
    } catch (error) {
      message.error(getErrorMessage(error, '批次列表加载失败'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  return (
    <Card size="small">
      <div className="filter-bar">
        <span style={{ color: '#6b7280', fontSize: 13 }}>最近 50 个导入 / 升级批次，可按批次清空复核记录。</span>
        <div style={{ flex: 1 }} />
        <Button icon={<ReloadOutlined />} onClick={load}>
          刷新
        </Button>
      </div>
      <Table
        rowKey="id"
        loading={loading}
        dataSource={list}
        pagination={false}
        scroll={{ x: 960 }}
        columns={[
          { title: '批次名称', dataIndex: 'batchName', width: 240, ellipsis: true, render: (v, r: any) => v || r.id },
          { title: '状态', dataIndex: 'status', width: 100, render: (v) => <StatusTag type="batch" value={v} /> },
          { title: '总数', width: 84, render: (_: any, r: any) => r.totalCount ?? r.total_count ?? 0 },
          { title: '成功', width: 84, render: (_: any, r: any) => r.successCount ?? r.success_count ?? 0 },
          { title: '重复跳过', width: 100, render: (_: any, r: any) => r.duplicateCount ?? r.duplicate_count ?? 0 },
          { title: '创建时间', dataIndex: 'createdAt', width: 170, render: (v) => fmtDate(v) },
          {
            title: '操作',
            width: 170,
            fixed: 'right',
            render: (_: any, record: any) => (
              <Space size={4}>
                <Popconfirm
                  title="确认清空该批次的复核记录？重点商机不受影响"
                  onConfirm={async () => {
                    try {
                      const res: any = await importBatchApi.clear(record.id)
                      message.success(`已清空 ${res?.clearedCount ?? 0} 条复核记录`)
                      load()
                    } catch (error) {
                      message.error(getErrorMessage(error, '清空失败'))
                    }
                  }}
                >
                  <Button type="link" size="small" danger>
                    清空批次
                  </Button>
                </Popconfirm>
                {record.status !== 'completed' && record.status !== 'cancelled' ? (
                  <Popconfirm
                    title="确认取消该批次？"
                    onConfirm={async () => {
                      try {
                        await importBatchApi.cancel(record.id)
                        message.success('批次已取消')
                        load()
                      } catch (error) {
                        message.error(getErrorMessage(error, '取消失败'))
                      }
                    }}
                  >
                    <Button type="link" size="small">
                      取消
                    </Button>
                  </Popconfirm>
                ) : null}
              </Space>
            ),
          },
        ]}
      />
    </Card>
  )
}
