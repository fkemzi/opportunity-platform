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
import { customFieldApi } from '../api'
import { PageHeader } from '../components/common'
import type { CustomField } from '../types'
import { getErrorMessage } from '../utils'

const FIELD_TYPE_OPTIONS = [
  { value: 'text', label: '单行文本' },
  { value: 'rich_text', label: '多行文本' },
  { value: 'number', label: '数字' },
  { value: 'select', label: '单选' },
  { value: 'multi_select', label: '多选' },
  { value: 'date', label: '日期' },
  { value: 'person', label: '人员' },
]

const FIELD_TYPE_LABELS: Record<string, string> = Object.fromEntries(
  FIELD_TYPE_OPTIONS.map((o) => [o.value, o.label])
)

function optionsToText(options: any): string {
  if (!options) return ''
  if (Array.isArray(options)) {
    return options
      .map((o) => (typeof o === 'string' ? o : o?.label ?? o?.value ?? ''))
      .filter(Boolean)
      .join(',')
  }
  if (typeof options === 'string') return options
  return ''
}

export default function CustomFieldsPage() {
  const [list, setList] = useState<CustomField[]>([])
  const [loading, setLoading] = useState(false)

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<CustomField | null>(null)
  const [saving, setSaving] = useState(false)
  const [form] = Form.useForm()

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const rows = await customFieldApi.list()
      setList(rows || [])
    } catch (error) {
      message.error(getErrorMessage(error, '自定义字段加载失败'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const openModal = (record?: CustomField) => {
    setEditing(record || null)
    setModalOpen(true)
    if (record) {
      form.setFieldsValue({
        fieldName: record.fieldName,
        fieldCode: record.fieldCode,
        fieldType: record.fieldType,
        defaultValue: record.defaultValue || '',
        options: optionsToText(record.options),
        displayOrder: record.displayOrder ?? 0,
        width: record.width ?? 150,
        isRequired: !!record.isRequired,
        isFilterable: !!record.isFilterable,
      })
    } else {
      form.resetFields()
      form.setFieldsValue({ fieldType: 'text', displayOrder: 0, width: 150, isRequired: false, isFilterable: true })
    }
  }

  const handleSave = async () => {
    const values = await form.validateFields()
    setSaving(true)
    try {
      const optionList = String(values.options || '')
        .split(/[,，\n]/)
        .map((s: string) => s.trim())
        .filter(Boolean)
      const payload: Record<string, any> = {
        fieldName: values.fieldName,
        fieldCode: values.fieldCode,
        fieldType: values.fieldType,
        defaultValue: values.defaultValue || null,
        options: ['select', 'multi_select'].includes(values.fieldType) && optionList.length ? optionList : null,
        displayOrder: values.displayOrder ?? 0,
        width: values.width ?? 150,
        isRequired: values.isRequired ? 1 : 0,
        isFilterable: values.isFilterable ? 1 : 0,
      }
      if (editing) {
        await customFieldApi.update(editing.id, payload)
        message.success('字段已更新')
      } else {
        await customFieldApi.create(payload)
        message.success('字段已创建')
      }
      setModalOpen(false)
      load()
    } catch (error) {
      message.error(getErrorMessage(error, '保存字段失败'))
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (id: string) => {
    try {
      await customFieldApi.remove(id)
      message.success('字段已删除')
      load()
    } catch (error) {
      message.error(getErrorMessage(error, '删除字段失败'))
    }
  }

  return (
    <>
      <PageHeader
        title="自定义字段"
        description="扩展商机属性字段，可在导入与规则判定中通过 cf:字段编码 引用"
        extra={
          <Space>
            <Button icon={<ReloadOutlined />} loading={loading} onClick={load}>
              刷新
            </Button>
            <Button type="primary" icon={<PlusOutlined />} onClick={() => openModal()}>
              新建字段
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
          pagination={false}
          columns={[
            { title: '字段名称', dataIndex: 'fieldName', width: 160, ellipsis: { showTitle: true } },
            {
              title: '字段编码',
              dataIndex: 'fieldCode',
              width: 150,
              render: (v) => <span className="mono">{v}</span>,
            },
            {
              title: '类型',
              dataIndex: 'fieldType',
              width: 100,
              render: (v) => <Tag>{FIELD_TYPE_LABELS[v] || v}</Tag>,
            },
            {
              title: '选项',
              dataIndex: 'options',
              width: 220,
              ellipsis: { showTitle: true },
              render: (v) => optionsToText(v) || '-',
            },
            { title: '默认值', dataIndex: 'defaultValue', width: 120, render: (v) => v || '-' },
            {
              title: '必填',
              dataIndex: 'isRequired',
              width: 76,
              render: (v) => (v ? <Tag color="red">必填</Tag> : '-'),
            },
            {
              title: '可筛选',
              dataIndex: 'isFilterable',
              width: 80,
              render: (v) => (v ? <Tag color="blue">是</Tag> : '-'),
            },
            { title: '排序', dataIndex: 'displayOrder', width: 76 },
            { title: '列宽', dataIndex: 'width', width: 76 },
            {
              title: '操作',
              width: 130,
              fixed: 'right',
              render: (_, record) => (
                <Space size={4}>
                  <Button type="link" size="small" onClick={() => openModal(record)}>
                    编辑
                  </Button>
                  <Popconfirm title="确认删除该字段？（软删除）" onConfirm={() => handleDelete(record.id)}>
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
        title={editing ? '编辑自定义字段' : '新建自定义字段'}
        onCancel={() => setModalOpen(false)}
        onOk={handleSave}
        confirmLoading={saving}
        destroyOnClose
      >
        <Form form={form} layout="vertical" style={{ marginTop: 8 }}>
          <Space size={12} style={{ display: 'flex' }}>
            <Form.Item
              name="fieldName"
              label="字段名称"
              rules={[{ required: true, message: '请输入字段名称' }]}
              style={{ flex: 1 }}
            >
              <Input placeholder="如：预算是否批复" />
            </Form.Item>
            <Form.Item
              name="fieldCode"
              label="字段编码"
              rules={[
                { required: true, message: '请输入字段编码' },
                { pattern: /^[a-zA-Z][a-zA-Z0-9_]*$/, message: '以字母开头，可含字母数字下划线' },
              ]}
              style={{ flex: 1 }}
            >
              <Input placeholder="如 budgetApproved" disabled={!!editing} />
            </Form.Item>
          </Space>
          <Space size={12} style={{ display: 'flex' }}>
            <Form.Item name="fieldType" label="字段类型" rules={[{ required: true }]} style={{ flex: 1 }}>
              <Select options={FIELD_TYPE_OPTIONS} />
            </Form.Item>
            <Form.Item name="defaultValue" label="默认值" style={{ flex: 1 }}>
              <Input placeholder="可选" />
            </Form.Item>
          </Space>
          <Form.Item name="options" label="选项（仅单选/多选有效，用逗号或换行分隔）">
            <Input.TextArea rows={2} placeholder="例如：已批复,未批复,待确认" />
          </Form.Item>
          <Space size={12} style={{ display: 'flex' }}>
            <Form.Item name="displayOrder" label="显示顺序" style={{ flex: 1 }}>
              <InputNumber style={{ width: '100%' }} />
            </Form.Item>
            <Form.Item name="width" label="列宽(px)" style={{ flex: 1 }}>
              <InputNumber min={60} max={600} style={{ width: '100%' }} />
            </Form.Item>
          </Space>
          <Space size={24}>
            <Form.Item name="isRequired" label="是否必填" valuePropName="checked">
              <Switch />
            </Form.Item>
            <Form.Item name="isFilterable" label="用于筛选" valuePropName="checked">
              <Switch />
            </Form.Item>
          </Space>
        </Form>
      </Modal>
    </>
  )
}
