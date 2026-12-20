import { DataTypes } from 'sequelize'
import { sequelize } from '../config/database.js'

// 重新导出 sequelize 实例
export { sequelize }

// 用户模型
export const User = sequelize.define(
  'User',
  {
    id: { type: DataTypes.UUID, primaryKey: true },
    employeeId: { type: DataTypes.STRING(50), allowNull: false, unique: true, field: 'employee_no' },
    passwordHash: { type: DataTypes.STRING(255), allowNull: false, field: 'password' },
    name: { type: DataTypes.STRING(100), allowNull: false },
    avatar: { type: DataTypes.STRING(500) },
    phone: { type: DataTypes.STRING(20) },
    email: { type: DataTypes.STRING(100) },
    department: { type: DataTypes.STRING(100) },
    role: { type: DataTypes.ENUM('admin', 'user'), defaultValue: 'user' },
    status: { type: DataTypes.TINYINT, defaultValue: 1 },
    lastLoginAt: { type: DataTypes.DATE, field: 'last_login_at' },
  },
  {
    tableName: 'users',
    timestamps: true,
    underscored: true,
  }
)

// 商机模型
export const Opportunity = sequelize.define(
  'Opportunity',
  {
    id: { type: DataTypes.UUID, primaryKey: true },
    name: { type: DataTypes.STRING(200), allowNull: false },
    opportunityCode: { type: DataTypes.STRING(100), field: 'opportunity_code' },
    customerName: { type: DataTypes.STRING(200) },
    finalUser: { type: DataTypes.STRING(200), field: 'final_user' },
    region: { type: DataTypes.STRING(100) },
    province: { type: DataTypes.STRING(100) },
    city: { type: DataTypes.STRING(50) },
    district: { type: DataTypes.STRING(50) },
    predictedAmount: { type: DataTypes.DECIMAL(15, 2), defaultValue: 0.0 },
    profit: { type: DataTypes.DECIMAL(15, 2), defaultValue: 0.0 },
    products: { type: DataTypes.STRING(500) },
    productType: { type: DataTypes.STRING(100), field: 'product_type' },
    stage: { type: DataTypes.STRING(50) },
    ownerId: { type: DataTypes.STRING(100) },
    ownerName: { type: DataTypes.STRING(100) },
    presalesOwner: { type: DataTypes.STRING(100) },
    expectedCloseDate: { type: DataTypes.STRING(20) },
    level: { type: DataTypes.ENUM('S', 'A', 'B', 'C', '公司级', '事业部级', '大区级', '其它'), defaultValue: '其它' },
    currentProgress: { type: DataTypes.TEXT },
    nextPlan: { type: DataTypes.TEXT },
    risks: { type: DataTypes.TEXT },
    projectRisk: { type: DataTypes.STRING(50) },
    riskDescription: { type: DataTypes.TEXT },
    riskMeasures: { type: DataTypes.TEXT },
    lastProgressUpdate: { type: DataTypes.DATE },
    crmId: { type: DataTypes.INTEGER, field: 'crm_id' },
    status: { type: DataTypes.TINYINT, defaultValue: 1 },
    closeReason: { type: DataTypes.TEXT, field: 'close_reason' },
    createdBy: { type: DataTypes.UUID },
    // 商机类型: normal=普通商机, key=重点项目
    type: { type: DataTypes.ENUM('normal', 'key'), defaultValue: 'key' },
    // 是否从正常列表隐藏（用于复核流程）
    hideFromNormalList: { type: DataTypes.TINYINT, defaultValue: 0, field: 'hide_from_normal_list' },
    // 升级为重点项目的时间和操作人
    promotedAt: { type: DataTypes.DATE, field: 'promoted_at' },
    promotedBy: { type: DataTypes.UUID, field: 'promoted_by' },
    // 导入时间(北京时间)
    importedAt: { type: DataTypes.DATE, field: 'imported_at' },
    // 最后操作人员
    lastOperator: { type: DataTypes.STRING(100), field: 'last_operator' },
    // 导入模板新增字段
    requirementScenario: { type: DataTypes.TEXT },
    contractPath: { type: DataTypes.STRING(200) },
    l1l2: { type: DataTypes.ENUM('L1', 'L2', 'L3') },
    contractMethod: { type: DataTypes.STRING(50) },
    opportunitySource: { type: DataTypes.STRING(50) },
    solutionManager: { type: DataTypes.STRING(100) },
    expectedSignDate: { type: DataTypes.DATEONLY },
    department: { type: DataTypes.STRING(50) },
    customerType: { type: DataTypes.STRING(50) },
    customerLevel: { type: DataTypes.STRING(20) },
    companyCategory: { type: DataTypes.STRING(50) },
    customerStage: { type: DataTypes.STRING(50) },
    opportunityProvider: { type: DataTypes.STRING(100) },
    currentSupport: { type: DataTypes.STRING(20) },
    orgCategory: { type: DataTypes.STRING(50) },
    expectedReceiveDate: { type: DataTypes.DATEONLY },
    receiveConfidence: { type: DataTypes.STRING(20) },
    projectTotalProfit: { type: DataTypes.DECIMAL(15, 2) },
    operatorType: { type: DataTypes.STRING(50) },
    finalUserSelect: { type: DataTypes.STRING(100) },
    contractConfidence: { type: DataTypes.STRING(20) },
    level1Industry: { type: DataTypes.STRING(50) },
    lastMonthStage: { type: DataTypes.STRING(50) },
    lastQuarterStage: { type: DataTypes.STRING(50) },
    unfollowedDays: { type: DataTypes.INTEGER, defaultValue: 0 },
    weeklyProgress: { type: DataTypes.TEXT },
    excludeAmount: { type: DataTypes.DECIMAL(15, 2) },
    excludeReason: { type: DataTypes.STRING(200) },
    // 2025年新增字段
    isPureCooperation: { type: DataTypes.TINYINT, defaultValue: 0 },
    budgetApproved: { type: DataTypes.STRING(20) },
    competitors: { type: DataTypes.STRING(500) },
    customerWon: { type: DataTypes.TINYINT, defaultValue: 0 },
    sharedPerson: { type: DataTypes.STRING(200) },
    bigDealStage: { type: DataTypes.STRING(50) },
    bigDealProgress: { type: DataTypes.TEXT },
    yearValue: { type: DataTypes.STRING(10) },
    quarter: { type: DataTypes.STRING(10) },
    monthValue: { type: DataTypes.STRING(10) },
    crmFollowDate: { type: DataTypes.DATEONLY },
    opportunityDate: { type: DataTypes.DATEONLY },
    keyFlag: { type: DataTypes.TINYINT, defaultValue: 0 },
    keyType: { type: DataTypes.STRING(50) },
    crmKeyFlag: { type: DataTypes.STRING(50), field: 'crm_key_flag' },
    keyHealth: { type: DataTypes.STRING(50) },
    loseDescription: { type: DataTypes.TEXT },
    loseDate: { type: DataTypes.DATEONLY },
    healthBasis: { type: DataTypes.TEXT },
    createDate: { type: DataTypes.DATEONLY },
    operatorProjectType: { type: DataTypes.STRING(50) },
    isBigDeal: { type: DataTypes.TINYINT, defaultValue: 0 },
    // V2.0 复核来源追溯
    reviewBatchId: { type: DataTypes.STRING(36), field: 'review_batch_id', comment: '来源批次ID' },
    reviewSourceId: { type: DataTypes.STRING(36), field: 'review_source_id', comment: '来源复核记录ID' },
  },
  {
    tableName: 'opportunities',
    timestamps: true,
    underscored: true,
    hooks: {
      beforeCreate: (opp) => sanitizeDateFields(opp),
      beforeUpdate: (opp) => sanitizeDateFields(opp),
      beforeBulkCreate: (instances) => instances.forEach(opp => sanitizeDateFields(opp)),
    },
  }
)

