import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Button,
  Card,
  Col,
  DatePicker,
  Form,
  Input,
  Modal,
  Popconfirm,
  Row,
  Select,
  Space,
  Table,
  message,
} from 'antd'
import { PlusOutlined, ReloadOutlined } from '@ant-design/icons'
import dayjs from 'dayjs'
import { todoApi } from '../api'
import { PageHeader, StatusTag } from '../components/common'
import type { TodoItem, UserInfo } from '../types'
import {
  PRIORITY_OPTIONS,
  TODO_STATUS_FILTER_OPTIONS,
  fmtDate,
  getErrorMessage,
} from '../utils'

export default function TodosPage() {
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [status, setStatus] = useState<string | undefined>()
  const [priority, setPriority] = useState<string | undefined>()
  const [list, setList] = useState<TodoItem[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)

  const [users, setUsers] = useState<UserInfo[]>([])
  const [opportunities, setOpportunities] = useState<{ id: string; name: string }[]>([])

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<TodoItem | null>(null)
  const [saving, setSaving] = useState(false)
  const [form] = Form.useForm()

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await todoApi.list({
        page,
        pageSize,
        status: status || undefined,
        priority: priority || undefined,
      })
      setList(res.list || [])
      setTotal(res.total || 0)
    } catch (error) {
      message.error(getErrorMessage(error, '待办列表加载失败'))
    } finally {
      setLoading(false)
    }
  }, [page, pageSize, status, priority])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    todoApi
      .users()
      .then((rows) => setUsers(rows || []))
      .catch(() => setUsers([]))
    todoApi
      .opportunities()
      .then((rows) => setOpportunities(rows || []))
      .catch(() => setOpportunities([]))
  }, [])

  const userMap = useMemo(() => {
    const map: Record<string, string> = {}
    users.forEach((u) => {
      map[u.id] = u.name
      map[u.name] = u.name
    })
    return map
  }, [users])

  const openModal = (record?: TodoItem) => {
    setEditing(record || null)
    setModalOpen(true)
    if (record) {
      form.setFieldsValue({
        content: record.content,
        priority: record.priority || 'medium',
        status: record.status || 'pending',
        dueDate: record.dueDate ? dayjs(record.dueDate) : undefined,
        assigneeId: record.assigneeId || undefined,
        opportunityId: record.opportunityId || undefined,
        remark: record.remark || '',
      })
    } else {
      form.resetFields()
      form.setFieldsValue({ priority: 'medium', status: 'pending' })
    }
  }

  const handleSave = async (values: any) => {
    setSaving(true)
    try {
      const payload = {
        ...values,
        dueDate: values.dueDate ? values.dueDate.format('YYYY-MM-DD') : null,
        opportunityId: values.opportunityId || null,
      }
      if (editing) {
        await todoApi.update(editing.id, payload)
        message.success('待办更新成功')
      } else {
        await todoApi.create({ ...payload, type: 'other' })
        message.success('待办创建成功')
      }
      setModalOpen(false)
      load()
    } catch (error) {
      message.error(getErrorMessage(error, '保存待办失败'))
    } finally {
      setSaving(false)
    }
  }

  const quickComplete = async (record: TodoItem) => {
    try {
      await todoApi.update(record.id, { status: 'completed' })
      message.success('已标记为完成')
      load()
    } catch (error) {
      message.error(getErrorMessage(error, '更新状态失败'))
    }
  }

  const handleDelete = async (id: string) => {
    try {
      await todoApi.remove(id)
      message.success('待办已删除')
      load()
    } catch (error) {
      message.error(getErrorMessage(error, '删除失败'))
    }
  }

  return (
    <>
      <PageHeader
        title="待办中心"
        description="商机跟进待办、风险扫描生成的风险处置事项"
        extra={
          <Space>
            <Button icon={<ReloadOutlined />} onClick={load}>
              刷新
            </Button>
            <Button type="primary" icon={<PlusOutlined />} onClick={() => openModal()}>
              新建待办
            </Button>
          </Space>
        }
      />

      <Card size="small">
        <div className="filter-bar">
          <Select
            allowClear
            placeholder="状态"
            style={{ width: 140 }}
            options={TODO_STATUS_FILTER_OPTIONS}
            value={status}
            onChange={(value) => {
              setStatus(value)
              setPage(1)
            }}
          />
          <Select
            allowClear
            placeholder="优先级"
            style={{ width: 120 }}
            options={PRIORITY_OPTIONS}
            value={priority}
            onChange={(value) => {
              setPriority(value)
              setPage(1)
            }}
          />
          <Button
            onClick={() => {
              setStatus(undefined)
              setPriority(undefined)
              setPage(1)
            }}
          >
            重置
          </Button>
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
            showTotal: (t) => `共 ${t} 条`,
            onChange: (p, ps) => {
              setPage(ps !== pageSize ? 1 : p)
              setPageSize(ps)
            },
          }}
          columns={[
            { title: '待办内容', dataIndex: 'content', width: 280, ellipsis: { showTitle: true } },
            { title: '优先级', dataIndex: 'priority', width: 88, render: (v) => <StatusTag type="priority" value={v} /> },
            { title: '状态', dataIndex: 'status', width: 96, render: (v) => <StatusTag type="todo" value={v} /> },
            {
              title: '截止日期',
              dataIndex: 'dueDate',
              width: 140,
              render: (v, record) => (
                <span className={record.isOverdue ? 'todo-overdue' : ''}>
                  {v || '-'}
                  {record.isOverdue ? '（逾期）' : ''}
                </span>
              ),
            },
            {
              title: '责任人',
              dataIndex: 'assigneeId',
              width: 100,
              render: (v) => (v ? userMap[v] || v : '-'),
            },
            {
              title: '关联商机',
              width: 160,
              ellipsis: true,
              render: (_: any, r) => r.opportunity?.name || '-',
            },
            { title: '风险类型', dataIndex: 'riskTypeLabel', width: 120, render: (v) => v || '-' },
            { title: '创建时间', dataIndex: 'createdAt', width: 130, render: (v) => fmtDate(v, 'YYYY-MM-DD') },
            {
              title: '操作',
              width: 170,
              fixed: 'right',
              render: (_: any, record) => (
                <Space size={2}>
                  {record.status !== 'completed' && record.status !== 'cancelled' ? (
                    <Button type="link" size="small" onClick={() => quickComplete(record)}>
                      完成
                    </Button>
                  ) : null}
                  <Button type="link" size="small" onClick={() => openModal(record)}>
                    编辑
                  </Button>
                  <Popconfirm title="确认删除该待办？" onConfirm={() => handleDelete(record.id)}>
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
        title={editing ? '编辑待办' : '新建待办'}
        onCancel={() => setModalOpen(false)}
        onOk={() => form.submit()}
        confirmLoading={saving}
        width={620}
        forceRender
      >
        <Form form={form} layout="vertical" onFinish={handleSave} style={{ marginTop: 8 }}>
          <Form.Item name="content" label="待办内容" rules={[{ required: true, message: '请输入待办内容' }]}>
            <Input.TextArea rows={3} placeholder="请输入待办事项" />
          </Form.Item>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="priority" label="优先级">
                <Select options={PRIORITY_OPTIONS} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="status" label="状态">
                <Select options={TODO_STATUS_FILTER_OPTIONS} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="dueDate" label="截止日期">
                <DatePicker style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="assigneeId" label="责任人">
                <Select
                  allowClear
                  showSearch
                  optionFilterProp="label"
                  options={users.map((u) => ({ value: u.id, label: u.name }))}
                  placeholder="选择责任人"
                />
              </Form.Item>
            </Col>
            <Col span={24}>
              <Form.Item name="opportunityId" label="关联商机">
                <Select
                  allowClear
                  showSearch
                  optionFilterProp="label"
                  options={opportunities.map((o) => ({ value: o.id, label: o.name }))}
                  placeholder="选择关联商机（可选）"
                />
              </Form.Item>
            </Col>
            <Col span={24}>
              <Form.Item name="remark" label="备注">
                <Input.TextArea rows={2} />
              </Form.Item>
            </Col>
          </Row>
        </Form>
      </Modal>
    </>
  )
}
