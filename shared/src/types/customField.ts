export type CustomFieldType = 'text' | 'number' | 'select' | 'multi_select' | 'date' | 'person' | 'rich_text'

export interface CustomField {
  id: string
  fieldName: string
  fieldCode: string
  fieldType: CustomFieldType
  defaultValue?: string
  isRequired: boolean
  isFilterable: boolean
  isSystem: boolean
  options?: string[]
  displayOrder: number
  width: number
  status: number
  createdBy?: string
  createdAt: string
  updatedAt: string
}

export interface Comment {
  id: string
  opportunityId: string
  content: string
  mentions?: string[]
  parentId?: string
  createdBy: string
  createdAt: string
  updatedAt: string
}

export interface ProgressHistory {
  id: string
  opportunityId: string
  fieldName?: string
  oldValue?: string
  newValue?: string
  operatorId?: string
  remark?: string
  createdAt: string
}