// 全局日期字段清洗：拦截所有 CREATE/UPDATE，确保 DATEONLY 字段不传非法值到 MySQL
function sanitizeDateFields(instance) {
  const dateFields = ['opportunityDate', 'expectedSignDate', 'expectedReceiveDate', 'crmFollowDate', 'createDate', 'loseDate']
  dateFields.forEach(f => {
    const v = instance.getDataValue ? instance.getDataValue(f) : instance[f]
    if (v === undefined || v === null) {
      instance.set ? instance.set(f, null) : (instance[f] = null)
      return
    }
    if (v instanceof Date) {
      if (isNaN(v.getTime())) {
        instance.set ? instance.set(f, null) : (instance[f] = null)
      } else {
        const d = v.toISOString().slice(0, 10)
        instance.set ? instance.set(f, d) : (instance[f] = d)
      }
      return
    }
    const s = String(v).trim()
    if (!s || /^\s*$/.test(s) || /invalid\s*date/i.test(s) || s === 'NaN' || s === 'null' || s === 'undefined') {
      instance.set ? instance.set(f, null) : (instance[f] = null)
    }
  })
}

// 商机进展历史
export const ProgressHistory = sequelize.define(
  'ProgressHistory',
  {
    id: { type: DataTypes.UUID, primaryKey: true },
    opportunityId: { type: DataTypes.UUID, allowNull: false },
    fieldName: { type: DataTypes.STRING(50) },
    oldValue: { type: DataTypes.TEXT },
    newValue: { type: DataTypes.TEXT },
    operatorId: { type: DataTypes.UUID },
    remark: { type: DataTypes.TEXT },
  },
  {
    tableName: 'opportunity_progress_history',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: false,
    underscored: true,
  }
)

// 自定义字段配置
export const CustomField = sequelize.define(
  'CustomField',
  {
    id: { type: DataTypes.UUID, primaryKey: true },
    fieldName: { type: DataTypes.STRING(100), allowNull: false },
    fieldCode: { type: DataTypes.STRING(50), allowNull: false, unique: true },
    fieldType: {
      type: DataTypes.ENUM('text', 'number', 'select', 'multi_select', 'date', 'person', 'rich_text'),
      allowNull: false,
    },
    defaultValue: { type: DataTypes.STRING(500) },
    isRequired: { type: DataTypes.TINYINT, defaultValue: 0 },
    isFilterable: { type: DataTypes.TINYINT, defaultValue: 1 },
    isSystem: { type: DataTypes.TINYINT, defaultValue: 0 },
    options: { type: DataTypes.JSON },
    displayOrder: { type: DataTypes.INTEGER, defaultValue: 0 },
    width: { type: DataTypes.INTEGER, defaultValue: 150 },
    status: { type: DataTypes.TINYINT, defaultValue: 1 },
    createdBy: { type: DataTypes.UUID },
  },
  {
    tableName: 'custom_fields',
    timestamps: true,
    underscored: true,
  }
)

