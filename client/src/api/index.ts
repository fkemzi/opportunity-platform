import axios, { type AxiosRequestConfig, type AxiosResponse } from 'axios'
import type {
  AIReport,
  AISetting,
  CustomField,
  GlobalSearchResult,
  ImportBatch,
  KeyRule,
  OperationLog,
  PageData,
  Product,
  ReviewOpportunity,
  RiskRule,
  TodoItem,
  UserInfo,
} from '../types'

export class ApiError extends Error {
  code: number
  status: number

  constructor(message: string, code = 0, status = 0) {
    super(message)
    this.name = 'ApiError'
    this.code = code
    this.status = status
  }
}

export const TOKEN_KEY = 'opm_token'

export function getCookie(name: string): string {
  const target = `${name}=`
  for (const part of document.cookie.split(';')) {
    const item = part.trim()
    if (item.startsWith(target)) {
      try {
        return decodeURIComponent(item.slice(target.length))
      } catch {
        return item.slice(target.length)
      }
    }
  }
  return ''
}

const instance = axios.create({
  withCredentials: true,
  timeout: 60000,
})

// 请求拦截：自动带上 CSRF 双重提交头 + 本地保存的 Bearer token（Cookie 仍是首选）
instance.interceptors.request.use((config) => {
  const csrf = getCookie('opm_csrf')
  if (csrf) config.headers['X-XSRF-TOKEN'] = csrf
  const token = localStorage.getItem(TOKEN_KEY)
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

// 响应拦截：统一处理 { code, message, data } 结构
instance.interceptors.response.use(
  (response) => {
    const body = response.data
    if (
      body &&
      typeof body === 'object' &&
      !(body instanceof Blob) &&
      typeof body.code === 'number' &&
      body.code !== 0 &&
      body.code !== 200
    ) {
      return Promise.reject(new ApiError(body.message || '请求失败', body.code, response.status))
    }
    return response
  },
  (error) => {
    if (error instanceof ApiError) return Promise.reject(error)
    const status: number = error.response?.status ?? 0
    const body = error.response?.data
    let message: string = body?.message || error.message || '网络异常，请稍后重试'
    if (error.code === 'ECONNABORTED') message = '请求超时，请稍后重试'
    if (status === 401 && !window.location.pathname.startsWith('/login')) {
      localStorage.removeItem(TOKEN_KEY)
      window.dispatchEvent(new Event('opm:unauthorized'))
    }
    return Promise.reject(new ApiError(message, body?.code ?? status, status))
  }
)

async function unwrap<T>(p: Promise<AxiosResponse<any>>): Promise<T> {
  const res = await p
  return res.data?.data as T
}

type Params = Record<string, any> | undefined

export const http = {
  get<T = any>(url: string, params?: Params, config?: AxiosRequestConfig): Promise<T> {
    return unwrap<T>(instance.get(url, { params, ...config }))
  },
  post<T = any>(url: string, data?: any, config?: AxiosRequestConfig): Promise<T> {
    return unwrap<T>(instance.post(url, data, config))
  },
  put<T = any>(url: string, data?: any, config?: AxiosRequestConfig): Promise<T> {
    return unwrap<T>(instance.put(url, data, config))
  },
  delete<T = any>(url: string, config?: AxiosRequestConfig): Promise<T> {
    return unwrap<T>(instance.delete(url, config))
  },
  upload<T = any>(url: string, formData: FormData): Promise<T> {
    return unwrap<T>(instance.post(url, formData))
  },
  downloadBlob(url: string, params?: Params) {
    return instance.get<Blob>(url, { params, responseType: 'blob' })
  },
  /** 以 blob 方式下载文件并触发浏览器保存（GET） */
  async download(url: string, params?: Params, fallbackName = 'download') {
    const res = await this.downloadBlob(url, params)
    const blob = res.data
    const disposition = String(res.headers['content-disposition'] || '')
    let filename = fallbackName
    const match = /filename\*?=(?:UTF-8'')?"?([^;"']+)"?/i.exec(disposition)
    if (match?.[1]) {
      try {
        filename = decodeURIComponent(match[1])
      } catch {
        filename = match[1]
      }
    }
    const href = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = href
    a.download = filename
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(href), 1000)
  },
  /** 以 POST 方式请求导出接口并触发下载 */
  async downloadPost(url: string, data?: any, fallbackName = 'download') {
    const res = await instance.post<Blob>(url, data, { responseType: 'blob' })
    const blob = res.data
    const disposition = String(res.headers['content-disposition'] || '')
    let filename = fallbackName
    const match = /filename\*?=(?:UTF-8'')?"?([^;"']+)"?/i.exec(disposition)
    if (match?.[1]) {
      try {
        filename = decodeURIComponent(match[1])
      } catch {
        filename = match[1]
      }
    }
    const href = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = href
    a.download = filename
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(href), 1000)
  },
}

// ============================================================
// 鉴权与个人设置
// ============================================================
export const searchApi = {
  search: (q: string) => http.get<GlobalSearchResult>('/api/search', { q }),
}

