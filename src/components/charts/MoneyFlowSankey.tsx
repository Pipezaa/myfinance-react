import { useMemo } from 'react'
import { useData } from '@/lib/store'
import { categoryBreakdown, filterTransactions, sumTransactions } from '@/lib/analytics'
import { formatCompact, formatMoney } from '@/lib/format'
import type { DateRange } from '@/lib/analytics'
import type { Preferences } from '@/lib/types'

interface FlowNode {
  id: string
  name: string
  value: number
  color: string
}

interface FlowLink {
  from: string
  to: string
  value: number
  color: string
}

const SAVINGS_COLOR = '#34c759'
const OTHER_COLOR = '#8e8e93'

function compactFlows(nodes: FlowNode[], max: number): FlowNode[] {
  if (nodes.length <= max) return nodes
  const head = nodes.slice(0, max - 1)
  const rest = nodes.slice(max - 1).reduce((sum, node) => sum + node.value, 0)
  return [...head, { id: 'other', name: 'อื่น ๆ', value: rest, color: OTHER_COLOR }]
}

/** Two-column Sankey: income sources → spending categories + savings. */
export function MoneyFlowSankey({
  range,
  preferences,
}: {
  range: DateRange
  preferences: Pick<Preferences, 'currency'>
}) {
  const data = useData()
  const { transactions, categories } = data

  const { left, right, links, total } = useMemo(() => {
    const periodTx = filterTransactions(transactions, { range })
    const incomeTotal = sumTransactions(periodTx, 'income')
    const expenseTotal = sumTransactions(periodTx, 'expense')
    if (incomeTotal <= 0 && expenseTotal <= 0) {
      return { left: [], right: [], links: [], total: 0 }
    }

    let incomeNodes: FlowNode[] = categoryBreakdown(periodTx, categories, 'income').map((row) => ({
      id: row.categoryId,
      name: row.name,
      value: row.amount,
      color: row.color || '#34c759',
    }))
    let expenseNodes: FlowNode[] = categoryBreakdown(periodTx, categories, 'expense').map((row) => ({
      id: row.categoryId,
      name: row.name,
      value: row.amount,
      color: row.color || '#ff3b30',
    }))

    if (incomeNodes.length === 0 && incomeTotal <= 0 && expenseTotal > 0) {
      incomeNodes = [{ id: 'savings-used', name: 'ใช้เงินออมเดิม', value: expenseTotal, color: SAVINGS_COLOR }]
    } else if (expenseTotal > incomeTotal) {
      incomeNodes.push({
        id: 'savings-used',
        name: 'ใช้เงินออมเดิม',
        value: expenseTotal - incomeTotal,
        color: SAVINGS_COLOR,
      })
    }
    if (incomeTotal > expenseTotal) {
      expenseNodes.push({
        id: 'savings-kept',
        name: 'เงินออม',
        value: incomeTotal - expenseTotal,
        color: SAVINGS_COLOR,
      })
    }
    incomeNodes = compactFlows(incomeNodes, 5)
    expenseNodes = compactFlows(expenseNodes, 7)
    const leftSum = incomeNodes.reduce((sum, node) => sum + node.value, 0)
    const rightSum = expenseNodes.reduce((sum, node) => sum + node.value, 0)
    if (leftSum <= 0 || rightSum <= 0) {
      return { left: [], right: [], links: [], total: 0 }
    }

    const flowLinks: FlowLink[] = []
    incomeNodes.forEach((source) => {
      expenseNodes.forEach((target) => {
        const value = (source.value / leftSum) * target.value
        if (value > 0.5) {
          flowLinks.push({ from: source.id, to: target.id, value, color: source.color })
        }
      })
    })
    return { left: incomeNodes, right: expenseNodes, links: flowLinks, total: Math.max(leftSum, rightSum) }
  }, [transactions, categories, range])

  if (left.length === 0 || right.length === 0) {
    return (
      <p className="py-10 text-center text-sm text-ios-label-tertiary">
        ยังไม่มีรายรับ–รายจ่ายในช่วงนี้ให้แสดงเส้นทางการเงิน
      </p>
    )
  }

  const width = 760
  const leftX = 132
  const rightX = width - 156
  const nodeWidth = 14
  const top = 14
  const gap = 10
  const leftHeight = Math.max(220, left.length * 46)
  const rightHeight = Math.max(220, right.length * 38)
  const height = Math.max(leftHeight, rightHeight) + top * 2
  const usableLeft = height - top * 2 - gap * (left.length - 1)
  const usableRight = height - top * 2 - gap * (right.length - 1)

  const leftPositions = new Map<string, { y: number; h: number }>()
  let cursor = top
  left.forEach((node) => {
    const h = Math.max(8, (node.value / total) * usableLeft)
    leftPositions.set(node.id, { y: cursor, h })
    cursor += h + gap
  })
  const rightPositions = new Map<string, { y: number; h: number }>()
  cursor = top
  right.forEach((node) => {
    const h = Math.max(8, (node.value / total) * usableRight)
    rightPositions.set(node.id, { y: cursor, h })
    cursor += h + gap
  })

  const leftOffsets = new Map(left.map((node) => [node.id, 0]))
  const rightOffsets = new Map(right.map((node) => [node.id, 0]))

  const linksPaths = links.map((link) => {
    const sourcePos = leftPositions.get(link.from)
    const targetPos = rightPositions.get(link.to)
    if (!sourcePos || !targetPos) return null
    const sourceTotal = left.find((node) => node.id === link.from)?.value ?? 1
    const targetTotal = right.find((node) => node.id === link.to)?.value ?? 1
    const sourceH = (link.value / sourceTotal) * sourcePos.h
    const targetH = (link.value / targetTotal) * targetPos.h
    const sy = sourcePos.y + (leftOffsets.get(link.from) ?? 0)
    const ty = targetPos.y + (rightOffsets.get(link.to) ?? 0)
    leftOffsets.set(link.from, (leftOffsets.get(link.from) ?? 0) + sourceH)
    rightOffsets.set(link.to, (rightOffsets.get(link.to) ?? 0) + targetH)
    const x0 = leftX + nodeWidth
    const x1 = rightX
    const mid = (x0 + x1) / 2
    const d = [
      `M ${x0} ${sy}`,
      `C ${mid} ${sy}, ${mid} ${ty}, ${x1} ${ty}`,
      `L ${x1} ${ty + targetH}`,
      `C ${mid} ${ty + targetH}, ${mid} ${sy + sourceH}, ${x0} ${sy + sourceH}`,
      'Z',
    ].join(' ')
    return { d, color: link.color, key: `${link.from}-${link.to}`, title: `${link.from} → ${link.to}: ${formatMoney(link.value, preferences)}` }
  })

  return (
    <div className="w-full overflow-x-auto">
      <svg viewBox={`0 0 ${width} ${height}`} className="mx-auto h-auto w-full min-w-[560px]" role="img" aria-label="เส้นทางการเงิน เงินไหลไปไหน">
        {left.map((node) => {
          const pos = leftPositions.get(node.id)
          if (!pos) return null
          return (
            <g key={node.id}>
              <rect x={leftX} y={pos.y} width={nodeWidth} height={pos.h} rx={5} fill={node.color} />
              <text x={leftX - 10} y={pos.y + pos.h / 2 - 2} textAnchor="end" fontSize={11} fill="var(--color-ios-label-primary)" fontWeight={600}>
                {node.name}
              </text>
              <text x={leftX - 10} y={pos.y + pos.h / 2 + 11} textAnchor="end" fontSize={10} fill="var(--color-ios-label-tertiary)">
                {formatCompact(node.value, preferences)}
              </text>
            </g>
          )
        })}
        {linksPaths.map((item) =>
          item ? (
            <path key={item.key} d={item.d} fill={item.color} opacity={0.22} className="transition-opacity hover:opacity-40">
              <title>{item.title}</title>
            </path>
          ) : null
        )}
        {right.map((node) => {
          const pos = rightPositions.get(node.id)
          if (!pos) return null
          return (
            <g key={node.id}>
              <rect x={rightX} y={pos.y} width={nodeWidth} height={pos.h} rx={5} fill={node.color} />
              <text x={rightX + nodeWidth + 10} y={pos.y + pos.h / 2 - 2} fontSize={11} fill="var(--color-ios-label-primary)" fontWeight={600}>
                {node.name}
              </text>
              <text x={rightX + nodeWidth + 10} y={pos.y + pos.h / 2 + 11} fontSize={10} fill="var(--color-ios-label-tertiary)">
                {formatCompact(node.value, preferences)}
              </text>
            </g>
          )
        })}
      </svg>
    </div>
  )
}
