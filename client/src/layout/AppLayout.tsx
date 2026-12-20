import { useMemo, useState, type ReactNode } from 'react'
import { Avatar, Button, Dropdown, Input, Layout, Menu, Tag } from 'antd'
import {
  AlertOutlined,
  AppstoreOutlined,
  AuditOutlined,
  BarChartOutlined,
  CheckSquareOutlined,
  ControlOutlined,
  DashboardOutlined,
  FileSearchOutlined,
  FormOutlined,
  LogoutOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  ProjectOutlined,
  ProfileOutlined,
  RobotOutlined,
  SearchOutlined,
  SettingOutlined,
  TeamOutlined,
  UserOutlined,
} from '@ant-design/icons'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth'
import type { MenuProps } from 'antd'

const { Header, Sider, Content } = Layout

interface NavItem {
  path: string
  label: string
  icon: ReactNode
  adminOnly?: boolean
}

const NAV_ITEMS: NavItem[] = [
  { path: '/dashboard', label: '工作台', icon: <DashboardOutlined /> },
  { path: '/opportunities', label: '重点商机', icon: <ProjectOutlined /> },
  { path: '/opportunities/normal', label: '普通商机', icon: <ProfileOutlined /> },
  { path: '/review', label: '复核流水线', icon: <AuditOutlined /> },
  { path: '/todos', label: '待办中心', icon: <CheckSquareOutlined /> },
  { path: '/risk', label: '风险中心', icon: <AlertOutlined /> },
  { path: '/rules', label: '规则配置', icon: <ControlOutlined /> },
  { path: '/reports', label: '周报与归档', icon: <BarChartOutlined /> },
  { path: '/ai-reports', label: 'AI 分析报告', icon: <RobotOutlined /> },
  { path: '/products', label: '销售品管理', icon: <AppstoreOutlined /> },
  { path: '/custom-fields', label: '自定义字段', icon: <FormOutlined /> },
  { path: '/operation-logs', label: '操作日志', icon: <FileSearchOutlined />, adminOnly: true },
  { path: '/users', label: '用户管理', icon: <TeamOutlined />, adminOnly: true },
  { path: '/settings', label: '系统设置', icon: <SettingOutlined /> },
]

export default function AppLayout() {
  const [collapsed, setCollapsed] = useState(false)
  const [searchValue, setSearchValue] = useState('')
  const navigate = useNavigate()
  const location = useLocation()
  const { user, logout } = useAuth()

  const isAdmin = user?.role === 'admin'
  const navItems = useMemo(() => NAV_ITEMS.filter((item) => !item.adminOnly || isAdmin), [isAdmin])

  const selectedKey = useMemo(() => {
    const path = location.pathname
    let matched = navItems[0]?.path || '/dashboard'
    let matchedLen = -1
    for (const item of navItems) {
      if ((path === item.path || path.startsWith(`${item.path}/`)) && item.path.length > matchedLen) {
        matched = item.path
        matchedLen = item.path.length
      }
    }
    return matched
  }, [location.pathname, navItems])

  const currentTitle = navItems.find((item) => item.path === selectedKey)?.label || '工作台'

  const userMenuItems: MenuProps['items'] = [
    {
      key: 'profile',
      icon: <UserOutlined />,
      label: '个人设置',
      onClick: () => navigate('/settings'),
    },
    { type: 'divider' },
    {
      key: 'logout',
      icon: <LogoutOutlined />,
      label: '退出登录',
      danger: true,
      onClick: async () => {
        await logout()
        navigate('/login', { replace: true })
      },
    },
  ]

  return (
    <Layout className="app-layout">
      <Sider
        className="app-sider"
        theme="light"
        width={216}
        collapsedWidth={64}
        collapsible
        collapsed={collapsed}
        trigger={null}
        breakpoint="lg"
        onBreakpoint={(broken) => setCollapsed(broken)}
      >
        <div className="app-logo">
          <span className="app-logo-mark">商</span>
          {!collapsed ? <span>商机运营平台</span> : null}
        </div>
        <Menu
          mode="inline"
          selectedKeys={[selectedKey]}
          style={{ borderInlineEnd: 0, paddingTop: 8 }}
          items={navItems.map((item) => ({
            key: item.path,
            icon: item.icon,
            label: item.label,
          }))}
          onClick={({ key }) => navigate(key)}
        />
      </Sider>
      <Layout>
        <Header className="app-header">
          <Button
            type="text"
            icon={collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
            onClick={() => setCollapsed((v) => !v)}
            aria-label="切换菜单"
          />
          <span className="app-header-title">{currentTitle}</span>
          <div className="app-header-spacer" />
          <Input
            allowClear
            prefix={<SearchOutlined style={{ color: '#9ca3af' }} />}
            placeholder="搜索重点商机..."
            value={searchValue}
            onChange={(e) => setSearchValue(e.target.value)}
            onPressEnter={() => {
              const keyword = searchValue.trim()
              navigate(keyword ? `/opportunities?keyword=${encodeURIComponent(keyword)}` : '/opportunities')
            }}
            style={{ width: 220 }}
          />
          <Dropdown menu={{ items: userMenuItems }} placement="bottomRight">
            <button
              type="button"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                border: 0,
                background: 'transparent',
                cursor: 'pointer',
                padding: '4px 8px',
                borderRadius: 8,
              }}
            >
              <Avatar size={28} icon={<UserOutlined />} style={{ background: '#1677ff' }} />
              <span style={{ color: '#1f2937' }}>{user?.name || user?.employeeId}</span>
              <Tag color={isAdmin ? 'blue' : 'default'} style={{ marginInlineEnd: 0 }}>
                {isAdmin ? '管理员' : '普通用户'}
              </Tag>
            </button>
          </Dropdown>
        </Header>
        <Content className="app-content">
          <Outlet />
        </Content>
      </Layout>
    </Layout>
  )
}
