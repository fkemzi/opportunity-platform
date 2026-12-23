import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type RefObject } from 'react'
import { Input, Spin } from 'antd'
import type { InputRef } from 'antd'
import { SearchOutlined } from '@ant-design/icons'
import { useNavigate } from 'react-router-dom'
import { searchApi } from '../api'
import type { GlobalSearchItem, GlobalSearchResult } from '../types'

interface HeaderSearchProps {
  inputRef: RefObject<InputRef>
}

const SEARCH_GROUPS: { key: keyof GlobalSearchResult; type: GlobalSearchItem['_type']; label: string; tag: string }[] = [
  { key: 'opportunities', type: 'opportunity', label: '重点商机', tag: '商机' },
  { key: 'reviews', type: 'review', label: '复核商机', tag: '复核' },
  { key: 'batches', type: 'batch', label: '导入批次', tag: '批次' },
]

const EMPTY_RESULT: GlobalSearchResult = { opportunities: [], reviews: [], batches: [] }

export default function HeaderSearch({ inputRef }: HeaderSearchProps) {
  const navigate = useNavigate()
  const [value, setValue] = useState('')
  const [result, setResult] = useState<GlobalSearchResult | null>(null)
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(false)
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(-1)

  const containerRef = useRef<HTMLDivElement>(null)
  const requestId = useRef(0)

  useEffect(() => {
    const keyword = value.trim()
    if (!keyword) {
      requestId.current += 1
      setResult(null)
      setLoading(false)
      setFailed(false)
      setActiveIndex(-1)
      return
    }

    const id = ++requestId.current
    setLoading(true)
    setFailed(false)
    const timer = window.setTimeout(() => {
      searchApi
        .search(keyword)
        .then((data) => {
          if (id !== requestId.current) return
          setResult(data || EMPTY_RESULT)
          setActiveIndex(-1)
        })
        .catch(() => {
          if (id !== requestId.current) return
          setResult(null)
          setFailed(true)
        })
        .finally(() => {
          if (id === requestId.current) setLoading(false)
        })
    }, 250)

    return () => window.clearTimeout(timer)
  }, [value])

  useEffect(() => {
    const onMouseDown = (event: MouseEvent) => {
      if (containerRef.current?.contains(event.target as Node)) return
      setOpen(false)
    }
    document.addEventListener('mousedown', onMouseDown)
    return () => document.removeEventListener('mousedown', onMouseDown)
  }, [])

  const flatItems = useMemo<GlobalSearchItem[]>(() => {
    if (!result) return []
    return SEARCH_GROUPS.flatMap((group) => result[group.key] || [])
  }, [result])

  const closeAndReset = () => {
    setValue('')
    setResult(null)
    setOpen(false)
    setActiveIndex(-1)
  }

  const goToItem = (item: GlobalSearchItem) => {
    closeAndReset()
    navigate(item._route || '/opportunities')
  }

  const goToKeyword = () => {
    const keyword = value.trim()
    closeAndReset()
    navigate(keyword ? `/opportunities?keyword=${encodeURIComponent(keyword)}` : '/opportunities')
  }

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      setOpen(false)
      setActiveIndex(-1)
      return
    }
    if (event.key === 'ArrowDown' && open && flatItems.length > 0) {
      event.preventDefault()
      setActiveIndex((prev) => (prev + 1) % flatItems.length)
      return
    }
    if (event.key === 'ArrowUp' && open && flatItems.length > 0) {
      event.preventDefault()
      setActiveIndex((prev) => (prev <= 0 ? flatItems.length - 1 : prev - 1))
      return
    }
    if (event.key === 'Enter') {
      event.preventDefault()
      if (open && activeIndex >= 0 && flatItems[activeIndex]) {
        goToItem(flatItems[activeIndex])
      } else {
        goToKeyword()
      }
    }
  }

  const panel = (
    <div
      className="global-search-panel"
      onMouseDown={(event) => {
        event.preventDefault()
        event.stopPropagation()
      }}
    >
      {loading ? (
        <div className="global-search-state">
          <Spin size="small" /> 搜索中...
        </div>
      ) : failed ? (
        <div className="global-search-state">搜索暂不可用，可按回车直达商机筛选</div>
      ) : (
        <>
          {SEARCH_GROUPS.map((group) => {
            const items = (result?.[group.key] || []).filter((item) => item._type === group.type)
            if (items.length === 0) return null
            return (
              <div className="global-search-group" key={group.key}>
                <div className="global-search-group-title">
                  {group.label}
                  <span>{items.length}</span>
                </div>
                {items.map((item) => {
                  const index = flatItems.indexOf(item)
                  return (
                    <button
                      type="button"
                      key={`${item._type}-${item.id || item._label}`}
                      className={`global-search-item${activeIndex === index ? ' is-active' : ''}`}
                      onMouseEnter={() => setActiveIndex(index)}
                      onClick={() => goToItem(item)}
                    >
                      <span className="global-search-item-main">
                        <span className="global-search-item-label">{item._label}</span>
                        {item._sub ? <span className="global-search-item-sub">{item._sub}</span> : null}
                      </span>
                      <span className="global-search-item-tag">{group.tag}</span>
                    </button>
                  )
                })}
              </div>
            )
          })}
          {!loading && value.trim() && flatItems.length === 0 ? (
            <div className="global-search-state">未找到匹配结果，可按回车查看商机筛选</div>
          ) : null}
          {value.trim() ? (
            <button type="button" className="global-search-all" onClick={goToKeyword}>
              <span>查看「{value.trim()}」的全部重点商机</span>
              <kbd>Enter</kbd>
            </button>
          ) : null}
        </>
      )}
    </div>
  )

  return (
    <div ref={containerRef} className="header-search">
      <Input
        ref={inputRef}
        allowClear
        prefix={<SearchOutlined style={{ color: '#9a9283' }} />}
        placeholder="全局搜索，回车直达  ⌘K"
        value={value}
        onFocus={() => setOpen(true)}
        onChange={(event) => {
          setValue(event.target.value)
          setOpen(true)
          setActiveIndex(-1)
        }}
        onKeyDown={onKeyDown}
      />
      {open && value.trim() ? panel : null}
    </div>
  )
}
