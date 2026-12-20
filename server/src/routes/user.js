import express from 'express'
import bcrypt from 'bcryptjs'
import { v4 as uuidv4 } from 'uuid'
import { User } from '../models/index.js'

const router = express.Router()

// 验证是否为管理员
const requireAdmin = (req, res, next) => {
  if (req.user?.role !== 'admin') {
    return res.status(403).json({ code: 403, message: '需要管理员权限' })
  }
  next()
}

// 获取所有角色列表（管理员）
router.get('/roles', requireAdmin, async (req, res) => {
  try {
    const roles = [
      { value: 'admin', label: '管理员' },
      { value: 'user', label: '普通用户' },
    ]
    res.json({ code: 0, message: 'success', data: roles })
  } catch (error) {
    console.error('Get roles error:', error)
    res.status(500).json({ code: 500, message: '获取角色列表失败' })
  }
})

// 获取所有用户列表（管理员）
router.get('/', requireAdmin, async (req, res) => {
  try {
    const users = await User.findAll({
      attributes: [
        'id',
        'employeeId',
        'name',
        'avatar',
        'phone',
        'email',
        'department',
        'role',
        'status',
        'lastLoginAt',
        'createdAt',
      ],
      order: [['createdAt', 'DESC']],
    })
    res.json({ code: 0, message: 'success', data: users })
  } catch (error) {
    console.error('Get users error:', error)
    res.status(500).json({ code: 500, message: '获取用户列表失败' })
  }
})

// 获取单个用户
router.get('/:id', requireAdmin, async (req, res) => {
  try {
    const user = await User.findByPk(req.params.id, {
      attributes: [
        'id',
        'employeeId',
        'name',
        'avatar',
        'phone',
        'email',
        'department',
        'role',
        'status',
        'lastLoginAt',
        'createdAt',
      ],
    })
    if (!user) {
      return res.status(404).json({ code: 404, message: '用户不存在' })
    }
    res.json({ code: 0, message: 'success', data: user })
  } catch (error) {
    console.error('Get user error:', error)
    res.status(500).json({ code: 500, message: '获取用户失败' })
  }
})

// 更新自己的个人信息
router.put('/profile', async (req, res) => {
  try {
    const userId = req.user.userId
    const { name, phone, email, department } = req.body

    const user = await User.findByPk(userId)
    if (!user) {
      return res.status(404).json({ code: 404, message: '用户不存在' })
    }

    await user.update({
      name: name || user.name,
      phone: phone !== undefined ? phone : user.phone,
      email: email !== undefined ? email : user.email,
      department: department !== undefined ? department : user.department,
    })

    res.json({
      code: 0,
      message: '更新成功',
      data: {
        id: user.id,
        employeeId: user.employeeId,
        name: user.name,
        phone: user.phone,
        email: user.email,
        department: user.department,
        role: user.role,
        avatar: user.avatar,
      },
    })
  } catch (error) {
    console.error('Update profile error:', error)
    res.status(500).json({ code: 500, message: '更新失败' })
  }
})

// 修改自己的密码
router.put('/change-password', async (req, res) => {
  try {
    const userId = req.user.userId
    const { oldPassword, newPassword } = req.body

    if (!oldPassword || !newPassword) {
      return res.status(400).json({ code: 400, message: '旧密码和新密码不能为空' })
    }

    if (newPassword.length < 6) {
      return res.status(400).json({ code: 400, message: '新密码至少6位' })
    }

    const user = await User.findByPk(userId)
    if (!user) {
      return res.status(404).json({ code: 404, message: '用户不存在' })
    }

    // 验证旧密码
    const isMatch = await bcrypt.compare(oldPassword, user.passwordHash)
    if (!isMatch) {
      return res.status(400).json({ code: 400, message: '旧密码错误' })
    }

    const passwordHash = await bcrypt.hash(newPassword, 10)
    await user.update({ passwordHash })

    res.json({ code: 0, message: '密码修改成功' })
  } catch (error) {
    console.error('Change password error:', error)
    res.status(500).json({ code: 500, message: '修改密码失败' })
  }
})

// 创建用户（管理员）
router.post('/', requireAdmin, async (req, res) => {
  try {
    const { employeeId, password, name, phone, email, department, role } = req.body

    if (!employeeId || !password || !name) {
      return res.status(400).json({ code: 400, message: '工号、密码和姓名不能为空' })
    }

    // 检查工号是否已存在
    const existingUser = await User.findOne({ where: { employeeId } })
    if (existingUser) {
      return res.status(400).json({ code: 400, message: '工号已存在' })
    }

    const passwordHash = await bcrypt.hash(password, 10)

    const user = await User.create({
      id: uuidv4(),
      employeeId,
      passwordHash,
      name,
      phone,
      email,
      department,
      role: role || 'user',
      status: 1,
    })

    res.json({
      code: 0,
      message: '创建成功',
      data: {
        id: user.id,
        employeeId: user.employeeId,
        name: user.name,
        role: user.role,
        status: user.status,
      },
    })
  } catch (error) {
    console.error('Create user error:', error)
    res.status(500).json({ code: 500, message: '创建用户失败' })
  }
})

// 更新用户（管理员）
router.put('/:id([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})', requireAdmin, async (req, res) => {
  try {
    const user = await User.findByPk(req.params.id)
    if (!user) {
      return res.status(404).json({ code: 404, message: '用户不存在' })
    }

    const { name, phone, email, department, role, status } = req.body

    await user.update({
      name: name || user.name,
      phone: phone !== undefined ? phone : user.phone,
      email: email !== undefined ? email : user.email,
      department: department !== undefined ? department : user.department,
      role: role || user.role,
      status: status !== undefined ? status : user.status,
    })

    res.json({
      code: 0,
      message: '更新成功',
      data: {
        id: user.id,
        employeeId: user.employeeId,
        name: user.name,
        role: user.role,
        status: user.status,
      },
    })
  } catch (error) {
    console.error('Update user error:', error)
    res.status(500).json({ code: 500, message: '更新用户失败' })
  }
})

// 重置用户密码（管理员）
router.put('/:id/reset-password', requireAdmin, async (req, res) => {
  try {
    const { password } = req.body
    if (!password) {
      return res.status(400).json({ code: 400, message: '密码不能为空' })
    }
    if (password.length < 6) {
      return res.status(400).json({ code: 400, message: '密码至少需要6位' })
    }

    const user = await User.findByPk(req.params.id)
    if (!user) {
      return res.status(404).json({ code: 404, message: '用户不存在' })
    }

    const passwordHash = await bcrypt.hash(password, 10)
    await user.update({ passwordHash })

    res.json({ code: 0, message: '密码重置成功' })
  } catch (error) {
    console.error('Reset password error:', error)
    res.status(500).json({ code: 500, message: '重置密码失败' })
  }
})

// 删除用户（管理员）- 真正删除
router.delete('/:id', requireAdmin, async (req, res) => {
  try {
    const user = await User.findByPk(req.params.id)
    if (!user) {
      return res.status(404).json({ code: 404, message: '用户不存在' })
    }

    // 不能删除自己
    if (user.id === req.user.userId) {
      return res.status(400).json({ code: 400, message: '不能删除自己' })
    }

    // 真正删除用户
    await user.destroy({ force: true })
    res.json({ code: 0, message: '删除成功' })
  } catch (error) {
    console.error('Delete user error:', error)
    res.status(500).json({ code: 500, message: '删除用户失败' })
  }
})

export default router