// 商机自定义字段值
export const OpportunityCustomFieldValue = sequelize.define(
  'OpportunityCustomFieldValue',
  {
    id: { type: DataTypes.UUID, primaryKey: true },
    opportunityId: { type: DataTypes.UUID, allowNull: false },
    fieldId: { type: DataTypes.UUID, allowNull: false },
    fieldCode: { type: DataTypes.STRING(50), allowNull: false },
    fieldType: { type: DataTypes.STRING(20), allowNull: false },
    value: { type: DataTypes.TEXT },
  },
  {
    tableName: 'opportunity_custom_field_values',
    timestamps: true,
    underscored: true,
  }
)

// 评论
export const Comment = sequelize.define(
  'Comment',
  {
    id: { type: DataTypes.UUID, primaryKey: true },
    opportunityId: { type: DataTypes.UUID, allowNull: false },
    content: { type: DataTypes.TEXT, allowNull: false },
    mentions: { type: DataTypes.JSON },
    parentId: { type: DataTypes.UUID },
    createdBy: { type: DataTypes.UUID, allowNull: false },
  },
  {
    tableName: 'comments',
    timestamps: true,
    underscored: true,
  }
)

// Review任务
export const Review = sequelize.define(
  'Review',
  {
    id: { type: DataTypes.UUID, primaryKey: true },
    opportunityId: { type: DataTypes.UUID, allowNull: false },
    title: { type: DataTypes.STRING(200) },
    content: { type: DataTypes.TEXT },
    status: {
      type: DataTypes.ENUM('pending', 'in_progress', 'completed', 'cancelled'),
      defaultValue: 'pending',
    },
    scheduledAt: { type: DataTypes.DATE },
    reviewerIds: { type: DataTypes.JSON },
    result: { type: DataTypes.TEXT },
    createdBy: { type: DataTypes.UUID, allowNull: false },
  },
  {
    tableName: 'reviews',
    timestamps: true,
    underscored: true,
  }
)

// 导出任务
export const ExportTask = sequelize.define(
  'ExportTask',
  {
    id: { type: DataTypes.UUID, primaryKey: true },
    fileName: { type: DataTypes.STRING(200) },
    filePath: { type: DataTypes.STRING(500) },
    status: {
      type: DataTypes.ENUM('pending', 'processing', 'completed', 'failed'),
      defaultValue: 'pending',
    },
    totalCount: { type: DataTypes.INTEGER, defaultValue: 0 },
    exportedCount: { type: DataTypes.INTEGER, defaultValue: 0 },
    filterCriteria: { type: DataTypes.JSON },
    errorMessage: { type: DataTypes.TEXT },
    createdBy: { type: DataTypes.UUID, allowNull: false },
    completedAt: { type: DataTypes.DATE },
  },
  {
    tableName: 'export_tasks',
    timestamps: true,
    underscored: true,
  }
)

// 级别规则
export const LevelRule = sequelize.define(
  'LevelRule',
  {
    id: { type: DataTypes.UUID, primaryKey: true },
    level: { type: DataTypes.ENUM('S', 'A', 'B', 'C'), allowNull: false },
    field: { type: DataTypes.STRING(50), allowNull: false },
    operator: { type: DataTypes.STRING(20), allowNull: false },
    value: { type: DataTypes.STRING(100), allowNull: false },
    isActive: { type: DataTypes.TINYINT, defaultValue: 1 },
    priority: { type: DataTypes.INTEGER, defaultValue: 0 },
  },
  {
    tableName: 'level_rules',
    timestamps: true,
    underscored: true,
  }
)

// 关联关系
User.hasMany(Opportunity, { foreignKey: 'ownerId', as: 'opportunities' })
Opportunity.belongsTo(User, { foreignKey: 'ownerId', as: 'owner' })

User.hasMany(Opportunity, { foreignKey: 'createdBy', as: 'createdOpportunities' })
Opportunity.belongsTo(User, { foreignKey: 'createdBy', as: 'creator' })

Opportunity.hasMany(ProgressHistory, { foreignKey: 'opportunityId', as: 'progressHistory' })
ProgressHistory.belongsTo(Opportunity, { foreignKey: 'opportunityId' })

User.hasMany(ProgressHistory, { foreignKey: 'operatorId', as: 'progressOperations' })
ProgressHistory.belongsTo(User, { foreignKey: 'operatorId', as: 'operator' })

Opportunity.hasMany(Comment, { foreignKey: 'opportunityId', as: 'comments' })
Comment.belongsTo(Opportunity, { foreignKey: 'opportunityId' })

