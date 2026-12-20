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
  Tabs,
  Tag,
  message,
} from 'antd'
import { PlusOutlined, ReloadOutlined } from '@ant-design/icons'
import { rulesApi } from '../api'
import { PageHeader } from '../components/common'
import type { KeyRule, RiskRule } from '../types'
import { getErrorMessage } from '../utils'

const KEY_FIELD_OPTIONS = [
  { value: 'predictedAmount', label: '预测签约金额（predictedAmount）' },
  { value: 'profit', label: '预计利润（profit）' },
  { value: 'level', label: '商机级别（level）' },
  { value: 'stage', label: '商机阶段（stage）' },
  { value: 'region', label: '大区（region）' },
  { value: 'province', label: '省份（province）' },
  { value: 'city', label: '地市（city）' },
  { value: 'customerName', label: '客户名称（customerName）' },
  { value: 'customerType', label: '客户类型（customerType）' },
  { value: 'customerLevel', label: '客户级别（customerLevel）' },
  { value: 'productType', label: '产品类型（productType）' },
  { value: 'department', label: '部门（department）' },
  { value: 'name', label: '商机名称（name）' },
]

const OPERATOR_OPTIONS = [
  { value: '>=', label: '>= 大于等于' },
  { value: '<=', label: '<= 小于等于' },
  { value: '>', label: '> 大于' },
  { value: '<', label: '< 小于' },
  { value: '=', label: '= 等于' },
  { value: '!=', label: '!= 不等于' },
  { value: 'in', label: 'in 包含任一（逗号分隔）' },
  { value: 'notIn', label: 'notIn 不包含（逗号分隔）' },
  { value: 'contains', label: 'contains 文本包含' },
  { value: 'notContains', label: 'notContains 文本不包含' },
]

export const RISK_TYPE_OPTIONS = [
  { value: 'no_followup', label: '未跟进' },
  { value: 'level_high', label: '重要级别' },
  { value: 'stage_stagnant', label: '阶段停滞' },
  { value: 'due_date_passed', label: '预计签单日期已过' },
  { value: 'amount_missing', label: '金额缺失' },
  { value: 'project_risk', label: '项目风险' },
  { value: 'sign_receive_date_anomaly', label: '签收日期异常' },
  { value: 'expected_date_passed', label: '预计落单日期已过' },
  { value: 'sign_receive_interval_short', label: '签收间隔过短' },
  { value: 'amount_large', label: '金额过大' },
  { value: 'stage_low_old', label: '阶段偏低且久未推进' },
  { value: 'budget_not_approved', label: '预算未批复' },
  { value: 'amount_zero', label: '金额为零' },
  { value: 'profit_zero', label: '利润为零' },
  { value: 'gross_margin_rate_low', label: '毛利率偏低' },
  { value: 'gross_margin_rate_high', label: '毛利率偏高' },
  { value: 'project_profit_le_profit', label: '项目总利润异常' },
]

const RISK_LEVEL_OPTIONS = [
  { value: 'high', label: '高' },
  { value: 'medium', label: '中' },
  { value: 'low', label: '低' },
]

function formatParams(params: any): string {
  if (!params) return '-'
  if (typeof params === 'string') {
    try {
      return JSON.stringify(JSON.parse(params))
    } catch {
      return params
    }
  }
  return JSON.stringify(params)
}

