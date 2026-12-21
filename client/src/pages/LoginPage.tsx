import { useState } from 'react'
import { ArrowRightOutlined, LockOutlined, UserOutlined } from '@ant-design/icons'
import { Button, Form, Input, message } from 'antd'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth'
import { getErrorMessage } from '../utils'

const MARQUEE_ITEMS = [
  '重点商机看板',
  '导入复核流水线',
  '风险规则引擎',
  '待办与跟进',
  '周报归档',
  'AI 分析报告',
  '销售品管理',
  '操作日志留痕',
]

const VISUAL_STATS = [
  { value: '14', label: 'Business Modules / 业务模块' },
  { value: '3', label: 'Tier AI Routing / 三级路由' },
  { value: '100%', label: 'Audit Trail / 操作留痕' },
]

export default function LoginPage() {
  const { user, login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [form] = Form.useForm()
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

  const fillDemo = () => {
    form.setFieldsValue({ employeeId: 'admin', password: 'Demo@1234' })
  }

  return (
    <div className="login-page">
      <section className="login-visual">
        <div className="login-visual-top">
          <div className="login-brandmark">
            <span className="app-logo-mark">
              O<i />
            </span>
            <span>Opportunity OS</span>
          </div>
          <div className="login-visual-meta">
            Sales Operations
            <br />
            Platform · Vol. 01
          </div>
        </div>

        <div className="login-visual-copy">
          <div className="login-kicker">Pipeline, in motion</div>
          <h1>
            <span>让每一个商机，</span>
            <span>都有回响。</span>
          </h1>
          <p className="login-visual-en">Every deal, in motion.</p>
          <p className="login-visual-desc">
            从导入、复核到跟进、预警与复盘 — 把分散的销售线索，收拢成一条清晰、可追溯、可推进的运营链路。
          </p>
          <div className="login-stats">
            {VISUAL_STATS.map((item) => (
              <div className="login-stat" key={item.value}>
                <strong>{item.value}</strong>
                <span>{item.label}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="login-marquee" aria-hidden="true">
          <div className="login-marquee-track">
            {[0, 1].map((copy) => (
              <div className="login-marquee-group" key={copy}>
                {MARQUEE_ITEMS.map((text) => (
                  <span key={text}>{text}</span>
                ))}
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="login-panel">
        <div className="login-form-wrap">
          <div className="login-form-head">
            <span className="login-form-eyebrow">Welcome back</span>
            <h2>登录工作台</h2>
            <p>使用工号与密码，进入你的商机运营空间。</p>
          </div>

          <Form form={form} layout="vertical" size="large" onFinish={onFinish} requiredMark={false} autoComplete="on">
            <Form.Item label="工号 / Employee ID" name="employeeId" rules={[{ required: true, message: '请输入工号' }]}>
              <Input prefix={<UserOutlined />} placeholder="请输入工号，例如 admin" autoFocus />
            </Form.Item>
            <Form.Item label="密码 / Password" name="password" rules={[{ required: true, message: '请输入密码' }]}>
              <Input.Password prefix={<LockOutlined />} placeholder="请输入密码" />
            </Form.Item>
            <Form.Item style={{ marginBottom: 0 }}>
              <Button className="login-submit" type="primary" htmlType="submit" block loading={submitting}>
                进入平台
                <ArrowRightOutlined />
              </Button>
            </Form.Item>
          </Form>

          <div className="login-demo">
            <div className="login-demo-info">
              <span>Demo Access</span>
              <code>admin / Demo@1234</code>
            </div>
            <button type="button" className="login-demo-fill" onClick={fillDemo}>
              一键填入
            </button>
          </div>
          <p className="login-demo-note">演示账号仅用于本地体验，正式部署后请立即修改口令，避免在公网保留默认密码。</p>
        </div>

        <div className="login-foot">
          <span>© 2026 Opportunity Platform</span>
          <span>v1.0 · Crafted for clarity</span>
        </div>
      </section>
    </div>
  )
}