User.hasMany(Comment, { foreignKey: 'createdBy', as: 'comments' })
Comment.belongsTo(User, { foreignKey: 'createdBy', as: 'creator' })

Opportunity.hasMany(Review, { foreignKey: 'opportunityId', as: 'reviews' })
Review.belongsTo(Opportunity, { foreignKey: 'opportunityId', as: 'opportunity' })

User.hasMany(Review, { foreignKey: 'createdBy', as: 'createdReviews' })
Review.belongsTo(User, { foreignKey: 'createdBy', as: 'creator' })

// 操作日志
export const OperationLog = sequelize.define(
  'OperationLog',
  {
    id: { type: DataTypes.UUID, primaryKey: true },
    entityType: { type: DataTypes.STRING(50), comment: '实体类型' },
    entityId: { type: DataTypes.STRING(36), comment: '实体ID' },
    operation: { type: DataTypes.STRING(20), allowNull: false, comment: '操作类型' },
    fieldName: { type: DataTypes.STRING(200), comment: '目标名称/变更字段' },
    oldValue: { type: DataTypes.TEXT, comment: '旧值' },
    newValue: { type: DataTypes.TEXT, comment: '新值' },
    operatorId: { type: DataTypes.UUID, comment: '操作人' },
    ipAddress: { type: DataTypes.STRING(50), comment: 'IP地址' },
    userAgent: { type: DataTypes.STRING(500), comment: '浏览器信息' },
  },
  {
    tableName: 'operation_logs',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: false,
    underscored: true,
  }
)

User.hasMany(OperationLog, { foreignKey: 'operatorId', as: 'operationLogs' })
OperationLog.belongsTo(User, { foreignKey: 'operatorId', as: 'user' })

// 销售品模型
export const Product = sequelize.define(
  'Product',
  {
    id: { type: DataTypes.UUID, primaryKey: true },
    name: { type: DataTypes.STRING(200), allowNull: false },
    sku: { type: DataTypes.STRING(100), allowNull: false, unique: true },
    category: { type: DataTypes.STRING(100) },
    spec: { type: DataTypes.STRING(200), comment: '规格型号' },
    unit: { type: DataTypes.STRING(50) },
    price: { type: DataTypes.DECIMAL(15, 2), defaultValue: 0 },
    cost: { type: DataTypes.DECIMAL(15, 2), defaultValue: 0 },
    profitRate: { type: DataTypes.DECIMAL(5, 2), defaultValue: 0 },
    description: { type: DataTypes.TEXT },
    status: { type: DataTypes.TINYINT, defaultValue: 1 },
    isMain: { type: DataTypes.TINYINT, defaultValue: 0 },
    createdBy: { type: DataTypes.UUID },
  },
  {
    tableName: 'products',
    timestamps: true,
    underscored: true,
  }
)

// 待办事项模型
export const Todo = sequelize.define(
  'Todo',
  {
    id: { type: DataTypes.UUID, primaryKey: true },
    content: { type: DataTypes.TEXT, allowNull: false, comment: '待办事项内容' },
    dueDate: { type: DataTypes.DATEONLY, comment: '截止日期' },
    assigneeId: { type: DataTypes.STRING(100), comment: '责任人ID或名称' },
    status: {
      type: DataTypes.ENUM('pending', 'in_progress', 'completed', 'cancelled'),
      defaultValue: 'pending',
      comment: '待办状态',
    },
    priority: {
      type: DataTypes.ENUM('low', 'medium', 'high', 'urgent'),
      defaultValue: 'medium',
      comment: '优先级',
    },
    opportunityId: { type: DataTypes.UUID, comment: '关联商机ID' },
    remark: { type: DataTypes.TEXT, comment: '备注' },
    createdBy: { type: DataTypes.UUID, allowNull: false },
    // 待办类型（risk/followup/other）
    type: { type: DataTypes.ENUM('risk', 'followup', 'other'), defaultValue: 'other' },
    // 风险等级
    riskLevel: { type: DataTypes.ENUM('high', 'medium', 'low'), field: 'risk_level' },
    // 完成时间
    completedAt: { type: DataTypes.DATE, field: 'completed_at' },
    // 触发来源（manual/risk_scan/cron）
    source: { type: DataTypes.STRING(20), defaultValue: 'manual' },
    // 触发来源规则（风险规则 id/name）
    sourceRuleId: { type: DataTypes.INTEGER, field: 'source_rule_id' },
    ruleId: { type: DataTypes.INTEGER, field: 'rule_id' },
    ruleName: { type: DataTypes.STRING(100), field: 'rule_name' },
    archiveId: { type: DataTypes.INTEGER, field: 'archive_id' },
    weekNumber: { type: DataTypes.STRING(10), field: 'week_number' },
    assigneeUserId: { type: DataTypes.UUID, field: 'assignee_user_id' },
  },
  {
    tableName: 'todos',
    timestamps: true,
    underscored: true,
  }
)

// 关联关系
User.hasMany(Todo, { foreignKey: 'assigneeId', as: 'assignedTodos' })
Todo.belongsTo(User, { foreignKey: 'assigneeId', as: 'assignee' })