export default function RulesPage() {
  const [keyRules, setKeyRules] = useState<KeyRule[]>([])
  const [riskRules, setRiskRules] = useState<RiskRule[]>([])
  const [loading, setLoading] = useState(false)

  const [keyModalOpen, setKeyModalOpen] = useState(false)
  const [editingKey, setEditingKey] = useState<KeyRule | null>(null)
  const [keyForm] = Form.useForm()

  const [riskModalOpen, setRiskModalOpen] = useState(false)
  const [editingRisk, setEditingRisk] = useState<RiskRule | null>(null)
  const [riskForm] = Form.useForm()
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [kr, rr] = await Promise.all([rulesApi.keyRules(), rulesApi.riskRules()])
      setKeyRules(kr || [])
      setRiskRules(rr || [])
    } catch (error) {
      message.error(getErrorMessage(error, '规则加载失败'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const toggleKeyRule = async (record: KeyRule, enabled: boolean) => {
    try {
      await rulesApi.updateKeyRule(record.id, { enabled: enabled ? 1 : 0 })
      message.success(enabled ? '规则已启用' : '规则已停用')
      load()
    } catch (error) {
      message.error(getErrorMessage(error, '更新规则状态失败'))
    }
  }

  const toggleRiskRule = async (record: RiskRule, enabled: boolean) => {
    try {
      await rulesApi.updateRiskRule(record.id, { enabled: enabled ? 1 : 0 })
      message.success(enabled ? '规则已启用' : '规则已停用')
      load()
    } catch (error) {
      message.error(getErrorMessage(error, '更新规则状态失败'))
    }
  }

  const openKeyModal = (record?: KeyRule) => {
    setEditingKey(record || null)
    setKeyModalOpen(true)
    if (record) {
      keyForm.setFieldsValue({
        name: record.name,
        field: record.field,
        operator: record.operator,
        value: record.value,
        priority: record.priority ?? 0,
        enabled: !!record.enabled,
        remark: record.remark || '',
      })
    } else {
      keyForm.resetFields()
      keyForm.setFieldsValue({ operator: '>=', priority: 0, enabled: true, logic: 'AND' })
    }
  }

  const saveKeyRule = async () => {
    const values = await keyForm.validateFields()
    setSaving(true)
    try {
      const payload = {
        ...values,
        logic: 'AND',
        enabled: values.enabled ? 1 : 0,
        value: String(values.value),
      }
      if (editingKey) {
        await rulesApi.updateKeyRule(editingKey.id, payload)
        message.success('重点商机规则已更新')
      } else {
        await rulesApi.createKeyRule(payload)
        message.success('重点商机规则已创建')
      }
      setKeyModalOpen(false)
      load()
    } catch (error) {
      message.error(getErrorMessage(error, '保存规则失败'))
    } finally {
      setSaving(false)
    }
  }

  const openRiskModal = (record?: RiskRule) => {
    setEditingRisk(record || null)
    setRiskModalOpen(true)
    if (record) {
      riskForm.setFieldsValue({
        name: record.name,
        type: record.type,
        field: record.field || '',
        operator: record.operator || '',
        value: record.value || '',
        params: record.params ? formatParams(record.params) : '',
        level: record.level || 'medium',
        enabled: !!record.enabled,
        remark: record.remark || '',
      })
    } else {
      riskForm.resetFields()
      riskForm.setFieldsValue({ level: 'medium', enabled: true })
    }
  }

  const saveRiskRule = async () => {
    const values = await riskForm.validateFields()
    let params: Record<string, any> | undefined
    if (values.params && String(values.params).trim()) {
      try {
        params = JSON.parse(values.params)
      } catch {
        message.error('参数 JSON 格式不正确，例如 {"days": 14}')
        return
      }
    }
    setSaving(true)
    try {
      const payload: Record<string, any> = {
        name: values.name,
        type: values.type,
        field: values.field || null,
        operator: values.operator || null,
        value: values.value || null,
        level: values.level || 'medium',
        enabled: values.enabled ? 1 : 0,
        remark: values.remark || null,
      }
      if (params !== undefined) payload.params = params
      if (editingRisk) {
        await rulesApi.updateRiskRule(editingRisk.id, payload)
        message.success('风险规则已更新')
      } else {
        await rulesApi.createRiskRule(payload)
        message.success('风险规则已创建')
      }
      setRiskModalOpen(false)
      load()
    } catch (error) {
      message.error(getErrorMessage(error, '保存规则失败'))
    } finally {
      setSaving(false)
    }
  }

  const deleteKeyRule = async (id: number) => {
    try {
      await rulesApi.deleteKeyRule(id)
      message.success('规则已删除')
      load()
    } catch (error) {
      message.error(getErrorMessage(error, '删除规则失败'))
    }
  }

  const deleteRiskRule = async (id: number) => {
    try {
      await rulesApi.deleteRiskRule(id)
      message.success('规则已删除')
      load()
    } catch (error) {
      message.error(getErrorMessage(error, '删除规则失败'))
    }
  }

  const fieldLabel = (field: string) =>
    KEY_FIELD_OPTIONS.find((o) => o.value === field)?.label || field || '-'

  return (
    <>
      <PageHeader
        title="规则配置"
        description="重点商机判定规则（任一命中即判为重点）与风险规则（扫描命中后生成风险待办）"
        extra={
          <Button icon={<ReloadOutlined />} loading={loading} onClick={load}>
            刷新
          </Button>
        }
      />

      <Card size="small">
        <Tabs
          defaultActiveKey="key"
          items={[
            {
              key: 'key',
              label: `重点商机规则（${keyRules.length}）`,
              children: (
                <>
                  <div className="filter-bar">
                    <span style={{ color: '#8c8c8c' }}>金额字段规则值 &le; 10000 时按「万元」解释，否则按「元」解释。</span>
                    <Button type="primary" icon={<PlusOutlined />} onClick={() => openKeyModal()}>
                      新建重点规则
                    </Button>
                  </div>
                  <Table
                    rowKey="id"
                    loading={loading}
                    dataSource={keyRules}
                    pagination={false}
                    scroll={{ x: 1000 }}
                    columns={[
                      { title: 'ID', dataIndex: 'id', width: 64 },
                      { title: '规则名称', dataIndex: 'name', width: 160, ellipsis: { showTitle: true } },
                      { title: '字段', dataIndex: 'field', width: 150, render: (v) => fieldLabel(v) },
                      { title: '运算符', dataIndex: 'operator', width: 100 },
                      { title: '比较值', dataIndex: 'value', width: 140 },
                      { title: '优先级', dataIndex: 'priority', width: 84 },
                      { title: '说明', dataIndex: 'remark', width: 200, ellipsis: { showTitle: true }, render: (v) => v || '-' },
                      {
                        title: '启用',
                        dataIndex: 'enabled',
                        width: 84,
                        render: (v, record) => (
                          <Switch size="small" checked={!!v} onChange={(checked) => toggleKeyRule(record, checked)} />
                        ),
                      },
                      {
                        title: '操作',
                        width: 130,
                        fixed: 'right',
                        render: (_, record) => (
                          <Space size={4}>
                            <Button type="link" size="small" onClick={() => openKeyModal(record)}>
                              编辑
                            </Button>
                            <Popconfirm title="确认删除该规则？" onConfirm={() => deleteKeyRule(record.id)}>
                              <Button type="link" size="small" danger>
                                删除
                              </Button>
                            </Popconfirm>
                          </Space>
                        ),
                      },
                    ]}
                  />
                </>
              ),
            },
            {
              key: 'risk',
              label: `风险规则（${riskRules.length}）`,
              children: (
                <>
                  <div className="filter-bar">
                    <span style={{ color: '#8c8c8c' }}>风险规则按类型由扫描引擎执行，部分类型依赖 params 配置（如 days、minAmount）。</span>
                    <Button type="primary" icon={<PlusOutlined />} onClick={() => openRiskModal()}>
                      新建风险规则
                    </Button>
                  </div>
                  <Table
                    rowKey="id"
                    loading={loading}
                    dataSource={riskRules}
                    pagination={false}
                    scroll={{ x: 1100 }}
                    columns={[
                      { title: 'ID', dataIndex: 'id', width: 64 },
                      { title: '规则名称', dataIndex: 'name', width: 160, ellipsis: { showTitle: true } },
                      {
                        title: '类型',
                        dataIndex: 'type',
                        width: 160,
                        render: (v) => RISK_TYPE_OPTIONS.find((o) => o.value === v)?.label || v,
                      },
                      { title: '字段', dataIndex: 'field', width: 140, render: (v) => v || '-' },
                      {
                        title: '运算符/值',
                        width: 140,
                        render: (_, r) => (r.operator || r.value ? `${r.operator || ''} ${r.value || ''}`.trim() : '-'),
                      },
                      {
                        title: '等级',
                        dataIndex: 'level',
                        width: 84,
                        render: (v) => {
                          const color = v === 'high' ? 'red' : v === 'medium' ? 'orange' : 'green'
                          const label = v === 'high' ? '高' : v === 'medium' ? '中' : '低'
                          return <Tag color={color}>{label}</Tag>
                        },
                      },
                      { title: '参数', dataIndex: 'params', width: 180, ellipsis: { showTitle: true }, render: (v) => formatParams(v) },
                      { title: '说明', dataIndex: 'remark', width: 180, ellipsis: { showTitle: true }, render: (v) => v || '-' },
                      {
                        title: '启用',
                        dataIndex: 'enabled',
                        width: 84,
                        render: (v, record) => (
                          <Switch size="small" checked={!!v} onChange={(checked) => toggleRiskRule(record, checked)} />
                        ),
                      },
                      {
                        title: '操作',
                        width: 130,
                        fixed: 'right',
                        render: (_, record) => (
                          <Space size={4}>
                            <Button type="link" size="small" onClick={() => openRiskModal(record)}>
                              编辑
                            </Button>
                            <Popconfirm title="确认删除该规则？" onConfirm={() => deleteRiskRule(record.id)}>
                              <Button type="link" size="small" danger>
                                删除
                              </Button>
                            </Popconfirm>
                          </Space>
                        ),
                      },
                    ]}
                  />
                </>
              ),
            },
          ]}
        />
      </Card>

      <Modal
        open={keyModalOpen}
        title={editingKey ? '编辑重点商机规则' : '新建重点商机规则'}
        onCancel={() => setKeyModalOpen(false)}
        onOk={saveKeyRule}
        confirmLoading={saving}
        destroyOnClose
      >
        <Form form={keyForm} layout="vertical" style={{ marginTop: 8 }}>
          <Form.Item name="name" label="规则名称" rules={[{ required: true, message: '请输入规则名称' }]}>
            <Input placeholder="例如：金额>=100万" />
          </Form.Item>
          <Form.Item name="field" label="判定字段" rules={[{ required: true, message: '请选择字段' }]}>
            <Select options={KEY_FIELD_OPTIONS} showSearch optionFilterProp="label" />
          </Form.Item>
          <Space size={12} style={{ display: 'flex' }}>
            <Form.Item name="operator" label="运算符" rules={[{ required: true, message: '请选择运算符' }]} style={{ flex: 1 }}>
              <Select options={OPERATOR_OPTIONS} />
            </Form.Item>
            <Form.Item name="value" label="比较值" rules={[{ required: true, message: '请输入比较值' }]} style={{ flex: 1 }}>
              <Input placeholder="如 100 或 S,A 或 赢单,输单" />
            </Form.Item>
          </Space>
          <Space size={12} style={{ display: 'flex' }}>
            <Form.Item name="priority" label="优先级（越大越靠前）" style={{ flex: 1 }}>
              <InputNumber style={{ width: '100%' }} />
            </Form.Item>
            <Form.Item name="enabled" label="启用" valuePropName="checked" style={{ flex: 1 }}>
              <Switch />
            </Form.Item>
          </Space>
          <Form.Item name="remark" label="说明">
            <Input.TextArea rows={2} placeholder="规则说明（可选）" />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        open={riskModalOpen}
        title={editingRisk ? '编辑风险规则' : '新建风险规则'}
        onCancel={() => setRiskModalOpen(false)}
        onOk={saveRiskRule}
        confirmLoading={saving}
        destroyOnClose
      >
        <Form form={riskForm} layout="vertical" style={{ marginTop: 8 }}>
          <Form.Item name="name" label="规则名称" rules={[{ required: true, message: '请输入规则名称' }]}>
            <Input placeholder="例如：阶段停滞" />
          </Form.Item>
          <Form.Item name="type" label="规则类型" rules={[{ required: true, message: '请选择规则类型' }]}>
            <Select options={RISK_TYPE_OPTIONS} showSearch optionFilterProp="label" />
          </Form.Item>
          <Space size={12} style={{ display: 'flex' }}>
            <Form.Item name="field" label="字段（可选）" style={{ flex: 1 }}>
              <Input placeholder="如 predictedAmount" />
            </Form.Item>
            <Form.Item name="level" label="风险等级" style={{ flex: 1 }}>
              <Select options={RISK_LEVEL_OPTIONS} />
            </Form.Item>
          </Space>
          <Space size={12} style={{ display: 'flex' }}>
            <Form.Item name="operator" label="运算符（可选）" style={{ flex: 1 }}>
              <Input placeholder="如 >=" />
            </Form.Item>
            <Form.Item name="value" label="比较值（可选）" style={{ flex: 1 }}>
              <Input placeholder="如 5000000" />
            </Form.Item>
          </Space>
          <Form.Item
            name="params"
            label="参数 JSON（可选）"
            rules={[
              {
                validator: (_, value) => {
                  if (!value || !String(value).trim()) return Promise.resolve()
                  try {
                    JSON.parse(value)
                    return Promise.resolve()
                  } catch {
                    return Promise.reject(new Error('请输入合法的 JSON'))
                  }
                },
              },
            ]}
          >
            <Input.TextArea rows={2} placeholder='例如：{"days": 14} 或 {"minAmount": 5000000}' />
          </Form.Item>
          <Form.Item name="enabled" label="启用" valuePropName="checked">
            <Switch />
          </Form.Item>
          <Form.Item name="remark" label="说明">
            <Input.TextArea rows={2} placeholder="规则说明（可选）" />
          </Form.Item>
        </Form>
      </Modal>
    </>
  )
}
