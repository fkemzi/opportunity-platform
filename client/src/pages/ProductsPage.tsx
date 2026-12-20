import { useCallback, useEffect, useState } from 'react'
import {
  Button,
  Card,
  Form,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Select,
  Space,
  Switch,
  Table,
  Tag,
  message,
} from 'antd'
import { PlusOutlined, ReloadOutlined } from '@ant-design/icons'
import { productApi } from '../api'
import { PageHeader } from '../components/common'
import type { Product } from '../types'
import { fmtDate, fmtMoney, getErrorMessage } from '../utils'

const CATEGORY_OPTIONS = [
  '网络设备',
  '服务器',
  '存储',
  '安全',
  '云服务',
  '软件平台',
  '集成服务',
  '运维服务',
].map((v) => ({ value: v, label: v }))

export default function ProductsPage() {
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [keyword, setKeyword] = useState('')
  const [keywordInput, setKeywordInput] = useState('')
  const [list, setList] = useState<Product[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<Product | null>(null)
  const [saving, setSaving] = useState(false)
  const [form] = Form.useForm()

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await productApi.list({ page, pageSize, keyword: keyword || undefined })
      setList(res.list || [])
      setTotal(res.total || 0)
    } catch (error) {
      message.error(getErrorMessage(error, '销售品列表加载失败'))
    } finally {
      setLoading(false)
    }
  }, [page, pageSize, keyword])

  useEffect(() => {
    load()
  }, [load])

  const openModal = (record?: Product) => {
    setEditing(record || null)
    setModalOpen(true)
    if (record) {
      form.setFieldsValue({
        name: record.name,
        sku: record.sku,
        category: record.category || undefined,
        spec: record.spec || '',
        unit: record.unit || '',
        price: Number(record.price) || 0,
        cost: Number(record.cost) || 0,
        description: record.description || '',
        isMain: !!record.isMain,
      })
    } else {
      form.resetFields()
      form.setFieldsValue({ price: 0, cost: 0, isMain: false })
    }
  }

  const handleSave = async () => {
    const values = await form.validateFields()
    setSaving(true)
    try {
      const payload = { ...values, isMain: values.isMain ? 1 : 0 }
      if (editing) {
        await productApi.update(editing.id, payload)
        message.success('销售品已更新')
      } else {
        await productApi.create(payload)
        message.success('销售品已创建')
      }
      setModalOpen(false)
      load()
    } catch (error) {
      message.error(getErrorMessage(error, '保存销售品失败'))
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (id: string) => {
    try {
      await productApi.remove(id)
      message.success('销售品已删除')
      load()
    } catch (error) {
      message.error(getErrorMessage(error, '删除销售品失败'))
    }
  }

  return (
    <>
      <PageHeader
        title="销售品管理"
        description="维护可售产品与服务的 SKU、价格、成本与毛利率"
        extra={
          <Space>
            <Button icon={<ReloadOutlined />} onClick={load}>
              刷新
            </Button>
            <Button type="primary" icon={<PlusOutlined />} onClick={() => openModal()}>
              新建销售品
            </Button>
          </Space>
        }
      />

      <Card size="small">
        <div className="filter-bar">
          <Space wrap>
            <Input.Search
              allowClear
              placeholder="搜索名称或 SKU"
              style={{ width: 240 }}
              value={keywordInput}
              onChange={(e) => setKeywordInput(e.target.value)}
              onSearch={(value) => {
                setKeyword(value.trim())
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
            { title: '销售品名称', dataIndex: 'name', width: 220, ellipsis: { showTitle: true } },
            { title: 'SKU', dataIndex: 'sku', width: 140 },
            { title: '类目', dataIndex: 'category', width: 110, render: (v) => v || '-' },
            { title: '规格', dataIndex: 'spec', width: 160, ellipsis: { showTitle: true }, render: (v) => v || '-' },
            { title: '单位', dataIndex: 'unit', width: 80, render: (v) => v || '-' },
            { title: '价格（元）', dataIndex: 'price', width: 120, render: (v) => fmtMoney(v) },
            { title: '成本（元）', dataIndex: 'cost', width: 120, render: (v) => fmtMoney(v) },
            {
              title: '毛利率',
              dataIndex: 'profitRate',
              width: 100,
              render: (v) => {
                const n = Number(v)
                if (!Number.isFinite(n)) return '-'
                return <Tag color={n >= 20 ? 'green' : n >= 10 ? 'orange' : 'red'}>{n.toFixed(2)}%</Tag>
              },
            },
            {
              title: '主推',
              dataIndex: 'isMain',
              width: 80,
              render: (v) => (v ? <Tag color="blue">主推</Tag> : '-'),
            },
            { title: '创建时间', dataIndex: 'createdAt', width: 150, render: (v) => fmtDate(v) },
            {
              title: '操作',
              width: 130,
              fixed: 'right',
              render: (_, record) => (
                <Space size={4}>
                  <Button type="link" size="small" onClick={() => openModal(record)}>
                    编辑
                  </Button>
                  <Popconfirm title="确认删除该销售品？（软删除）" onConfirm={() => handleDelete(record.id)}>
                    <Button type="link" size="small" danger>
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
        open={modalOpen}
        title={editing ? '编辑销售品' : '新建销售品'}
        onCancel={() => setModalOpen(false)}
        onOk={handleSave}
        confirmLoading={saving}
        destroyOnClose
      >
        <Form form={form} layout="vertical" style={{ marginTop: 8 }}>
          <Space size={12} style={{ display: 'flex' }}>
            <Form.Item
              name="name"
              label="名称"
              rules={[{ required: true, message: '请输入名称' }]}
              style={{ flex: 1 }}
            >
              <Input placeholder="销售品名称" />
            </Form.Item>
            <Form.Item name="sku" label="SKU" rules={[{ required: true, message: '请输入 SKU' }]} style={{ flex: 1 }}>
              <Input placeholder="唯一编码" />
            </Form.Item>
          </Space>
          <Space size={12} style={{ display: 'flex' }}>
            <Form.Item name="category" label="类目" style={{ flex: 1 }}>
              <Select allowClear options={CATEGORY_OPTIONS} placeholder="选择类目" />
            </Form.Item>
            <Form.Item name="spec" label="规格" style={{ flex: 1 }}>
              <Input placeholder="如 2U 机架式" />
            </Form.Item>
            <Form.Item name="unit" label="单位" style={{ width: 90 }}>
              <Input placeholder="台/套" />
            </Form.Item>
          </Space>
          <Space size={12} style={{ display: 'flex' }}>
            <Form.Item name="price" label="价格（元）" style={{ flex: 1 }}>
              <InputNumber min={0} precision={2} style={{ width: '100%' }} />
            </Form.Item>
            <Form.Item name="cost" label="成本（元）" style={{ flex: 1 }}>
              <InputNumber min={0} precision={2} style={{ width: '100%' }} />
            </Form.Item>
            <Form.Item name="isMain" label="主推产品" valuePropName="checked" style={{ width: 100 }}>
              <Switch />
            </Form.Item>
          </Space>
          <Form.Item name="description" label="描述">
            <Input.TextArea rows={2} placeholder="销售品说明（可选）" />
          </Form.Item>
        </Form>
      </Modal>
    </>
  )
}
