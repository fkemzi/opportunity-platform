export type UserRole = 'admin' | 'user'

export interface User {
  id: string
  employeeId: string
  name: string
  avatar?: string
  phone?: string
  email?: string
  department?: string
  role: UserRole
  status: number
  lastLoginAt?: string
  createdAt: string
  updatedAt: string
}
