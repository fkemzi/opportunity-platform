import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { Spin } from 'antd'
import { Navigate, useLocation } from 'react-router-dom'
import { ApiError, TOKEN_KEY, authApi } from './api'
import type { UserInfo } from './types'

interface AuthContextValue {
  user: UserInfo | null
  loading: boolean
  login: (employeeId: string, password: string) => Promise<UserInfo>
  logout: () => Promise<void>
  refresh: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserInfo | null>(null)
  const [loading, setLoading] = useState(true)

  const refresh = useCallback(async () => {
    try {
      const me = await authApi.me()
      setUser(me)
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) setUser(null)
    }
  }, [])

  useEffect(() => {
    let active = true
    authApi
      .me()
      .then((me) => {
        if (active) setUser(me)
      })
      .catch(() => {
        if (active) setUser(null)
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    const onUnauthorized = () => {
      localStorage.removeItem(TOKEN_KEY)
      setUser(null)
    }
    window.addEventListener('opm:unauthorized', onUnauthorized)
    return () => {
      active = false
      window.removeEventListener('opm:unauthorized', onUnauthorized)
    }
  }, [])

  const login = useCallback(async (employeeId: string, password: string) => {
    const data = await authApi.login({ employeeId, password })
    if (data?.token) localStorage.setItem(TOKEN_KEY, data.token)
    setUser(data.user)
    return data.user
  }, [])

  const logout = useCallback(async () => {
    try {
      await authApi.logout()
    } catch {
      /* 忽略登出接口异常，本地状态照常清理 */
    }
    localStorage.removeItem(TOKEN_KEY)
    setUser(null)
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({ user, loading, login, logout, refresh }),
    [user, loading, login, logout, refresh]
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth 必须在 AuthProvider 内使用')
  return ctx
}

export function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth()
  const location = useLocation()

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <Spin size="large" tip="正在加载...">
          <div style={{ width: 160, height: 60 }} />
        </Spin>
      </div>
    )
  }
  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
  }
  return <>{children}</>
}

export function RequireAdmin({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  if (user?.role !== 'admin') {
    return (
      <div style={{ padding: 48, textAlign: 'center', color: '#8c8c8c' }}>
        <div style={{ fontSize: 18, fontWeight: 600, color: '#1f2937', marginBottom: 8 }}>无访问权限</div>
        <div>该页面仅管理员可见</div>
      </div>
    )
  }
  return <>{children}</>
}
