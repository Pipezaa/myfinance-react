import { useMemo } from 'react'
import { Repeat } from 'lucide-react'
import { useData } from '@/lib/store'
import { formatMoney } from '@/lib/format'
import { plainNote } from '@/lib/richNote'

interface RecurringItem {
  key: string
  name: string
  amount: number
  months: number
  lastDate: string
  nextDate: string
  type: 'income' | 'expense'
}

function nextMonthDate(date: string): string {
  const parsed = new Date(`${date.slice(0, 10)}T12:00`)
  if (Number.isNaN(parsed.getTime())) return date
  parsed.setMonth(parsed.getMonth() + 1)
  return parsed.toISOString().slice(0, 10)
}

/** Heuristic recurring-transaction detector: same payee/note + amount in ≥2 of the last 6 months. */
export function RecurringTransactions() {
  const { transactions, categories, payees, preferences } = useData()

  const items = useMemo<RecurringItem[]>(() => {
    const now = new Date()
    const cutoff = new Date(now.getFullYear(), now.getMonth() - 5, 1).getTime()
    const groups = new Map<string, { name: string; amount: number; type: 'income' | 'expense'; months: Set<string>; lastDate: string }>()
    transactions.forEach((tx) => {
      if (tx.type === 'transfer') return
      const time = new Date(tx.date).getTime()
      if (!Number.isFinite(time) || time < cutoff) return
      const payee = payees.find((item) => item.id === tx.payeeId)
      const category = categories.find((item) => item.id === tx.categoryId)
      const note = plainNote(tx.note).trim()
      const name = payee?.name || note || category?.name || 'ไม่ระบุ'
      const amount = Math.round(tx.amount * 100) / 100
      const key = `${tx.type}:${payee?.id ?? ''}:${amount}:${note.slice(0, 18).toLowerCase()}:${tx.categoryId ?? ''}`
      const group = groups.get(key) ?? { name, amount, type: tx.type, months: new Set<string>(), lastDate: tx.date.slice(0, 10) }
      group.months.add(tx.date.slice(0, 7))
      if (tx.date.slice(0, 10) > group.lastDate) group.lastDate = tx.date.slice(0, 10)
      groups.set(key, group)
    })
    return [...groups.entries()]
      .filter(([, group]) => group.months.size >= 2)
      .map(([key, group]) => ({
        key,
        name: group.name,
        amount: group.amount,
        months: group.months.size,
        lastDate: group.lastDate,
        nextDate: nextMonthDate(group.lastDate),
        type: group.type,
      }))
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 6)
  }, [transactions, categories, payees])

  return (
    <div className="ios-card p-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-ios-label-primary">
          <Repeat className="h-4 w-4 text-ios-blue" />
          รายการประจำที่ตรวจพบ
        </h3>
        <span className="text-[10px] text-ios-label-tertiary">ซ้ำกันอย่างน้อย 2 เดือนใน 6 เดือนล่าสุด</span>
      </div>
      {items.length === 0 ? (
        <p className="py-5 text-center text-sm text-ios-label-tertiary">ยังตรวจไม่พบรายการประจำ (เช่น เงินเดือน ค่าเช่า subscription)</p>
      ) : (
        <ul className="divide-y divide-ios-gray-5 dark:divide-gray-800">
          {items.map((item) => (
            <li key={item.key} className="flex items-center justify-between gap-3 py-2">
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-ios-label-primary">{item.name}</p>
                <p className="text-[10px] text-ios-label-tertiary">
                  พบ {item.months} เดือน • ครั้งล่าสุด {item.lastDate.split('-').reverse().join('/')} • คาดครั้งถัดไป {item.nextDate.split('-').reverse().join('/')}
                </p>
              </div>
              <span className={item.type === 'income' ? 'shrink-0 text-xs font-bold text-ios-green' : 'shrink-0 text-xs font-bold text-ios-red'}>
                {formatMoney(item.amount, preferences, { sign: item.type === 'income' })}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
