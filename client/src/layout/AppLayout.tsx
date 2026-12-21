import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Avatar, Dropdown, Input, Layout } from 'antd'
import type { InputRef, MenuProps } from 'antd'
import {
  AlertOutlined,
  AppstoreOutlined,
  AuditOutlined,
  BarChartOutlined,
  CheckSquareOutlined,
  ControlOutlined,
  DashboardOutlined,
  DownOutlined,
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
import dayjs from 'dayjs'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth'

const { Header, Sider, Content } = Layout

interface NavItem {
  path: string
  label: string
  en: string
  icon: ReactNode
  adminOnly?: boolean
}

interface NavGroup {
  label: string
  items: NavItem[]
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Overview',
    items: [{ path: '/dashboard', label: '工作台', en: 'Briefing', icon: <DashboardOutlined /> }],
  },
  {
    label: 'Pipeline',
    items: [
      { path: '/opportunities', label: '重点商机', en: 'Key Deals', icon: <ProjectOutlined /> },
      { path: '/opportunities/normal', label: '普通商机', en: 'Standard', icon: <ProfileOutlined /> },
      { path: '/review', label: '复核流水线', en: 'Review', icon: <AuditOutlined /> },
    ],
  },
  {
    label: 'Engage',
    items: [
      { path: '/todos', label: '待办中心', en: 'Actions', icon: <CheckSquareOutlined /> },
      { path: '/risk', label: '风险中心', en: 'Risk Radar', icon: <AlertOutlined /> },
      { path: '/reports', label: '周报与归档', en: 'Briefing', icon: <BarChartOutlined /> },
      { path: '/ai-reports', label: 'AI 分析报告', en: 'Intelligence', icon: <RobotOutlined /> },
    ],
  },
  {
    label: 'Configure',
    items: [
      { path: '/rules', label: '规则配置', en: 'Rule Engine', icon: <ControlOutlined /> },
      { path: '/products', label: '销售品管理', en: 'Catalog', icon: <AppstoreOutlined /> },
      { path: '/custom-fields', label: '自定义字段', en: 'Schema', icon: <FormOutlined /> },
    ],
  },
  {
    label: 'System',
    items: [
      { path: '/users', label: '用户管理', en: 'Team', icon: <TeamOutlined />, adminOnly: true },
      { path: '/operation-logs', label: '操作日志', en: 'Audit Trail', icon: <FileSearchOutlined />, adminOnly: true },
      { path: '/settings', label: '系统设置', en: 'Preferences', icon: <SettingOutlined /> },
    ],
  },
]

export default function AppLayout() {
  const [collapsed, setCollapsed] = useState(false)
  const [searchValue, setSearchValue] = useState('')
  const searchRef = useRef<InputRef>(null)
  const navigate = useNavigate()
  const location = useLocation()
  const { user, logout } = useAuth()

  const isAdmin = user?.role === 'admin'

  const navGroups = useMemo(
    () =>
      NAV_GROUPS.map((group) => ({
        ...group,
        items: group.items.filter((item) => !item.adminOnly || isAdmin),
      })).filter((group) => group.items.length > 0),
    [isAdmin]
  )

  const navItems = useMemo(() => navGroups.flatMap((group) => group.items), [navGroups])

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

  const currentItem = navItems.find((item) => item.path === selectedKey)
  const currentTitle = currentItem?.label || '工作台'
  const currentEn = currentItem?.en || 'Briefing'

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      const typing =
        target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        searchRef.current?.focus()
      } else if (event.key === '/' && !typing) {
        event.preventDefault()
        searchRef.current?.focus()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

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
        theme="dark"
        width={252}
        collapsedWidth={78}
        collapsible
        collapsed={collapsed}
        trigger={null}
        breakpoint="lg"
        onBreakpoint={(broken) => setCollapsed(broken)}
      >
        <div className="app-logo">
          <span className="app-logo-mark">
            O<i />
          </span>
          {!collapsed ? (
            <span className="app-logo-text">
              <strong>商机运营平台</strong>
              <span>Opportunity OS</span>
            </span>
          ) : null}
        </div>

        <nav className="app-nav" aria-label="主导航">
          {navGroups.map((group) => (
            <div className="nav-group" key={group.label}>
              <div className="nav-group-label">{group.label}</div>
              {group.items.map((item) => {
                const active = item.path === selectedKey
                return (
                  <button
                    key={item.path}
                    type="button"
                    title={collapsed ? item.label : undefined}
                    className={`nav-item${active ? ' is-active' : ''}`}
                    aria-current={active ? 'page' : undefined}
                    onClick={() => navigate(item.path)}
                  >
                    <span className="nav-icon">{item.icon}</span>
                    {!collapsed ? (
                      <span className="nav-text">
                        <span className="nav-label">{item.label}</span>
                        <span className="nav-en">{item.en}</span>
                      </span>
                    ) : null}
                    {active && !collapsed ? <span className="nav-dot" /> : null}
                  </button>
                )
              })}
            </div>
          ))}
        </nav>

        <div className="sidebar-foot">
          <span className="sidebar-status-dot" />
          {!collapsed ? (
            <span className="sidebar-foot-text">
              <strong>系统运行正常</strong>
              <span>OPM · V1.0 · 2026</span>
              <a
                className="sidebar-foot-license"
                href="/LICENSE"
                target="_blank"
                rel="noreferrer noopener"
                title="MIT + NO CLAUDE License (MITNC-1.0)"
              >
                MITNC-1.0
              </a>
            </span>
          ) : null}
        </div>
      </Sider>

      <Layout>
        <Header className="app-header">
          <button
            type="button"
            className="icon-btn"
            onClick={() => setCollapsed((v) => !v)}
            aria-label="切换菜单"
          >
            {collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
          </button>
          <div className="app-header-crumb">
            <span>OPM</span>
            <span className="crumb-sep">/</span>
            <span className="crumb-current">
              {currentTitle} · {currentEn}
            </span>
          </div>
          <div className="app-header-spacer" />
          <div className="app-header-date">{dayjs().format('YYYY.MM.DD · ddd')}</div>
          <div className="header-search">
            <Input
              ref={searchRef}
              allowClear
              prefix={<SearchOutlined style={{ color: '#9a9283' }} />}
              placeholder="搜索商机，回车直达  ⌘K"
              value={searchValue}
              onChange={(e) => setSearchValue(e.target.value)}
              onPressEnter={() => {
                const keyword = searchValue.trim()
                navigate(keyword ? `/opportunities?keyword=${encodeURIComponent(keyword)}` : '/opportunities')
              }}
            />
          </div>
          <Dropdown menu={{ items: userMenuItems }} placement="bottomRight" trigger={['click']}>
            <button type="button" className="user-chip">
              <Avatar size={30}>{user?.name?.slice(0, 1) || 'U'}</Avatar>
              <span className="user-chip-name">{user?.name || user?.employeeId}</span>
              <span className={`user-chip-role${isAdmin ? '' : ' is-user'}`}>{isAdmin ? 'Admin' : 'Member'}</span>
              <DownOutlined className="user-chip-caret" />
            </button>
          </Dropdown>
        </Header>
        <Content className="app-content">
          <div className="app-content-inner" key={location.pathname}>
            <Outlet />
          </div>
        </Content>
      </Layout>
    </Layout>
  )
}
