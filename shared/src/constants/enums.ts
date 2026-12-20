// ============================================================
// 商机阶段
// ============================================================
export const STAGES = [
  '1-发现商机',
  '2-参与客户需求调研',
  '3-参与客户方案编写',
  '4-参与客户投标',
  '5-客户合同签订',
  '6-项目立项',
  '7-采购',
  '赢单',
  '输单',
] as const

export type Stage = (typeof STAGES)[number]

// ============================================================
// 商机级别
// ============================================================
export const LEVELS = ['S', 'A', 'B', 'C'] as const
export type Level = (typeof LEVELS)[number]

export const LEVEL_LABELS: Record<string, string> = {
  S: '公司级',
  A: '事业部级',
  B: '大区级',
  C: '其它',
  '公司级': '公司级',
  '事业部级': '事业部级',
  '大区级': '大区级',
  '其它': '其它',
}

export const LEVEL_COLORS: Record<string, string> = {
  S: '#ff4d4f',
  A: '#fa8c16',
  B: '#52c41a',
  C: '#1677ff',
  '公司级': '#722ed1',
  '事业部级': '#13c2c2',
  '大区级': '#eb2f96',
  '其它': '#999',
}

// ============================================================
// 大区
// ============================================================
export const REGIONS = ['华东', '华南', '华北', '西北', '西南'] as const
export type Region = (typeof REGIONS)[number]

// ============================================================
// 签单预测
// ============================================================
export const PREDICTIONS = [
  'Q1A', 'Q1B', 'Q1C',
  'Q2A', 'Q2B', 'Q2C',
  'Q3A', 'Q3B', 'Q3C',
  'Q4A', 'Q4B', 'Q4C',
  '其它',
] as const

// ============================================================
// 项目风险
// ============================================================
export const RISKS = ['高风险', '中风险', '低风险', '无风险'] as const

// ============================================================
// 风险等级选项
// ============================================================
export const RISK_LEVEL_OPTIONS = [
  { value: 'high', label: '高风险', color: 'red' },
  { value: 'medium', label: '中风险', color: 'orange' },
  { value: 'low', label: '低风险', color: 'green' },
] as const

export const RISK_LEVEL_LABELS: Record<string, string> = {
  high: '高风险',
  medium: '中风险',
  low: '低风险',
}

// ============================================================
// 复核状态
// ============================================================
export const REVIEW_STATUS_COLORS: Record<string, string> = {
  pending: 'default',
  selected: 'blue',
  approved: 'green',
  rejected: 'red',
}

export const REVIEW_STATUS_LABELS: Record<string, string> = {
  pending: '待复核',
  selected: '已选中',
  approved: '已通过',
  rejected: '已淘汰',
}

// ============================================================
// 待办选项
// ============================================================
export const TODO_STATUS_OPTIONS = [
  { value: 'pending', label: '待处理' },
  { value: 'in_progress', label: '处理中' },
  { value: 'completed', label: '已完成' },
  { value: 'cancelled', label: '已取消' },
] as const

export const TODO_PRIORITY_OPTIONS = [
  { value: 'low', label: '低' },
  { value: 'medium', label: '中' },
  { value: 'high', label: '高' },
  { value: 'urgent', label: '紧急' },
] as const

export const TODO_TYPE_OPTIONS = [
  { value: 'risk', label: '风险' },
  { value: 'followup', label: '跟进' },
  { value: 'other', label: '其他' },
] as const
