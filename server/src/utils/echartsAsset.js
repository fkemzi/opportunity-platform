// ECharts 静态资源定位
// 报告模板（resourcePoolReport.html）引用绝对路径 /assets/echarts.min.js，
// 该文件由前端构建产物提供（client/public/assets → vite 拷贝到 client/dist/assets）。
// 后端在生成离线报告时需要读取同一份文件内联，使下载后的 HTML 自包含。
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

// 仓库根目录：server/src/utils → server/src → server → 仓库根
const REPO_ROOT = path.resolve(__dirname, '..', '..', '..')

// 候选路径顺序：源码目录优先（无需构建即可用），其次是构建产物目录
const CANDIDATES = [
  path.join(REPO_ROOT, 'client', 'public', 'assets', 'echarts.min.js'),
  path.join(REPO_ROOT, 'client', 'dist', 'assets', 'echarts.min.js'),
]

/**
 * 找到可用的 echarts.min.js 绝对路径
 * @returns {string|null} 不存在时返回 null
 */
export function resolveEchartsPath() {
  for (const candidate of CANDIDATES) {
    if (fs.existsSync(candidate)) return candidate
  }
  return null
}

/**
 * 读取 echarts.min.js 源码（转义 </script> 以便安全内联进 HTML）
 * @returns {string|null} 不可用时返回 null
 */
export function readEchartsSource() {
  const filePath = resolveEchartsPath()
  if (!filePath) return null
  return fs.readFileSync(filePath, 'utf-8').replace(/<\/script>/g, '<\\/script>')
}

/**
 * 把模板中的外链 script 替换为内联 script，使 HTML 自包含
 * @param {string} html 原始 HTML
 * @returns {string} 处理后的 HTML（未找到 echarts 时原样返回）
 */
export function inlineEcharts(html) {
  const source = readEchartsSource()
  if (!source) return html
  return html.replace('<script src="/assets/echarts.min.js"></script>', `<script>${source}</script>`)
}
