// 17 种风险类型
export type RiskRuleType =
  | 'stale_45d'
  | 'sa_stall'
  | 'stage_stall'
  | 'sign_past'
  | 'fields_missing'
  | 'high_risk_not_updated'
  | 'sign_receive_abnormal'
  | 'expected_past'
  | 'sign_receive_short'
  | 'amount_500w'
  | 'low_stage_old'
  | 'budget_not_approved'
  | 'zero_amount'
  | 'zero_profit'
  | 'profit_low_15'
  | 'profit_high_60'
  | 'total_profit_le_after_tax'

export type RiskLevel = 'high' | 'medium' | 'low'

export interface RiskRule {
  id: number
  name: string
  type: RiskRuleType | string
  description: string
  riskLevel: RiskLevel
  level: RiskLevel
  enabled: boolean
  params: Record<string, unknown>
  createdAt: string
  updatedAt: string
}
