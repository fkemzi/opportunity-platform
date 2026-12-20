import { useState } from 'react'
import { LockOutlined, UserOutlined } from '@ant-design/icons'
import { Alert, Button, Card, Form, Input, Typography, message } from 'antd'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth'
import { getErrorMessage } from '../utils'

export default function LoginPage() {
  const { user, login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [submitting, setSubmitting] = useState(false)

  const from = (location.state as { from?: string } | null)?.from || '/dashboard'
  if (user) return <Navigate to={from} replace />

  const onFinish = async (values: { employeeId: string; password: string }) => {
    setSubmitting(true)
    try {
      const logged = await login(values.employeeId.trim(), values.password)
      message.success(`欢迎回来，${logged.name}`)
      navigate(from, { replace: true })
    } catch (error) {
      message.error(getErrorMessage(error, '登录失败'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="login-page">
      <Card className="login-card" bordered={false} styles={{ body: { padding: '32px 32px 20px' } }}>
        <div className="login-brand">
          <span className="app-logo-mark" style={{ width: 44, height: 44, borderRadius: 12, fontSize: 20 }}>
            商
          </span>
          <h1>重点商机管理运营平台</h1>
          <Typography.Text type="secondary">商机跟进 · 复核流水线 · 风险预警 · 运营分析</Typography.Text>
        </div>
        <Form layout="vertical" size="large" onFinish={onFinish} requiredMark={false} autoComplete="on">
          <Form.Item
            label="工号"
            name="employeeId"
            rules={[{ required: true, message: '请输入工号' }]}
          >
            <Input prefix={<UserOutlined />} placeholder="请输入工号，例如 admin" autoFocus />
          </Form.Item>
          <Form.Item
            label="密码"
            name="password"
            rules={[{ required: true, message: '请输入密码' }]}
          >
            <Input.Password prefix={<LockOutlined />} placeholder="请输入密码" />
          </Form.Item>
          <Form.Item style={{ marginBottom: 12 }}>
            <Button type="primary" htmlType="submit" block loading={submitting}>
              登录
            </Button>
          </Form.Item>
        </Form>
        <Alert
          type="info"
          showIcon
          style={{ fontSize: 12 }}
          message="演示账号：admin / Demo@1234"
          description="仅用于本地演示与体验，正式部署后请立即修改口令，避免在公网保留默认密码。"
        />
        <div style={{ textAlign: 'center', marginTop: 16, color: '#9ca3af', fontSize: 12 }}>
          Opportunity Platform · v1.0
        </div>
      </Card>
    </div>
  )
}
