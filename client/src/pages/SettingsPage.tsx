import { useCallback, useEffect, useState } from 'react'
import {
  Alert,
  Button,
  Card,
  Col,
  Form,
  Input,
  Row,
  Space,
  Spin,
  Tabs,
  Tag,
  message,
} from 'antd'
import { ApiOutlined, LockOutlined, SaveOutlined, UserOutlined } from '@ant-design/icons'
import { aiSettingsApi, authApi } from '../api'
import { useAuth } from '../auth'
import { PageHeader } from '../components/common'
import type { AISetting } from '../types'
import { fmtDate, getErrorMessage } from '../utils'

const AI_FIELD_LABELS: Record<string, string> = {
  llm_provider: '云端模型服务商（llm_provider）',
  llm_api_key: '云端模型 API Key（llm_api_key）',
  llm_model: '云端模型名称（llm_model）',
  llm_timeout: '请求超时毫秒（llm_timeout）',
  openclaw_url: 'OpenClaw 服务地址（openclaw_url）',
  openclaw_token: 'OpenClaw Token（openclaw_token）',
  openclaw_model: 'OpenClaw 模型（openclaw_model）',
  openclaw_workspace: 'OpenClaw 工作目录（openclaw_workspace）',
  auto_use_llm: '自动使用云端模型（auto_use_llm，1 开启）',
}

const AI_KEY_ORDER = [
  'llm_provider',
  'llm_api_key',
  'llm_model',
  'llm_timeout',
  'openclaw_url',
  'openclaw_token',
  'openclaw_model',
  'openclaw_workspace',
  'auto_use_llm',
]

const AI_SECRET_KEYS = ['llm_api_key', 'openclaw_token']

const AI_FIELD_DESCRIPTIONS: Record<string, string> = {
  llm_provider: 'deepseek / zhipu / qwen 等 OpenAI 兼容服务商',
  llm_api_key: '云端大模型 API Key，保存后加密展示',
  llm_model: '留空使用服务商默认模型',
  llm_timeout: '单次请求超时时间（毫秒），默认 60000',
  openclaw_url: '本地 AI 网关地址，例如 http://localhost:18789',
  openclaw_token: '本地 OpenClaw 访问令牌（如启用鉴权）',
  openclaw_model: '本地网关模型名，默认 qwen2.5:14b',
  openclaw_workspace: 'OpenClaw 工作目录（用于文件类工具）',
  auto_use_llm: '1 表示允许自动调用云端模型，0 表示仅手动触发',
}

/** 服务端尚未落库的默认配置项，保证管理员页面始终可以补录全部键 */
function mergeDefaultSettings(rows: AISetting[]): AISetting[] {
  const byKey = new Map((rows || []).map((item) => [item.key, item]))
  const merged: AISetting[] = AI_KEY_ORDER.map(
    (key) =>
      byKey.get(key) || {
        key,
        value: '',
        rawValue: '',
        isSecret: AI_SECRET_KEYS.includes(key),
        description: AI_FIELD_DESCRIPTIONS[key] || '',
      }
  )
  for (const row of rows || []) {
    if (!AI_KEY_ORDER.includes(row.key)) merged.push(row)
  }
  return merged
}

