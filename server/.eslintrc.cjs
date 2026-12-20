// 简易 ESLint 配置（CommonJS，兼容 node_modules 里的 ESLint 8）
module.exports = {
  root: true,
  env: { node: true, es2022: true },
  parserOptions: {
    ecmaVersion: 'latest',
    sourceType: 'module',
  },
  globals: {
    process: 'readonly',
    console: 'readonly',
    setTimeout: 'readonly',
    clearTimeout: 'readonly',
    setInterval: 'readonly',
    clearInterval: 'readonly',
    setImmediate: 'readonly',
    URL: 'readonly',
    Buffer: 'readonly',
    fetch: 'readonly',
  },
  ignorePatterns: ['node_modules/', 'dist/', '.runtime/', 'test/'],
  rules: {
    // 不强制缩进/分号/引号，只守真正的"会出错"的规则
    'no-undef': 'error',          // 用了未声明变量
    'no-unused-vars': ['warn', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
    'no-constant-condition': 'error',
    'no-dupe-keys': 'error',
    'no-dupe-args': 'error',
    'no-empty': ['error', { allowEmptyCatch: true }],
    'no-unreachable': 'error',
    'no-fallthrough': 'error',
    'no-self-assign': 'error',
    'prefer-const': 'warn',
    'no-var': 'error',
  },
}