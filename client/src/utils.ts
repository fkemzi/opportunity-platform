import dayjs from 'dayjs'
import {
  LEVELS,
  LEVEL_LABELS,
  REGIONS,
  REVIEW_STATUS_LABELS,
  RISK_LEVEL_LABELS,
  STAGES,
  TODO_PRIORITY_OPTIONS,
  TODO_STATUS_OPTIONS,
} from '@project/shared/constants'
import { ApiError } from './api'

export const STAGE_OPTIONS = STAGES.map((s) => ({ value: s, label: s }))

export const LEVEL_OPTIONS = LEVELS.map((l) => ({ value: l, label: `${l}（${LEVEL_LABELS[l]}）` }))

export const REGION_OPTIONS = REGIONS.map((r) => ({ value: r, label: r }))

export const REVIEW_STATUS_OPTIONS = Object.entries(REVIEW_STATUS_LABELS).map(([value, label]) => ({ value, label }))

export const PRIORITY_OPTIONS = TODO_PRIORITY_OPTIONS.map((o) => ({ value: o.value, label: o.label }))

export const TODO_STATUS_FILTER_OPTIONS = TODO_STATUS_OPTIONS.map((o) => ({ value: o.value, label: o.label }))

export const PROJECT_RISK_OPTIONS = ['高', '中', '低', '无'].map((v) => ({ value: v, label: v }))

export function getErrorMessage(error: unknown, fallback = '操作失败'): string {
  if (error instanceof ApiError) return error.message
  if (error instanceof Error) return error.message || fallback
  return fallback
}

export function fmtNum(value: any, digits = 2): string {
  const n = Number(value)
  if (!Number.isFinite(n)) return '-'
  return n.toLocaleString('zh-CN', { minimumFractionDigits: digits, maximumFractionDigits: digits })
}

/** 元 → 万元显示 */
export function fmtWanFromYuan(value: any, digits = 2): string {
  const n = Number(value)
  if (!Number.isFinite(n)) return '-'
  return `${fmtNum(n / 10000, digits)} 万`
}

/** 已经是万元单位的数值 → 加千分位 */
export function fmtWan(value: any, digits = 2): string {
  const n = Number(value)
  if (!Number.isFinite(n)) return '-'
  return `${fmtNum(n, digits)} 万`
}

export function fmtMoney(value: any): string {
  const n = Number(value)
  if (!Number.isFinite(n)) return '-'
  return n.toLocaleString('zh-CN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })
}

export function fmtDate(value: any, pattern = 'YYYY-MM-DD HH:mm'): string {
  if (!value) return '-'
  const d = dayjs(value)
  return d.isValid() ? d.format(pattern) : String(value)
}

export function levelLabel(level?: string | null): string {
  if (!level) return '-'
  return LEVEL_LABELS[level] ? `${level}·${LEVEL_LABELS[level]}` : level
}

export function reviewStatusLabel(status?: string | null): string {
  if (!status) return '-'
  return REVIEW_STATUS_LABELS[status] || status
}

export function riskLevelLabel(level?: string | null): string {
  if (!level) return '-'
  return RISK_LEVEL_LABELS[level] || level
}

export function priorityLabel(priority?: string | null): string {
  const item = TODO_PRIORITY_OPTIONS.find((o) => o.value === priority)
  return item?.label || priority || '-'
}

export function todoStatusLabel(status?: string | null): string {
  const item = TODO_STATUS_OPTIONS.find((o) => o.value === status)
  return item?.label || status || '-'
}
