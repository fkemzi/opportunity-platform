import { useCallback, useEffect, useState } from 'react'
import {
  Button,
  Card,
  Form,
  Input,
  Modal,
  Popconfirm,
  Select,
  Space,
  Table,
  Tag,
  message,
} from 'antd'
import { KeyOutlined, PlusOutlined, ReloadOutlined } from '@ant-design/icons'
import { userApi } from '../api'
import { useAuth } from '../auth'
import { PageHeader } from '../components/common'
import type { UserInfo } from '../types'
import { fmtDate, getErrorMessage } from '../utils'

const ROLE_OPTIONS = [
  { value: 'admin', label: '管理员' },
  { value: 'user', label: '普通用户' },
]

export default function UsersPage() {
  const { user: currentUser } = useAuth()
  const [list, setList] = useState<UserInfo[]>([])
  const [loading, setLoading] = useState(false)

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<UserInfo | null>(null)
  const [saving, setSaving] = useState(false)
  const [form] = Form.useForm()

  const [resetOpen, setResetOpen] = useState(false)
  const [resetTarget, setResetTarget] = useState<UserInfo | null>(null)
  const [resetting, setResetting] = useState(false)
  const [resetForm] = Form.useForm()

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const rows = await userApi.list()
      setList(rows || [])
    } catch (error) {
      message.error(getErrorMessage(error, '用户列表加载失败'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const openModal = (record?: UserInfo) => {
    setEditing(record || null)
    setModalOpen(true)
    if (record) {
      form.setFieldsValue({
        employeeId: record.employeeId,
        name: record.name,
        phone: record.phone || '',
        email: record.email || '',
        department: record.department || '',
        role: record.role || 'user',
        status: record.status ?? 1,
      })
    } else {
      form.resetFields()
      form.setFieldsValue({ role: 'user', status: 1 })
    }
  }

  const handleSave = async () => {
    const values = await form.validateFields()
    setSaving(true)
    try {
      if (editing) {
        await userApi.update(editing.id, {
          name: values.name,
          phone: values.phone || null,
          email: values.email || null,
          department: values.department || null,
          role: values.role,
          status: values.status,
        })
        message.success('用户已更新')
      } else {
        await userApi.create({
          employeeId: values.employeeId,
          password: values.password,
          name: values.name,
          phone: values.phone || undefined,
          email: values.email || undefined,
          department: values.department || undefined,
          role: values.role || 'user',
        })
        message.success('用户已创建')
      }
      setModalOpen(false)
      load()
    } catch (error) {
      message.error(getErrorMessage(error, '保存用户失败'))
    } finally {
      setSaving(false)
    }
  }

  const handleReset = async () => {
    const values = await resetForm.validateFields()
    if (!resetTarget) return
    setResetting(true)
    try {
      await userApi.resetPassword(resetTarget.id, values.password)
      message.success('密码已重置')
      setResetOpen(false)
    } catch (error) {
      message.error(getErrorMessage(error, '重置密码失败'))
    } finally {
      setResetting(false)
    }
  }

  const handleDelete = async (id: string) => {
    try {
      await userApi.remove(id)
      message.success('用户已删除')
      load()
    } catch (error) {
      message.error(getErrorMessage(error, '删除用户失败'))
    }
  }

  return (
    <>
      <PageHeader
        title="用户管理"
        description="维护平台账号、角色与启停状态（仅管理员）"
        extra={
          <Space>
            <Button icon={<ReloadOutlined />} loading={loading} onClick={load}>
              刷新
            </Button>
            <Button type="primary" icon={<PlusOutlined />} onClick={() => openModal()}>
              新建用户
            </Button>
          </Space>
        }
      />

      <Card size="small">
        <Table
          rowKey="id"
          loading={loading}
          dataSource={list}
          scroll={{ x: 1000 }}
          pagination={{ pageSize: 20, showTotal: (t) => `共 ${t} 人` }}
          columns={[
            { title: '工号', dataIndex: 'employeeId', width: 110, render: (v) => <span className="mono">{v}</span> },
            { title: '姓名', dataIndex: 'name', width: 110 },
            {
              title: '角色',
              dataIndex: 'role',
              width: 100,
              render: (v) => <Tag color={v === 'admin' ? 'blue' : 'default'}>{v === 'admin' ? '管理员' : '普通用户'}</Tag>,
            },
            { title: '部门', dataIndex: 'department', width: 130, render: (v) => v || '-' },
            { title: '手机号', dataIndex: 'phone', width: 130, render: (v) => v || '-' },
            { title: '邮箱', dataIndex: 'email', width: 180, ellipsis: { showTitle: true }, render: (v) => v || '-' },
            {
              title: '状态',
              dataIndex: 'status',
              width: 84,
              render: (v) => (Number(v) === 1 ? <Tag color="green">启用</Tag> : <Tag>禁用</Tag>),
            },
            { title: '最近登录', dataIndex: 'lastLoginAt', width: 150, render: (v) => fmtDate(v) },
            { title: '创建时间', dataIndex: 'createdAt', width: 150, render: (v) => fmtDate(v) },
            {
              title: '操作',
              width: 200,
              fixed: 'right',
              render: (_, record) => (
                <Space size={4}>
                  <Button type="link" size="small" onClick={() => openModal(record)}>
                    编辑
                  </Button>
                  <Button
                    type="link"
                    size="small"
                    icon={<KeyOutlined />}
                    onClick={() => {
                      setResetTarget(record)
                      resetForm.resetFields()
                      setResetOpen(true)
                    }}
                  >
                    重置密码
                  </Button>
                  {record.id === currentUser?.id ? null : (
                    <Popconfirm title={`确认删除用户「${record.name}」？`} onConfirm={() => handleDelete(record.id)}>
                      <Button type="link" size="small" danger>
                        删除
                      </Button>
                    </Popconfirm>
                  )}
                </Space>
              ),
            },
          ]}
        />
      </Card>

      <Modal
        open={modalOpen}
        title={editing ? '编辑用户' : '新建用户'}
        onCancel={() => setModalOpen(false)}
        onOk={handleSave}
        confirmLoading={saving}
        destroyOnClose
      >
        <Form form={form} layout="vertical" style={{ marginTop: 8 }}>
          <Space size={12} style={{ display: 'flex' }}>
            <Form.Item
              name="employeeId"
              label="工号"
              rules={[{ required: true, message: '请输入工号' }]}
              style={{ flex: 1 }}
            >
              <Input placeholder="登录账号" disabled={!!editing} />
            </Form.Item>
            <Form.Item
              name="name"
              label="姓名"
              rules={[{ required: true, message: '请输入姓名' }]}
              style={{ flex: 1 }}
            >
              <Input placeholder="真实姓名" />
            </Form.Item>
          </Space>
          {!editing ? (
            <Form.Item
              name="password"
              label="初始密码"
              rules={[
                { required: true, message: '请输入初始密码' },
                { min: 6, message: '密码至少 6 位' },
              ]}
            >
              <Input.Password placeholder="至少 6 位" />
            </Form.Item>
          ) : null}
          <Space size={12} style={{ display: 'flex' }}>
            <Form.Item name="department" label="部门" style={{ flex: 1 }}>
              <Input placeholder="可选" />
            </Form.Item>
            <Form.Item name="phone" label="手机号" style={{ flex: 1 }}>
              <Input placeholder="可选" />
            </Form.Item>
          </Space>
          <Form.Item name="email" label="邮箱" rules={[{ type: 'email', message: '邮箱格式不正确' }]}>
            <Input placeholder="可选" />
          </Form.Item>
          <Space size={12} style={{ display: 'flex' }}>
            <Form.Item name="role" label="角色" style={{ flex: 1 }}>
              <Select options={ROLE_OPTIONS} />
            </Form.Item>
            {editing ? (
              <Form.Item name="status" label="状态" style={{ flex: 1 }}>
                <Select
                  options={[
                    { value: 1, label: '启用' },
                    { value: 0, label: '禁用' },
                  ]}
                />
              </Form.Item>
            ) : null}
          </Space>
        </Form>
      </Modal>

      <Modal
        open={resetOpen}
        title={`重置密码${resetTarget ? ` · ${resetTarget.name}（${resetTarget.employeeId}）` : ''}`}
        onCancel={() => setResetOpen(false)}
        onOk={handleReset}
        confirmLoading={resetting}
        destroyOnClose
      >
        <Form form={resetForm} layout="vertical" style={{ marginTop: 8 }}>
          <Form.Item
            name="password"
            label="新密码"
            rules={[
              { required: true, message: '请输入新密码' },
              { min: 6, message: '密码至少 6 位' },
            ]}
          >
            <Input.Password placeholder="至少 6 位" />
          </Form.Item>
        </Form>
      </Modal>
    </>
  )
}
