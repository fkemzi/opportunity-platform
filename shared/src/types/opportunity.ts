import type { User } from './user.js'

// 商机级别
export type OpportunityLevel = 'S' | 'A' | 'B' | 'C'

// 商机类型
export type OpportunityType = 'normal' | 'key'

// 重点商机
export interface Opportunity {
  id: string
  name: string
  customerName?: string
  region?: string
  province?: string
  city?: string
  predictedAmount?: number
  profit?: number
  products?: string
  productType?: string
  stage?: string
  ownerId?: string
  owner?: User
  presalesOwner?: string
  expectedCloseDate?: string
  level: OpportunityLevel
  currentProgress?: string
  nextPlan?: string
  risks?: string
  projectRisk?: string
  riskDescription?: string
  riskMeasures?: string
  requirementScenario?: string
  contractPath?: string
  lastProgressUpdate?: string
  crmId?: number
  status: number
  type?: OpportunityType
  createdBy?: string
  importedAt?: string
  lastOperator?: string
  // 复核来源
  reviewBatchId?: string
  reviewSourceId?: string
  createdAt: string
  updatedAt: string
  customFields?: Record<string, unknown>
}

// 复核商机状态
export type ReviewOppStatus = 'pending' | 'selected' | 'approved' | 'rejected'

// 复核商机
export interface ReviewOpportunity {
  id: string
  batchId: string
  name: string
  customerName?: string
  region?: string
  province?: string
  city?: string
  predictedAmount?: number
  profit?: number
  projectTotalProfit?: number
  products?: string
  productType?: string
  stage?: string
  level?: string
  ownerName?: string
  presalesOwner?: string
  expectedCloseDate?: string
  expectedSignDate?: string
  solutionManager?: string
  competitors?: string
  currentProgress?: string
  nextPlan?: string
  projectRisk?: string
  // 复核流程
  reviewStatus: ReviewOppStatus
  reviewerId?: string
  reviewerName?: string
  reviewNotes?: string
  reviewedAt?: string
  approvedAt?: string
  promotedToId?: string
  // 去重
  duplicateHash?: string
  isDuplicate?: number
  duplicateInKey?: number
  keyMatchId?: string
  // 审计
  createdBy?: string
  createdAt: string
  updatedAt: string
}

// 导入批次
export interface ImportBatch {
  id: string
  batchName: string
  totalCount: number
  successCount: number
  duplicateCount: number
  keyDuplicateCount: number
  fileName?: string
  status: 'importing' | 'completed' | 'cancelled'
  importedBy?: string
  importedAt?: string
  createdAt: string
  updatedAt: string
}

// 导入批次摘要
export interface ImportBatchSummary {
  id: string
  batchName: string
}

// 复核管线统计
export interface ReviewPipelineStats {
  batchStats: {
    totalBatches?: number
    totalImported?: number
    totalSuccess?: number
    totalBatchDup?: number
    totalKeyDup?: number
    [key: string]: unknown
  }
  reviewStats: {
    pending: number
    selected: number
    approved: number
    rejected: number
    total: number
    passRate: number
  }
}

// 商机大盘分析
export interface MarketAnalysis {
  overview: {
    totalKey: number
    totalAmount: number
    totalProfit: number
    wonCount: number
    lostCount: number
    wonAmount: number
    winRate: number
  }
  regions: Array<{ region: string; count: number; amount: number }>
  stages: Array<{ stage: string; count: number; amount: number }>
  levels: Array<{ level: string; count: number; amount: number }>
}