export const authApi = {
  login: (data: { employeeId: string; password: string }) =>
    http.post<{ token: string; user: UserInfo }>('/api/auth/login', data),
  me: () => http.get<UserInfo>('/api/auth/me'),
  logout: () => http.post<void>('/api/auth/logout'),
  updateProfile: (data: Partial<Pick<UserInfo, 'name' | 'phone' | 'email' | 'department'>>) =>
    http.put<UserInfo>('/api/users/profile', data),
  changePassword: (data: { oldPassword: string; newPassword: string }) =>
    http.put<void>('/api/users/change-password', data),
}

// ============================================================
// 看板
// ============================================================
export const dashboardApi = {
  overview: () => http.get<any>('/api/dashboard/overview'),
  reviewPipeline: () => http.get<any>('/api/dashboard/review-pipeline'),
  marketAnalysis: () => http.get<any>('/api/dashboard/market-analysis'),
}

// ============================================================
// 重点商机
// ============================================================
export const opportunityApi = {
  list: (params?: Params) => http.get<PageData<any>>('/api/opportunities', params),
  detail: (id: string) => http.get<any>(`/api/opportunities/${id}`),
  create: (data: any) => http.post<any>('/api/opportunities', data),
  update: (id: string, data: any) => http.put<any>(`/api/opportunities/${id}`, data),
  remove: (id: string) => http.delete<void>(`/api/opportunities/${id}`),
  updateProgress: (id: string, data: { currentProgress?: string; nextPlan?: string; risks?: string }) =>
    http.put<any>(`/api/opportunities/${id}/progress`, data),
  recycleBin: (params?: Params) => http.get<PageData<any>>('/api/opportunities/recycle-bin/list', params),
  restore: (id: string) => http.post<any>(`/api/opportunities/${id}/restore`),
  permanentDelete: (id: string) => http.delete<void>(`/api/opportunities/${id}/permanent`),
  wonList: (params?: Params) => http.get<PageData<any>>('/api/opportunities/won/list', params),
  exportExcel: (params?: Params) => http.download('/api/opportunities/export', params, '重点商机.xlsx'),
  template: () => http.download('/api/opportunities/download-template', undefined, '重点商机导入模板.xlsx'),
}

// ============================================================
// 普通商机
// ============================================================
export const normalApi = {
  list: (params?: Params) => http.get<PageData<any>>('/api/opportunities/normal', params),
  create: (data: any) => http.post<any>('/api/opportunities/normal', data),
  update: (id: string, data: any) => http.put<any>(`/api/opportunities/normal/${id}`, data),
  remove: (id: string) => http.delete<void>(`/api/opportunities/normal/${id}`),
  promote: (id: string, remarks?: string) =>
    http.post<any>(`/api/opportunities/normal/${id}/promote`, { remarks: remarks || undefined }),
  template: () => http.download('/api/opportunities/normal/download-template', undefined, '普通商机导入模板.xlsx'),
  uploadImport: (file: File) => {
    const fd = new FormData()
    fd.append('file', file)
    return http.upload<any>('/api/opportunities/normal/upload-import', fd)
  },
  promotionLogs: (params?: Params) => http.get<PageData<any>>('/api/opportunities/normal/promotion-logs', params),
  promotionStats: () => http.get<any>('/api/opportunities/normal/promotion-stats'),
}

// ============================================================
// 复核流水线
// ============================================================
export const reviewApi = {
  list: (params?: Params) => http.get<PageData<ReviewOpportunity>>('/api/review-opportunities', params),
  select: (id: string, notes?: string) => http.post<any>(`/api/review-opportunities/${id}/select`, { notes }),
  reject: (id: string, notes?: string) => http.post<any>(`/api/review-opportunities/${id}/reject`, { notes }),
  batch: (data: { ids: string[]; action: 'select' | 'reject' | 'reset'; notes?: string }) =>
    http.post<any>('/api/review-opportunities/batch', data),
  approve: (ids: string[]) => http.post<any>('/api/review-opportunities/approve', { ids }),
}

export const importBatchApi = {
  list: () => http.get<ImportBatch[]>('/api/import-batches'),
  detail: (id: string) => http.get<any>(`/api/import-batches/${id}`),
  cancel: (id: string) => http.post<any>(`/api/import-batches/${id}/cancel`),
  clear: (id: string) => http.post<any>(`/api/import-batches/${id}/clear`),
}

// ============================================================
// 待办
// ============================================================
export const todoApi = {
  list: (params?: Params) => http.get<PageData<TodoItem>>('/api/todos', params),
  create: (data: any) => http.post<TodoItem>('/api/todos', data),
  update: (id: string, data: any) => http.put<TodoItem>(`/api/todos/${id}`, data),
  remove: (id: string) => http.delete<void>(`/api/todos/${id}`),
  users: () => http.get<UserInfo[]>('/api/todos/users'),
  opportunities: () => http.get<{ id: string; name: string }[]>('/api/todos/opportunities'),
}

