export type ReviewStatus = 'pending' | 'in_progress' | 'completed' | 'cancelled'

export interface Review {
  id: string
  opportunityId: string
  title?: string
  content?: string
  status: ReviewStatus
  scheduledAt?: string
  reviewerIds?: string[]
  result?: string
  createdBy: string
  createdAt: string
  updatedAt: string
}
