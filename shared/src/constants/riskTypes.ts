// ============================================================
// 风险类型元数据（17 种）
// 前后端完全一致的映射
// ============================================================
export interface RiskTypeMeta {
  label: string
  description: string
  defaultParams?: Record<string, unknown>
}

export const RISK_TYPE_META: Record<string, RiskTypeMeta> = {
  stale_45d:              { label: '未跟进超 45 天',       description: '商机超过45天未有跟进记录' },
  sa_stall:               { label: 'S/A 级停滞',          description: 'S/A级商机阶段超过30天未更新' },
  stage_stall:            { label: '阶段停滞',             description: '商机阶段超过60天未更新' },
  sign_past:              { label: '签约日已过',            description: '预计签约日期已过但未签约' },
  fields_missing:         { label: '关键字段缺失',          description: '关键字段（金额/阶段/负责人）为空' },
  high_risk_not_updated:  { label: '中高风险未更新',       description: '标为中高风险的商机超过15天未更新进展' },
  sign_receive_abnormal:  { label: '签约签收间隔异常',      description: '签约日期与签收日期间隔超过90天' },
  expected_past:          { label: '预计时间已过',          description: '预计签单日期已过但阶段仍为早期' },
  sign_receive_short:     { label: '签约签收间隔≤3天',     description: '签约日期与签收日期间隔过短' },
  amount_500w:            { label: '商机金额≥500万',       description: '商机预测金额超过500万' },
  low_stage_old:          { label: '阶段低且建立超150天',   description: '阶段处于早期且创建超过150天' },
  budget_not_approved:    { label: '预算未批复且阶段高',     description: '预算未批复但阶段已到后期' },
  zero_amount:            { label: '商机金额≤0元',         description: '商机预测金额为0或负数' },
  zero_profit:            { label: '毛利金额≤0元',         description: '毛利金额为0或负数' },
  profit_low_15:          { label: '预估毛利≤15%',         description: '预估毛利率低于15%' },
  profit_high_60:         { label: '预估毛利≥60%',         description: '预估毛利率高于60%' },
  total_profit_le_after_tax: { label: '项目总毛利≤项目税后总毛利', description: '项目总毛利小于等于税后总毛利' },
}

// 风险类型 label 映射（用于后端快速查找）
export const RISK_TYPE_LABEL: Record<string, string> = Object.fromEntries(
  Object.entries(RISK_TYPE_META).map(([key, meta]) => [key, meta.label])
)