// ============================================================
// 风险
// ============================================================
export const riskApi = {
  scan: () => http.post<any>('/api/risk/scan', {}),
  active: (params?: Params) => http.get<PageData<TodoItem>>('/api/risk/active', params),
  scanLogs: (params?: Params) => http.get<PageData<any>>('/api/risk/scan-logs', params),
  statsLevel: () => http.get<any>('/api/risk/stats/level'),
  statsType: () => http.get<{ list: any[] }>('/api/risk/stats/type'),
}

// ============================================================
// 规则
// ============================================================
export const rulesApi = {
  keyRules: () => http.get<KeyRule[]>('/api/rules/key-rules'),
  createKeyRule: (data: any) => http.post<any>('/api/rules/key-rules', data),
  updateKeyRule: (id: number, data: any) => http.put<any>(`/api/rules/key-rules/${id}`, data),
  deleteKeyRule: (id: number) => http.delete<void>(`/api/rules/key-rules/${id}`),
  riskRules: () => http.get<RiskRule[]>('/api/rules/risk-rules'),
  createRiskRule: (data: any) => http.post<any>('/api/rules/risk-rules', data),
  updateRiskRule: (id: number, data: any) => http.put<any>(`/api/rules/risk-rules/${id}`, data),
  deleteRiskRule: (id: number) => http.delete<void>(`/api/rules/risk-rules/${id}`),
}

// ============================================================
// 基础数据：销售品 / 自定义字段
// ============================================================
export const productApi = {
  list: (params?: Params) => http.get<PageData<Product>>('/api/products', params),
  create: (data: any) => http.post<Product>('/api/products', data),
  update: (id: string, data: any) => http.put<Product>(`/api/products/${id}`, data),
  remove: (id: string) => http.delete<void>(`/api/products/${id}`),
}

export const customFieldApi = {
  list: () => http.get<CustomField[]>('/api/custom-fields'),
  create: (data: any) => http.post<CustomField>('/api/custom-fields', data),
  update: (id: string, data: any) => http.put<CustomField>(`/api/custom-fields/${id}`, data),
  remove: (id: string) => http.delete<void>(`/api/custom-fields/${id}`),
}

// ============================================================
// 系统管理：用户 / 操作日志
// ============================================================
export const userApi = {
  list: () => http.get<UserInfo[]>('/api/users'),
  create: (data: any) => http.post<UserInfo>('/api/users', data),
  update: (id: string, data: any) => http.put<UserInfo>(`/api/users/${id}`, data),
  resetPassword: (id: string, password: string) => http.put<void>(`/api/users/${id}/reset-password`, { password }),
  remove: (id: string) => http.delete<void>(`/api/users/${id}`),
}

export const operationLogApi = {
  list: (params?: Params) => http.get<PageData<OperationLog>>('/api/operation-logs', params),
}

// ============================================================
// AI 报告与配置
// ============================================================
export const aiReportApi = {
  list: (params?: Params) => http.get<PageData<AIReport>>('/api/ai-reports', params),
  usage: () => http.get<any>('/api/ai-reports/stats/usage'),
  detail: (id: string) => http.get<AIReport>(`/api/ai-reports/${id}`),
  status: () => http.get<any>('/api/ai-reports/status'),
  generate: (opportunityId: string, reportType = 'analysis') =>
    http.post<{ id: string; status: string }>('/api/ai-reports/generate', { opportunityId, reportType }),
  analyzeAll: () => http.post<{ id: string; status: string }>('/api/ai-reports/analyze-all', {}),
  generateResourcePool: () => http.post<{ id: string; status: string }>('/api/ai-reports/generate-resource-pool-report', {}),
  remove: (id: string) => http.delete<void>(`/api/ai-reports/${id}`),
  download: (id: string) => http.download(`/api/ai-reports/${id}/download`, undefined, 'AI分析报告.html'),
}

export const aiSettingsApi = {
  list: () => http.get<AISetting[]>('/api/ai-settings'),
  save: (items: { key: string; value: string }[]) => http.put<void>('/api/ai-settings', { items }),
  test: (data: { provider?: string; apiKey?: string; model?: string; openclawUrl?: string; openclawToken?: string }) =>
    http.post<{ openclaw: string | null; cloud: string | null }>('/api/ai-settings/test', data),
}

// ============================================================
// 周报与归档
// ============================================================
export const weeklyApi = {
  summary: (params?: Params) => http.get<any>('/api/weekly-report/summary', params),
  generate: (data?: { startDate?: string; endDate?: string }) =>
    http.post<{ report: string; summary: any }>('/api/weekly-report/generate', data || {}),
  stalled: () => http.get<any>('/api/weekly-report/stalled'),
}

export const archiveApi = {
  list: (params?: Params) => http.get<PageData<any>>('/api/key-archives', params),
  weekDetail: (weekNumber: string, params?: Params) =>
    http.get<PageData<any>>(`/api/key-archives/week/${encodeURIComponent(weekNumber)}`, params),
  snapshot: () => http.post<any>('/api/key-archives/snapshot', {}),
}
