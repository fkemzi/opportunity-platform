import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Button,
  Card,
  Col,
  Form,
  Input,
  InputNumber,
  Modal,
  Pagination,
  Popconfirm,
  Row,
  Select,
  Space,
  Table,
  Tabs,
  Upload,
  message,
} from 'antd'
import type { ColDef } from 'ag-grid-community'
import { DownloadOutlined, ReloadOutlined, UploadOutlined } from '@ant-design/icons'
import { normalApi, userApi } from '../api'
import { useAuth } from '../auth'
import { DataGrid, PageHeader, StatusTag } from '../components/common'
import type { Opportunity, UserInfo } from '../types'
import {
  LEVEL_OPTIONS,
  REGION_OPTIONS,
  STAGE_OPTIONS,
  fmtDate,
  fmtNum,
  getErrorMessage,
} from '../utils'

export default function NormalOpportunitiesPage() {
  const { user } = useAuth()
  const isAdmin = user?.role === 'admin'
  const [tab, setTab] = useState('list')

  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [keyword, setKeyword] = useState('')
  const [stage, setStage] = useState<string | undefined>()
  const [region, setRegion] = useState<string | undefined>()
  const [list, setList] = useState<Opportunity[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)
  const [uploading, setUploading] = useState(false)

  const [users, setUsers] = useState<UserInfo[]>([])
  const [editOpen, setEditOpen] = useState(false)
  const [editing, setEditing] = useState<Opportunity | null>(null)
  const [saving, setSaving] = useState(false)
  const [form] = Form.useForm()

  const [promoting, setPromoting] = useState<Opportunity | null>(null)
  const [promoteRemarks, setPromoteRemarks] = useState('')
  const [promoteLoading, setPromoteLoading] = useState(false)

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
      const res = await normalApi.list({
        page,
        pageSize,
        keyword: keyword || undefined,
        stage: stage || undefined,
        region: region || undefined,
      })
      setList(res.list || [])
      setTotal(res.total || 0)
    } catch (error) {
      message.error(getErrorMessage(error, '普通商机列表加载失败'))
    } finally {
      setLoading(false)
    }
  }, [page, pageSize, keyword, stage, region])

  useEffect(() => {
    if (tab === 'list') load()
  }, [tab, load])

  const ownerOptions = useMemo(() => {
    if (isAdmin) return users.map((u) => ({ value: u.id, label: `${u.name}（${u.employeeId}）` }))
    return user ? [{ value: user.id, label: `${user.name}（${user.employeeId}）` }] : []
  }, [users, user, isAdmin])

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
      form.setFieldsValue({ level: 'C', stage: STAGE_OPTIONS[0]?.value, ownerId: user?.id })
    }
  }

  const handleSave = async (values: any) => {
    setSaving(true)
    try {
      const ownerId = values.ownerId || user?.id
      const ownerName = users.find((u) => u.id === ownerId)?.name || (ownerId === user?.id ? user?.name : undefined)
      const payload = { ...values, ownerId, ownerName }
      if (editing) {
        await normalApi.update(editing.id, payload)
        message.success('普通商机更新成功')
      } else {
        await normalApi.create(payload)
        message.success('普通商机创建成功')
      }
      setEditOpen(false)
      load()
    } catch (error) {
      message.error(getErrorMessage(error, '保存失败'))
    } finally {
      setSaving(false)
    }
  }

  const handlePromote = async () => {
    if (!promoting) return
    setPromoteLoading(true)
    try {
      await normalApi.promote(promoting.id, promoteRemarks.trim() || undefined)
      message.success('已升级为重点商机，并写入复核池')
      setPromoting(null)
      setPromoteRemarks('')
      load()
    } catch (error) {
      message.error(getErrorMessage(error, '升级失败'))
    } finally {
      setPromoteLoading(false)
    }
  }

  const handleDelete = async (id: string) => {
    try {
      await normalApi.remove(id)
      message.success('已删除')
      load()
    } catch (error) {
      message.error(getErrorMessage(error, '删除失败'))
    }
  }

  const handleImport = async (file: File) => {
    setUploading(true)
    try {
      await normalApi.uploadImport(file)
      message.success(`文件 ${file.name} 导入完成`)
      setPage(1)
      load()
    } catch (error) {
      message.error(getErrorMessage(error, '导入失败'))
    } finally {
      setUploading(false)
    }
  }

  const columnDefs = useMemo<ColDef<Opportunity>[]>(
    () => [
      { field: 'name', headerName: '商机名称', minWidth: 220, flex: 2, cellStyle: { fontWeight: 500 } },
      { field: 'customerName', headerName: '客户名称', minWidth: 160, flex: 1.4 },
      {
        field: 'level',
        headerName: '级别',
        minWidth: 110,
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
        minWidth: 118,
        type: 'rightAligned',
        valueGetter: (p) => Number(p.data?.predictedAmount || 0) / 10000,
        valueFormatter: (p) => fmtNum(p.value),
      },
      {
        headerName: '毛利率%',
        minWidth: 90,
        type: 'rightAligned',
        field: 'grossMarginRate',
        valueFormatter: (p) => (p.value == null ? '-' : `${p.value}`),
      },
      { field: 'expectedCloseDate', headerName: '预计签约', minWidth: 110, valueFormatter: (p) => p.value || '-' },
      {
        field: 'createdAt',
        headerName: '创建时间',
        minWidth: 140,
        valueFormatter: (p) => fmtDate(p.value, 'YYYY-MM-DD'),
      },
      {
        headerName: '操作',
        minWidth: 180,
        width: 180,
        flex: 0,
        pinned: 'right',
        sortable: false,
        cellRenderer: (p: any) => {
          const row = p.data as Opportunity
          return (
            <Space size={2}>
              <Button type="link" size="small" onClick={() => openEdit(row)}>
                编辑
              </Button>
              <Button
                type="link"
                size="small"
                onClick={() => {
                  setPromoting(row)
                  setPromoteRemarks('')
                }}
              >
                升级
              </Button>
              <Popconfirm title="确认删除该普通商机？" onConfirm={() => handleDelete(row.id)}>
                <Button type="link" size="small" danger>
                  删除
                </Button>
              </Popconfirm>
            </Space>
          )
        },
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  )

  return (
    <>
      <PageHeader
        title="普通商机"
        description="普通商机维护、Excel 导入与一键升级为重点商机"
        extra={
          <Space>
            <Button icon={<DownloadOutlined />} onClick={() => normalApi.template().catch((e) => message.error(getErrorMessage(e)))}>
              下载导入模板
            </Button>
            <Upload
              accept=".xlsx,.xls"
              showUploadList={false}
              beforeUpload={(file) => {
                handleImport(file as File)
                return false
              }}
            >
              <Button icon={<UploadOutlined />} loading={uploading}>
                导入 Excel
              </Button>
            </Upload>
            <Button type="primary" onClick={() => openEdit()}>
              新建普通商机
            </Button>
          </Space>
        }
      />

      <Tabs activeKey={tab} onChange={setTab} items={[
        {
          key: 'list',
          label: '普通商机列表',
          children: (
            <Card size="small">
              <div className="filter-bar">
                <Input.Search
                  allowClear
                  placeholder="搜索商机名称"
                  style={{ width: 240 }}
                  onSearch={(value) => {
                    setKeyword(value.trim())
                    setPage(1)
                  }}
                />
                <Select
                  allowClear
                  placeholder="阶段"
                  style={{ width: 190 }}
                  options={STAGE_OPTIONS}
                  value={stage}
                  onChange={(value) => {
                    setStage(value)
                    setPage(1)
                  }}
                />
                <Select
                  allowClear
                  placeholder="大区"
                  style={{ width: 120 }}
                  options={REGION_OPTIONS}
                  value={region}
                  onChange={(value) => {
                    setRegion(value)
                    setPage(1)
                  }}
                />
                <Button
                  onClick={() => {
                    setKeyword('')
                    setStage(undefined)
                    setRegion(undefined)
                    setPage(1)
                  }}
                >
                  重置
                </Button>
                <div style={{ flex: 1 }} />
                <Button icon={<ReloadOutlined />} onClick={load}>
                  刷新
                </Button>
              </div>
              <DataGrid<Opportunity>
                rowData={list}
                columnDefs={columnDefs}
                loading={loading}
                height={540}
                getRowId={(p) => p.data.id}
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
          ),
        },
        { key: 'logs', label: '升级记录', children: <PromotionLogsPanel /> },
      ]} />

      <Modal
        open={editOpen}
        title={editing ? `编辑普通商机 · ${editing.name}` : '新建普通商机'}
        onCancel={() => setEditOpen(false)}
        onOk={() => form.submit()}
        confirmLoading={saving}
        width={760}
        forceRender
      >
        <Form form={form} layout="vertical" onFinish={handleSave} style={{ marginTop: 8 }}>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="name" label="商机名称" rules={[{ required: true, message: '请输入商机名称' }]}>
                <Input />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="customerName" label="客户名称">
                <Input />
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
              <Form.Item name="region" label="大区">
                <Select allowClear options={REGION_OPTIONS} />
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
              <Form.Item name="expectedCloseDate" label="预计签约日期">
                <Input placeholder="YYYY-MM-DD" />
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
              <Form.Item name="ownerId" label="负责人" rules={[{ required: true, message: '请选择负责人' }]}>
                <Select showSearch optionFilterProp="label" options={ownerOptions} disabled={!isAdmin} />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="presalesOwner" label="主责售前">
                <Input />
              </Form.Item>
            </Col>
            <Col span={16}>
              <Form.Item name="products" label="产品">
                <Input placeholder="多个产品用逗号分隔" />
              </Form.Item>
            </Col>
            <Col span={24}>
              <Form.Item name="currentProgress" label="当前进展">
                <Input.TextArea rows={2} />
              </Form.Item>
            </Col>
          </Row>
        </Form>
      </Modal>

      <Modal
        open={!!promoting}
        title={`升级为重点商机 · ${promoting?.name || ''}`}
        onCancel={() => setPromoting(null)}
        onOk={handlePromote}
        confirmLoading={promoteLoading}
        okText="确认升级"
      >
        <p style={{ color: '#6b7280' }}>
          升级后该商机将从普通商机列表移出，标记为重点商机，并同步进入复核流水线（待复核）。
        </p>
        <Input.TextArea
          rows={3}
          placeholder="升级备注（可选）"
          value={promoteRemarks}
          onChange={(e) => setPromoteRemarks(e.target.value)}
        />
      </Modal>
    </>
  )
}

function PromotionLogsPanel() {
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [list, setList] = useState<any[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await normalApi.promotionLogs({ page, pageSize })
      setList(res.list || [])
      setTotal(res.total || 0)
    } catch (error) {
      message.error(getErrorMessage(error, '升级记录加载失败'))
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
          { title: '商机名称', dataIndex: 'opportunityName', ellipsis: true },
          { title: '客户名称', dataIndex: 'customerName', ellipsis: true },
          { title: '操作人', dataIndex: 'operatorName', width: 120, render: (v, r: any) => r.operator?.name || v || '-' },
          { title: '升级时间', dataIndex: 'promotedAt', width: 170, render: (v) => fmtDate(v) },
          { title: '备注', dataIndex: 'remarks', ellipsis: true, render: (v) => v || '-' },
        ]}
      />
    </Card>
  )
}