User.hasMany(Todo, { foreignKey: 'assigneeUserId', as: 'assignedUserTodos' })
Todo.belongsTo(User, { foreignKey: 'assigneeUserId', as: 'assigneeUser' })

User.hasMany(Todo, { foreignKey: 'createdBy', as: 'createdTodos' })
Todo.belongsTo(User, { foreignKey: 'createdBy', as: 'creator' })

Opportunity.hasMany(Todo, { foreignKey: 'opportunityId', as: 'todos' })
Todo.belongsTo(Opportunity, { foreignKey: 'opportunityId', as: 'opportunity' })

// 重点商机待办 - 跟进记录（每条待办可多次跟进）
export const TodoFollowup = sequelize.define(
  'TodoFollowup',
  {
    id: { type: DataTypes.UUID, primaryKey: true },
    todoId: { type: DataTypes.UUID, allowNull: false, field: 'todo_id' },
    // 跟进类型: progress/issue/other
    type: { type: DataTypes.ENUM('progress', 'issue', 'measure', 'result', 'other'), defaultValue: 'progress' },
    // 跟进内容
    content: { type: DataTypes.TEXT, allowNull: false },
    // 当前进展状态 (进行中/受阻/已完成/暂停)
    progressStatus: { type: DataTypes.STRING(50), field: 'progress_status' },
    // 本次跟进后该商机的最新进展
    nextProgress: { type: DataTypes.TEXT, field: 'next_progress' },
    // 下一步计划
    nextPlan: { type: DataTypes.TEXT, field: 'next_plan' },
    // 本周（第几周，格式：2026-W27）
    weekNumber: { type: DataTypes.STRING(10), field: 'week_number' },
    // 跟进时间
    followupAt: { type: DataTypes.DATE, field: 'followup_at' },
    // 创建人
    createdBy: { type: DataTypes.UUID, allowNull: false, field: 'created_by' },
    // 关联商机 (冗余便于查询)
    opportunityId: { type: DataTypes.UUID, field: 'opportunity_id' },
  },
  {
    tableName: 'todo_followups',
    timestamps: true,
    underscored: true,
  }
)

// 关联
Todo.hasMany(TodoFollowup, { foreignKey: 'todoId', as: 'followups' })
TodoFollowup.belongsTo(Todo, { foreignKey: 'todoId', as: 'todo' })
User.hasMany(TodoFollowup, { foreignKey: 'createdBy', as: 'createdFollowups' })
TodoFollowup.belongsTo(User, { foreignKey: 'createdBy', as: 'creator' })
Opportunity.hasMany(TodoFollowup, { foreignKey: 'opportunityId', as: 'followups' })
TodoFollowup.belongsTo(Opportunity, { foreignKey: 'opportunityId', as: 'opportunity' })

// 重点商机待办模型（独立存表，与 todos 表结构一致但数据隔离）
export const KeyTodo = sequelize.define(
  'KeyTodo',
  {
    id: { type: DataTypes.UUID, primaryKey: true },
    content: { type: DataTypes.TEXT, allowNull: false, comment: '待办事项内容' },
    dueDate: { type: DataTypes.DATEONLY, comment: '截止日期' },
    assigneeId: { type: DataTypes.STRING(100), comment: '责任人ID或名称' },
    status: {
      type: DataTypes.ENUM('pending', 'in_progress', 'completed', 'cancelled'),
      defaultValue: 'pending',
      comment: '待办状态',
    },
    priority: {
      type: DataTypes.ENUM('low', 'medium', 'high', 'urgent'),
      defaultValue: 'medium',
      comment: '优先级',
    },
    opportunityId: { type: DataTypes.UUID, comment: '关联商机ID' },
    remark: { type: DataTypes.TEXT, comment: '备注' },
    createdBy: { type: DataTypes.UUID, allowNull: false },
    type: { type: DataTypes.ENUM('risk', 'followup', 'other'), defaultValue: 'other' },
    riskLevel: { type: DataTypes.ENUM('high', 'medium', 'low'), field: 'risk_level' },
    completedAt: { type: DataTypes.DATE, field: 'completed_at' },
    source: { type: DataTypes.STRING(20), defaultValue: 'manual' },
    sourceRuleId: { type: DataTypes.INTEGER, field: 'source_rule_id' },
    ruleId: { type: DataTypes.INTEGER, field: 'rule_id' },
    ruleName: { type: DataTypes.STRING(100), field: 'rule_name' },
    archiveId: { type: DataTypes.INTEGER, field: 'archive_id' },
    weekNumber: { type: DataTypes.STRING(10), field: 'week_number' },
    assigneeUserId: { type: DataTypes.UUID, field: 'assignee_user_id' },
  },
  {
    tableName: 'key_todos',
    timestamps: true,
    underscored: true,
  }
)

