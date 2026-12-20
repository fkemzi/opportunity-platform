export type TodoStatus = 'pending' | 'in_progress' | 'completed' | 'cancelled'
export type TodoPriority = 'low' | 'medium' | 'high' | 'urgent'
export type TodoType = 'risk' | 'followup' | 'other'
export type FollowupType = 'progress' | 'issue' | 'measure' | 'result'

export interface Todo {
  id: string
  content: string
  dueDate?: string
  assigneeId?: string
  status: TodoStatus
  priority: TodoPriority
  opportunityId?: string
  type: TodoType
  riskLevel?: 'high' | 'medium' | 'low'
  source?: string
  ruleId?: number
  ruleName?: string
  createdAt: string
  updatedAt: string
}

export interface TodoFollowup {
  id: string
  todoId: string
  type: FollowupType
  content: string
  progressStatus?: string
  nextProgress?: string
  nextPlan?: string
  weekNumber?: string
  followupAt?: string
  createdBy: string
  opportunityId?: string
  createdAt: string
}