export default function SettingsPage() {
  const { user, refresh } = useAuth()
  const isAdmin = user?.role === 'admin'

  const [profileForm] = Form.useForm()
  const [pwdForm] = Form.useForm()
  const [savingProfile, setSavingProfile] = useState(false)
  const [savingPwd, setSavingPwd] = useState(false)

  const [aiSettings, setAiSettings] = useState<AISetting[]>([])
  const [aiLoading, setAiLoading] = useState(false)
  const [aiSaving, setAiSaving] = useState(false)
  const [aiTesting, setAiTesting] = useState(false)
  const [aiValues, setAiValues] = useState<Record<string, string>>({})

  useEffect(() => {
    if (user) {
      profileForm.setFieldsValue({
        employeeId: user.employeeId,
        name: user.name,
        phone: user.phone || '',
        email: user.email || '',
        department: user.department || '',
      })
    }
  }, [user, profileForm])

  const loadAiSettings = useCallback(async () => {
    if (!isAdmin) return
    setAiLoading(true)
    try {
      const rows = await aiSettingsApi.list()
      const sorted = mergeDefaultSettings(rows || [])
      setAiSettings(sorted)
      const values: Record<string, string> = {}
      for (const item of sorted) {
        values[item.key] = item.isSecret ? '' : item.value || ''
      }
      setAiValues(values)
    } catch (error) {
      message.error(getErrorMessage(error, 'AI 配置加载失败'))
    } finally {
      setAiLoading(false)
    }
  }, [isAdmin])

  useEffect(() => {
    loadAiSettings()
  }, [loadAiSettings])

  const handleSaveProfile = async () => {
    const values = await profileForm.validateFields()
    setSavingProfile(true)
    try {
      await authApi.updateProfile({
        name: values.name,
        phone: values.phone || undefined,
        email: values.email || undefined,
        department: values.department || undefined,
      })
      await refresh()
      message.success('个人资料已更新')
    } catch (error) {
      message.error(getErrorMessage(error, '保存个人资料失败'))
    } finally {
      setSavingProfile(false)
    }
  }

  const handleChangePassword = async () => {
    const values = await pwdForm.validateFields()
    setSavingPwd(true)
    try {
      await authApi.changePassword({ oldPassword: values.oldPassword, newPassword: values.newPassword })
      message.success('密码修改成功')
      pwdForm.resetFields()
    } catch (error) {
      message.error(getErrorMessage(error, '修改密码失败'))
    } finally {
      setSavingPwd(false)
    }
  }

  const handleSaveAi = async () => {
    setAiSaving(true)
    try {
      const items: { key: string; value: string }[] = []
      for (const setting of aiSettings) {
        const next = (aiValues[setting.key] ?? '').trim()
        if (setting.isSecret) {
          // 密钥留空表示不修改
          if (next) items.push({ key: setting.key, value: next })
        } else if (next !== (setting.value || '')) {
          items.push({ key: setting.key, value: next })
        }
      }
      if (items.length === 0) {
        message.info('没有需要保存的变更')
        return
      }
      await aiSettingsApi.save(items)
      message.success('AI 配置已保存')
      loadAiSettings()
    } catch (error) {
      message.error(getErrorMessage(error, '保存 AI 配置失败'))
    } finally {
      setAiSaving(false)
    }
  }

  const handleTestAi = async () => {
    setAiTesting(true)
    try {
      const res = await aiSettingsApi.test({
        provider: aiValues.llm_provider,
        apiKey: aiValues.llm_api_key || undefined,
        model: aiValues.llm_model || undefined,
        openclawUrl: aiValues.openclaw_url || undefined,
        openclawToken: aiValues.openclaw_token || undefined,
      })
      const parts: string[] = []
      if (res.openclaw) parts.push(`OpenClaw：${res.openclaw === 'ok' ? '连接正常' : res.openclaw}`)
      if (res.cloud) parts.push(`云端模型：${res.cloud === 'ok' ? '连接正常' : res.cloud}`)
      if (parts.length === 0) parts.push('请先填写 OpenClaw 地址或云端 API Key')
      message.info(parts.join('；'))
    } catch (error) {
      message.error(getErrorMessage(error, '连通性测试失败'))
    } finally {
      setAiTesting(false)
    }
  }

  return (
    <>
      <PageHeader title="系统设置" description="个人资料、登录密码与 AI 服务配置" />

      <Card size="small">
        <Tabs
          defaultActiveKey="profile"
          items={[
            {
              key: 'profile',
              label: (
                <span>
                  <UserOutlined /> 个人资料
                </span>
              ),
              children: (
                <Row>
                  <Col xs={24} md={16} xl={10}>
                    <Form form={profileForm} layout="vertical">
                      <Form.Item label="工号">
                        <Input value={user?.employeeId} disabled />
                      </Form.Item>
                      <Form.Item name="name" label="姓名" rules={[{ required: true, message: '请输入姓名' }]}>
                        <Input />
                      </Form.Item>
                      <Form.Item name="department" label="部门">
                        <Input placeholder="可选" />
                      </Form.Item>
                      <Form.Item name="phone" label="手机号">
                        <Input placeholder="可选" />
                      </Form.Item>
                      <Form.Item name="email" label="邮箱" rules={[{ type: 'email', message: '邮箱格式不正确' }]}>
                        <Input placeholder="可选" />
                      </Form.Item>
                      <Button type="primary" icon={<SaveOutlined />} loading={savingProfile} onClick={handleSaveProfile}>
                        保存资料
                      </Button>
                    </Form>
                  </Col>
                </Row>
              ),
            },
            {
              key: 'password',
              label: (
                <span>
                  <LockOutlined /> 修改密码
                </span>
              ),
              children: (
                <Row>
                  <Col xs={24} md={16} xl={10}>
                    <Form form={pwdForm} layout="vertical">
                      <Form.Item
                        name="oldPassword"
                        label="当前密码"
                        rules={[{ required: true, message: '请输入当前密码' }]}
                      >
                        <Input.Password autoComplete="current-password" />
                      </Form.Item>
                      <Form.Item
                        name="newPassword"
                        label="新密码"
                        rules={[
                          { required: true, message: '请输入新密码' },
                          { min: 6, message: '新密码至少 6 位' },
                        ]}
                      >
                        <Input.Password autoComplete="new-password" />
                      </Form.Item>
                      <Form.Item
                        name="confirmPassword"
                        label="确认新密码"
                        dependencies={['newPassword']}
                        rules={[
                          { required: true, message: '请再次输入新密码' },
                          ({ getFieldValue }) => ({
                            validator(_, value) {
                              if (!value || getFieldValue('newPassword') === value) return Promise.resolve()
                              return Promise.reject(new Error('两次输入的新密码不一致'))
                            },
                          }),
                        ]}
                      >
                        <Input.Password autoComplete="new-password" />
                      </Form.Item>
                      <Button type="primary" icon={<SaveOutlined />} loading={savingPwd} onClick={handleChangePassword}>
                        修改密码
                      </Button>
                    </Form>
                  </Col>
                </Row>
              ),
            },
            ...(isAdmin
              ? [
                  {
                    key: 'ai',
                    label: (
                      <span>
                        <ApiOutlined /> AI 配置
                      </span>
                    ),
                    children: (
                      <Spin spinning={aiLoading}>
                        <Alert
                          type="info"
                          showIcon
                          style={{ marginBottom: 16 }}
                          message="密钥类配置以脱敏形式展示，留空表示保持原值；保存后立即生效（无需重启）。"
                        />
                        <Row gutter={[16, 12]}>
                          {aiSettings.map((setting) => (
                            <Col xs={24} md={12} key={setting.key}>
                              <div style={{ marginBottom: 4, fontWeight: 500 }}>
                                {AI_FIELD_LABELS[setting.key] || setting.key}
                                {setting.isSecret ? (
                                  <Tag style={{ marginLeft: 8 }} color="orange">
                                    密钥
                                  </Tag>
                                ) : null}
                              </div>
                              <Input
                                type={setting.isSecret ? 'password' : 'text'}
                                placeholder={
                                  setting.isSecret
                                    ? setting.value
                                      ? `当前：${setting.value}（留空不修改）`
                                      : '未配置'
                                    : setting.description || ''
                                }
                                value={aiValues[setting.key] ?? ''}
                                onChange={(e) =>
                                  setAiValues((prev) => ({ ...prev, [setting.key]: e.target.value }))
                                }
                              />
                              <div style={{ color: '#8c8c8c', fontSize: 12, marginTop: 2 }}>
                                {setting.description || '-'}
                                {setting.updatedAt ? ` · 更新于 ${fmtDate(setting.updatedAt)}` : ''}
                              </div>
                            </Col>
                          ))}
                          {aiSettings.length === 0 && !aiLoading ? (
                            <Col span={24}>
                              <div style={{ color: '#8c8c8c' }}>暂无 AI 配置项，请确认已执行数据库初始化脚本。</div>
                            </Col>
                          ) : null}
                        </Row>
                        <Space style={{ marginTop: 16 }}>
                          <Button type="primary" icon={<SaveOutlined />} loading={aiSaving} onClick={handleSaveAi}>
                            保存 AI 配置
                          </Button>
                          <Button loading={aiTesting} onClick={handleTestAi}>
                            测试连通性
                          </Button>
                          <Button onClick={loadAiSettings}>重新加载</Button>
                        </Space>
                      </Spin>
                    ),
                  },
                ]
              : []),
          ]}
        />
      </Card>
    </>
  )
}