// 重点商机待办 - 跟进记录
export const KeyTodoFollowup = sequelize.define(
  'KeyTodoFollowup',
  {
    id: { type: DataTypes.UUID, primaryKey: true },
    todoId: { type: DataTypes.UUID, allowNull: false, field: 'todo_id' },
    type: { type: DataTypes.ENUM('progress', 'issue', 'measure', 'result', 'other'), defaultValue: 'progress' },
    content: { type: DataTypes.TEXT, allowNull: false },
    progressStatus: { type: DataTypes.STRING(50), field: 'progress_status' },
    nextProgress: { type: DataTypes.TEXT, field: 'next_progress' },
    nextPlan: { type: DataTypes.TEXT, field: 'next_plan' },
    weekNumber: { type: DataTypes.STRING(10), field: 'week_number' },
    followupAt: { type: DataTypes.DATE, field: 'followup_at' },
    createdBy: { type: DataTypes.UUID, allowNull: false, field: 'created_by' },
    opportunityId: { type: DataTypes.UUID, field: 'opportunity_id' },
  },
  {
    tableName: 'key_todo_followups',
    timestamps: true,
    underscored: true,
  }
)

// KeyTodo 关联关系
KeyTodo.belongsTo(User, { foreignKey: 'createdBy', as: 'creator' })
KeyTodo.belongsTo(User, { foreignKey: 'assigneeId', as: 'assignee' })
KeyTodo.belongsTo(Opportunity, { foreignKey: 'opportunityId', as: 'opportunity' })
KeyTodo.hasMany(KeyTodoFollowup, { foreignKey: 'todoId', as: 'followups' })

KeyTodoFollowup.belongsTo(KeyTodo, { foreignKey: 'todoId', as: 'todo' })
KeyTodoFollowup.belongsTo(User, { foreignKey: 'createdBy', as: 'creator' })
KeyTodoFollowup.belongsTo(Opportunity, { foreignKey: 'opportunityId', as: 'opportunity' })

// 商机升级日志
export const PromotionLog = sequelize.define(
  'PromotionLog',
  {
    id: { type: DataTypes.STRING(36), primaryKey: true },
    opportunityId: { type: DataTypes.STRING(36), allowNull: false },
    opportunityName: { type: DataTypes.STRING(200), allowNull: false },
    customerName: { type: DataTypes.STRING(200) },
    operatorId: { type: DataTypes.STRING(36) },
    operatorName: { type: DataTypes.STRING(100) },
    promotedAt: { type: DataTypes.DATE, allowNull: false },
    remarks: { type: DataTypes.TEXT },
    createdAt: { type: DataTypes.DATE, field: 'created_at' },
  },
  {
    tableName: 'promotion_logs',
    // promotion_logs 表只有 created_at，没有 updated_at
    timestamps: false,
    underscored: true,
  }
)

// 关联关系
User.hasMany(PromotionLog, { foreignKey: 'operatorId', as: 'promotionLogs' })
PromotionLog.belongsTo(User, { foreignKey: 'operatorId', as: 'operator' })

// AI 报告模型（重点商机 AI 分析产出）
export const AIReport = sequelize.define(
  'AIReport',
  {
    id: { type: DataTypes.UUID, primaryKey: true },
    opportunityId: { type: DataTypes.UUID, allowNull: true },
    opportunityType: { type: DataTypes.ENUM('key', 'normal'), defaultValue: 'key' },
    reportType: {
      type: DataTypes.ENUM('analysis', 'risk', 'weekly', 'custom'),
      defaultValue: 'analysis',
    },
    title: { type: DataTypes.STRING(200), allowNull: false },
    summary: { type: DataTypes.TEXT },
    htmlContent: { type: DataTypes.TEXT('long') },
    score: { type: DataTypes.INTEGER, defaultValue: 0 },
    opinion: { type: DataTypes.TEXT, comment: '售前专家结论性意见' },
    promptTokens: { type: DataTypes.INTEGER, defaultValue: 0 },
    model: { type: DataTypes.STRING(50) },
    source: { type: DataTypes.STRING(20), comment: 'openclaw/cloud/rules' },
    status: {
      type: DataTypes.ENUM('generating', 'completed', 'failed'),
      defaultValue: 'generating',
    },
    errorMessage: { type: DataTypes.TEXT },
    createdBy: { type: DataTypes.STRING(50) },
    deletedAt: { type: DataTypes.DATE },
  },
  {
    tableName: 'ai_reports',
    timestamps: true,
    underscored: true,
    paranoid: false,
  }
)

// 关联关系
Opportunity.hasMany(AIReport, { foreignKey: 'opportunityId', as: 'aiReports' })
AIReport.belongsTo(Opportunity, { foreignKey: 'opportunityId', as: 'opportunity' })

// 导入批次模型
export const ImportBatch = sequelize.define(
  'ImportBatch',
  {
    id: { type: DataTypes.STRING(36), primaryKey: true },
    batchName: { type: DataTypes.STRING(200), allowNull: false, field: 'batch_name', comment: '批次名称' },
    totalCount: { type: DataTypes.INTEGER, defaultValue: 0, field: 'total_count', comment: '导入总条数' },
    successCount: { type: DataTypes.INTEGER, defaultValue: 0, field: 'success_count', comment: '成功导入条数' },
    duplicateCount: { type: DataTypes.INTEGER, defaultValue: 0, field: 'duplicate_count', comment: '去重过滤条数' },
    keyDuplicateCount: { type: DataTypes.INTEGER, defaultValue: 0, field: 'key_duplicate_count', comment: '已在重点商机中的条数' },
    fileName: { type: DataTypes.STRING(500), field: 'file_name', comment: '原始文件名' },
    filePath: { type: DataTypes.STRING(500), field: 'file_path', comment: '备份文件路径' },
    status: {
      type: DataTypes.ENUM('importing', 'completed', 'cancelled'),
      defaultValue: 'importing',
      comment: '批次状态',
    },
    importedBy: { type: DataTypes.STRING(36), field: 'imported_by', comment: '导入人 UUID' },
    importedAt: { type: DataTypes.DATE, field: 'imported_at', comment: '导入时间' },
  },
  {
    tableName: 'import_batches',
    timestamps: true,
    underscored: true,
  }
)

