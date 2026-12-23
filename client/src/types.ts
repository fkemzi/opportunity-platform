export interface UserInfo {
  id: string
  employeeId: string
  name: string
  avatar?: string | null
  phone?: string | null
  email?: string | null
  department?: string | null
  role: 'admin' | 'user' | string
  status?: number
  lastLoginAt?: string | null
  createdAt?: string
}

export interface PageData<T = any> {
  list: T[]
  total: number
  page: number
  pageSize: number
  [key: string]: any
}

/** 商机（重点/普通共用同一张 opportunities 表） */
export interface Opportunity {
  id: string
  name: string
  customerName?: string | null
  level?: string | null
  stage?: string | null
  region?: string | null
  province?: string | null
  city?: string | null
  predictedAmount?: number | string | null
  profit?: number | string | null
  projectTotalProfit?: number | string | null
  grossMarginRate?: number | null
  products?: string | null
  productType?: string | null
  ownerId?: string | null
  ownerName?: string | null
  owner?: { id: string; name: string; avatar?: string } | null
  presalesOwner?: string | null
  expectedCloseDate?: string | null
  expectedSignDate?: string | null
  crmId?: number | null
  currentProgress?: string | null
  nextPlan?: string | null
  risks?: string | null
  projectRisk?: string | null
  riskDescription?: string | null
  riskMeasures?: string | null
  lastProgressUpdate?: string | null
  status?: number
  type?: 'key' | 'normal' | string
  closeReason?: string | null
  createdAt?: string
  updatedAt?: string
  reviewBatchId?: string | null
  reviewSourceId?: string | null
  /** 列表接口聚合的活跃风险字段 */
  riskTypes?: string[]
  riskRuleIds?: number[]
  riskLevel?: string | null
  riskCount?: number
  [key: string]: any
}

export interface ReviewOpportunity {
  id: string
  batchId?: string
  name: string
  customerName?: string | null
  level?: string | null
  stage?: string | null
  region?: string | null
  province?: string | null
  predictedAmount?: number | string | null
  profit?: number | string | null
  ownerName?: string | null
  presalesOwner?: string | null
  reviewStatus?: string | null
  createdAt?: string
  updatedAt?: string
  batch?: { id: string; batchName?: string } | null
  [key: string]: any
}

export interface TodoItem {
  id: string
  content: string
  dueDate?: string | null
  assigneeId?: string | null
  status?: string
  priority?: string
  opportunityId?: string | null
  opportunity?: { id: string; name: string } | null
  ruleId?: number | null
  ruleName?: string | null
  riskLevel?: string | null
  riskType?: string | null
  riskTypeLabel?: string | null
  source?: string | null
  remark?: string | null
  isOverdue?: boolean
  followupCount?: number
  createdBy?: string | null
  creator?: { id: string; name: string } | null
  createdAt?: string
  [key: string]: any
}

export interface KeyRule {
  id: number
  name: string
  field: string
  operator: string
  value: string
  logic?: string
  priority?: number
  enabled?: number
  remark?: string | null
}

export interface RiskRule {
  id: number
  name: string
  type: string
  field?: string | null
  operator?: string | null
  value?: string | null
  params?: Record<string, any> | string | null
  level?: 'high' | 'medium' | 'low' | string
  enabled?: number
  remark?: string | null
}

export interface Product {
  id: string
  name: string
  sku: string
  category?: string | null
  spec?: string | null
  unit?: string | null
  price?: number | string | null
  cost?: number | string | null
  profitRate?: number | string | null
  description?: string | null
  status?: number
  isMain?: number
  createdAt?: string
  [key: string]: any
}

export interface CustomField {
  id: string
  fieldName: string
  fieldCode: string
  fieldType: string
  defaultValue?: string | null
  isRequired?: number
  isFilterable?: number
  isSystem?: number
  options?: any
  displayOrder?: number
  width?: number
  status?: number
  [key: string]: any
}

export interface OperationLog {
  id: string
  entity_type?: string
  entity_id?: string | null
  operation?: string
  field_name?: string | null
  old_value?: string | null
  new_value?: string | null
  operator_id?: string | null
  ip_address?: string | null
  created_at?: string
  user_name?: string | null
  target_name?: string | null
  details?: string | null
  target_type?: string | null
  target_id?: string | null
  [key: string]: any
}

export interface AIReport {
  id: string
  opportunityId?: string | null
  reportType?: string
  title?: string
  summary?: string | null
  htmlContent?: string | null
  content?: string | null
  status?: string
  createdAt?: string
  updatedAt?: string
  opportunity?: Opportunity | null
  [key: string]: any
}

export interface AISetting {
  key: string
  value?: string
  rawValue?: string
  isSecret?: boolean
  description?: string | null
  updatedAt?: string
  [key: string]: any
}

export interface ImportBatch {
  id: string
  batchName?: string
  status?: string
  totalCount?: number
  successCount?: number
  duplicateCount?: number
  keyDuplicateCount?: number
  createdAt?: string
  [key: string]: any
}

/** 顶栏全局搜索结果项（接口返回 _type / _label / _sub / _route） */
export interface GlobalSearchItem {
  id?: string
  _type: 'opportunity' | 'review' | 'batch'
  _label: string
  _sub?: string
  _route: string
  [key: string]: any
}

export interface GlobalSearchResult {
  opportunities: GlobalSearchItem[]
  reviews: GlobalSearchItem[]
  batches: GlobalSearchItem[]
}
