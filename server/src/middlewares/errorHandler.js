export function errorHandler(err, req, res, _next) {
  // _next 是 Express 4 错误处理中间件要求的 4 参数签名，标记未用
  console.error('Error:', err)

  if (err.name === 'ValidationError') {
    return res.status(400).json({
      code: 400,
      message: '数据验证失败',
      errors: err.errors,
    })
  }

  if (err.name === 'UnauthorizedError') {
    return res.status(401).json({
      code: 401,
      message: '未授权访问',
    })
  }

  if (err.status === 404) {
    return res.status(404).json({
      code: 404,
      message: err.message || '资源不存在',
    })
  }

  res.status(err.status || 500).json({
    code: err.status || 500,
    message: err.message || '服务器内部错误',
  })
}