// 复核商机模型
export const ReviewOpportunity = sequelize.define(
  'ReviewOpportunity',
  {
    id: { type: DataTypes.STRING(36), primaryKey: true },
    batchId: { type: DataTypes.STRING(36), allowNull: false, field: 'batch_id', comment: '所属批次' },

    // 商机核心字段（与 opportunities 对齐）
    name: { type: DataTypes.STRING(200), allowNull: false },
    customerName: { type: DataTypes.STRING(200), field: 'customer_name' },
    region: { type: DataTypes.STRING(100) },
    province: { type: DataTypes.STRING(100) },
    city: { type: DataTypes.STRING(50) },
    predictedAmount: { type: DataTypes.DECIMAL(15, 2), defaultValue: 0.0, field: 'predicted_amount' },
    profit: { type: DataTypes.DECIMAL(15, 2), defaultValue: 0.0 },
    projectTotalProfit: { type: DataTypes.DECIMAL(15, 2), field: 'project_total_profit' },
    products: { type: DataTypes.STRING(500) },
    productType: { type: DataTypes.STRING(100), field: 'product_type' },
    stage: { type: DataTypes.STRING(50) },
    level: { type: DataTypes.STRING(50) },
    ownerName: { type: DataTypes.STRING(100), field: 'owner_name' },
    presalesOwner: { type: DataTypes.STRING(100), field: 'presales_owner' },
    expectedCloseDate: { type: DataTypes.STRING(20), field: 'expected_close_date' },
    expectedSignDate: { type: DataTypes.STRING(20), field: 'expected_sign_date' },
    solutionManager: { type: DataTypes.STRING(100), field: 'solution_manager' },
    competitors: { type: DataTypes.STRING(500) },
    currentProgress: { type: DataTypes.TEXT, field: 'current_progress' },
    nextPlan: { type: DataTypes.TEXT, field: 'next_plan' },
    risks: { type: DataTypes.TEXT },
    projectRisk: { type: DataTypes.STRING(50), field: 'project_risk' },
    requirementScenario: { type: DataTypes.TEXT, field: 'requirement_scenario' },
    customerType: { type: DataTypes.STRING(50), field: 'customer_type' },
    customerLevel: { type: DataTypes.STRING(20), field: 'customer_level' },
    companyCategory: { type: DataTypes.STRING(50), field: 'company_category' },
    level1Industry: { type: DataTypes.STRING(50), field: 'level1_industry' },
    opportunitySource: { type: DataTypes.STRING(50), field: 'opportunity_source' },
    department: { type: DataTypes.STRING(50) },
    opportunityDate: { type: DataTypes.STRING(20), field: 'opportunity_date' },
    crmFollowDate: { type: DataTypes.STRING(20), field: 'crm_follow_date' },
    receiveConfidence: { type: DataTypes.STRING(20), field: 'receive_confidence' },
    contractConfidence: { type: DataTypes.STRING(20), field: 'contract_confidence' },
    operatorProjectType: { type: DataTypes.STRING(50), field: 'operator_project_type' },
    isBigDeal: { type: DataTypes.TINYINT, defaultValue: 0, field: 'is_big_deal' },
    bigDealStage: { type: DataTypes.STRING(50), field: 'big_deal_stage' },
    contractPath: { type: DataTypes.STRING(200), field: 'contract_path' },
    l1l2: { type: DataTypes.STRING(10) },
    crmId: { type: DataTypes.INTEGER, field: 'crm_id' },
    opportunityCode: { type: DataTypes.STRING(100), field: 'opportunity_code' },

    // V2.0 补全字段（CRM 导出完整映射）
    district: { type: DataTypes.STRING(50) },
    finalUser: { type: DataTypes.STRING(200), field: 'final_user' },
    sharedPerson: { type: DataTypes.STRING(200), field: 'shared_person' },
    bigDealProgress: { type: DataTypes.TEXT, field: 'big_deal_progress' },
    budgetApproved: { type: DataTypes.STRING(20), field: 'budget_approved' },
    customerWon: { type: DataTypes.TINYINT, defaultValue: 0, field: 'customer_won' },
    isContracted: { type: DataTypes.TINYINT, defaultValue: 0, field: 'is_contracted' },
    isPureCooperation: { type: DataTypes.TINYINT, defaultValue: 0, field: 'is_pure_cooperation' },
    opportunityProvider: { type: DataTypes.STRING(100), field: 'opportunity_provider' },
    currentSupport: { type: DataTypes.STRING(20), field: 'current_support' },
    orgCategory: { type: DataTypes.STRING(50), field: 'org_category' },
    keyFlag: { type: DataTypes.TINYINT, defaultValue: 0, field: 'key_flag' },
    crmKeyFlag: { type: DataTypes.STRING(50), field: 'crm_key_flag' },
    keyHealth: { type: DataTypes.STRING(50), field: 'key_health' },
    healthBasis: { type: DataTypes.TEXT, field: 'health_basis' },
    keyType: { type: DataTypes.STRING(50), field: 'key_type' },
    loseDescription: { type: DataTypes.TEXT, field: 'lose_description' },
    loseDate: { type: DataTypes.STRING(20), field: 'lose_date' },
    createDate: { type: DataTypes.STRING(20), field: 'create_date' },
    monthValue: { type: DataTypes.STRING(10), field: 'month_value' },
    yearValue: { type: DataTypes.STRING(10), field: 'year_value' },
    quarter: { type: DataTypes.STRING(10) },
    unfollowedDays: { type: DataTypes.INTEGER, defaultValue: 0, field: 'unfollowed_days' },
    crmStatus: { type: DataTypes.STRING(50), field: 'crm_status' },
    lastMonthStage: { type: DataTypes.STRING(50), field: 'last_month_stage' },
    lastQuarterStage: { type: DataTypes.STRING(50), field: 'last_quarter_stage' },
    customerStage: { type: DataTypes.STRING(50), field: 'customer_stage' },

    // 复核类型字段
    reviewType: { type: DataTypes.STRING(20), defaultValue: '待复核', field: 'review_type', comment: '复核类型：待复核/已复核' },

    // 复核流程字段
    reviewStatus: {
      type: DataTypes.ENUM('pending', 'selected', 'approved', 'rejected'),
      defaultValue: 'pending',
      field: 'review_status',
    },
    reviewerId: { type: DataTypes.STRING(36), field: 'reviewer_id', comment: '复核人 UUID' },
    reviewerName: { type: DataTypes.STRING(100), field: 'reviewer_name', comment: '复核人姓名' },
    reviewNotes: { type: DataTypes.TEXT, field: 'review_notes', comment: '复核备注' },
    reviewedAt: { type: DataTypes.DATE, field: 'reviewed_at', comment: '复核时间' },
    approvedAt: { type: DataTypes.DATE, field: 'approved_at', comment: '审批通过时间' },
    promotedToId: { type: DataTypes.STRING(36), field: 'promoted_to_id', comment: '写入重点商机后的 ID' },

    // 去重字段
    duplicateHash: { type: DataTypes.STRING(64), field: 'duplicate_hash', comment: '全字段 MD5 哈希' },
    isDuplicate: { type: DataTypes.TINYINT, defaultValue: 0, field: 'is_duplicate', comment: '本批次内是否重复' },
    duplicateInKey: { type: DataTypes.TINYINT, defaultValue: 0, field: 'duplicate_in_key', comment: '是否已在重点商机中' },
    keyMatchId: { type: DataTypes.STRING(36), field: 'key_match_id', comment: '匹配到的重点商机 ID' },

    // 审计字段
    createdBy: { type: DataTypes.STRING(36), field: 'created_by' },
  },
  {
    tableName: 'review_opportunities',
    timestamps: true,
    underscored: true,
    indexes: [
      { fields: ['batch_id'] },
      { fields: ['review_status'] },
      { fields: ['duplicate_hash'] },
      { fields: ['promoted_to_id'] },
      { fields: ['batch_id', 'review_status'] },
    ],
  }
)

// 关联关系
ImportBatch.hasMany(ReviewOpportunity, { foreignKey: 'batchId', as: 'reviewOpportunities' })
ReviewOpportunity.belongsTo(ImportBatch, { foreignKey: 'batchId', as: 'batch' })

User.hasMany(ImportBatch, { foreignKey: 'importedBy', as: 'importBatches' })
ImportBatch.belongsTo(User, { foreignKey: 'importedBy', as: 'importer' })

User.hasMany(ReviewOpportunity, { foreignKey: 'reviewerId', as: 'reviewOpportunities' })
ReviewOpportunity.belongsTo(User, { foreignKey: 'reviewerId', as: 'reviewer' })

User.hasMany(ReviewOpportunity, { foreignKey: 'createdBy', as: 'createdReviewOpps' })
ReviewOpportunity.belongsTo(User, { foreignKey: 'createdBy', as: 'creator' })

// AI 配置模型（数据库存储 Key 等设置，无需改 .env）
export const AISetting = sequelize.define(
  'AISetting',
  {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    settingKey: { type: DataTypes.STRING(50), allowNull: false, unique: true, field: 'setting_key' },
    settingValue: { type: DataTypes.TEXT, field: 'setting_value' },
    isSecret: { type: DataTypes.TINYINT, defaultValue: 0, field: 'is_secret' },
    description: { type: DataTypes.STRING(200) },
    updatedBy: { type: DataTypes.STRING(50), field: 'updated_by' },
  },
  {
    tableName: 'ai_settings',
    timestamps: true,
    createdAt: false,
    updatedAt: 'updated_at',
    underscored: true,
  }
)
