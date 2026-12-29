import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { cn } from '@/lib/utils'
import { useData } from '@/lib/store'
import { useDrilldown } from './DrilldownProvider'
import { balanceSheet, type BalanceSheetLine } from '@/lib/analytics'
import { formatMoney, parseISODate, todayISO } from '@/lib/format'
import { EntityAvatar } from '@/components/common/EntityAvatar'
import { AssetPriceDialog } from '@/components/investments/AssetPriceDialog'
import { LiabilityDetailDialog } from '@/components/liabilities/LiabilityDetailDialog'
import { CreditCardDetailDialog } from '@/components/credit-cards/CreditCardDetailDialog'
import { TransactionDetailDialog } from '@/components/transactions/TransactionDetailDialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Scale, TrendingDown, Wallet } from 'lucide-react'
import type { Account, Asset, Liability, Transaction } from '@/lib/types'

const FALLBACK: Record<BalanceSheetLine['kind'], { emoji: string; color: string }> = {
  account: { emoji: '💳', color: '#34c759' },
  asset: { emoji: '📈', color: '#5856d6' },
  card: { emoji: '💳', color: '#ff3b30' },
  liability: { emoji: '🏦', color: '#ff3b30' },
}

export function BalanceSheetReport() {
  const data = useData()
  const { preferences } = data
  const { openDrilldown } = useDrilldown()
  const navigate = useNavigate()
  const [asOfDate, setAsOfDate] = useState(todayISO())
  const [assetDialog, setAssetDialog] = useState<Asset | null>(null)
  const [liabilityDialog, setLiabilityDialog] = useState<Liability | null>(null)
  const [cardDialog, setCardDialog] = useState<Account | null>(null)
  const [detailTx, setDetailTx] = useState<Transaction | null>(null)

  const asOf = useMemo(() => {
    const date = parseISODate(asOfDate)
    date.setHours(23, 59, 59, 999)
    return date
  }, [asOfDate])

  const sheet = useMemo(() => balanceSheet(data, asOf), [data, asOf])
  const fullRange = useMemo(() => ({ start: new Date(1970, 0, 1), end: asOf }), [asOf])

  const openLine = (line: BalanceSheetLine) => {
    if (line.kind === 'asset') {
      const asset = data.assets.find((item) => item.id === line.id)
      if (asset) setAssetDialog(asset)
      return
    }
    if (line.kind === 'liability') {
      const liability = data.liabilities.find((item) => item.id === line.id)
      if (liability) {
        setLiabilityDialog(liability)
        return
      }
      openDrilldown({ title: line.name, search: line.name, range: fullRange })
      return
    }
    if (line.kind === 'card') {
      const card = data.accounts.find((item) => item.id === line.id)
      if (card) {
        setCardDialog(card)
        return
      }
    }
    openDrilldown({ title: line.name, accountId: line.id, range: fullRange })
  }

  const maxSide = Math.max(sheet.totalAssets, sheet.totalLiabilities, 1)

  const renderLines = (lines: BalanceSheetLine[], emptyText: string, valueClass: string) => {
    if (lines.length === 0) {
      return <p className="py-6 text-center text-sm text-ios-label-tertiary">{emptyText}</p>
    }
    return (
      <ul className="divide-y divide-ios-gray-5 dark:divide-gray-800">
        {lines.map((line) => {
          const fallback = FALLBACK[line.kind]
          return (
            <li key={line.kind + line.id}>
              <button
                type="button"
                onClick={() => openLine(line)}
                className="flex w-full items-center gap-3 py-2.5 text-left text-sm transition-colors hover:bg-ios-bg-secondary dark:hover:bg-gray-900"
              >
                <EntityAvatar
                  image={line.image}
                  fallback={fallback.emoji}
                  color={fallback.color}
                  size="sm"
                  shape="rounded"
                  alt={line.name}
                />
                <span className="min-w-0 flex-1 truncate text-ios-label-primary">{line.name}</span>
                <span className={cn('shrink-0 font-semibold', valueClass)}>
                  {formatMoney(line.value, preferences)}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="bs-date" className="text-xs text-ios-label-tertiary">
            งบดุล ณ วันที่
          </Label>
          <Input
            id="bs-date"
            type="date"
            value={asOfDate}
            onChange={(event) => setAsOfDate(event.target.value)}
            className="w-44"
          />
        </div>
        <div className="flex flex-wrap gap-2 text-xs">
          <span className="rounded-full bg-ios-green/10 px-3 py-1 font-medium text-ios-green">
            สินทรัพย์ {formatMoney(sheet.totalAssets, preferences)}
          </span>
          <span className="rounded-full bg-ios-red/10 px-3 py-1 font-medium text-ios-red">
            หนี้สิน {formatMoney(sheet.totalLiabilities, preferences)}
          </span>
          <span
            className={cn(
              'rounded-full px-3 py-1 font-medium',
              sheet.equity >= 0 ? 'bg-ios-blue/10 text-ios-blue' : 'bg-ios-red/10 text-ios-red'
            )}
          >
            ส่วนของผู้ถือหุ้น {formatMoney(sheet.equity, preferences)}
          </span>
        </div>
      </div>

      {/* Structure comparison */}
      <div className="ios-card p-4">
        <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-ios-label-tertiary">
          โครงสร้างความมั่งคั่ง (Assets vs Liabilities)
        </p>
        <div className="space-y-3">
          {[
            { label: 'สินทรัพย์', value: sheet.totalAssets, tone: 'bg-ios-green' },
            { label: 'หนี้สิน', value: sheet.totalLiabilities, tone: 'bg-ios-red' },
          ].map((row) => (
            <div key={row.label}>
              <div className="mb-1 flex justify-between text-xs">
                <span className="text-ios-label-secondary">{row.label}</span>
                <span className="font-medium text-ios-label-primary">
                  {formatMoney(row.value, preferences)}
                </span>
              </div>
              <div className="h-2.5 overflow-hidden rounded-full bg-ios-gray-5 dark:bg-gray-800">
                <div
                  className={cn(
                    'h-full rounded-full transition-[width] duration-300 [transition-timing-function:var(--ease-out)]',
                    row.tone
                  )}
                  style={{ width: `${(row.value / maxSide) * 100}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="ios-card p-4">
          <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-ios-label-primary">
            <Wallet className="h-4 w-4 text-ios-green" />
            สินทรัพย์ (Assets)
          </h3>
          {renderLines(sheet.assets, 'ไม่มีข้อมูลสินทรัพย์', 'text-ios-green')}
          <div className="mt-3 flex items-center justify-between rounded-ios bg-ios-green/10 px-3 py-2.5">
            <span className="text-xs font-semibold uppercase tracking-wide text-ios-label-secondary">
              รวมสินทรัพย์
            </span>
            <span className="text-lg font-bold text-ios-green">
              {formatMoney(sheet.totalAssets, preferences)}
            </span>
          </div>
        </div>

        <div className="ios-card p-4">
          <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-ios-label-primary">
            <TrendingDown className="h-4 w-4 text-ios-red" />
            หนี้สิน (Liabilities)
          </h3>
          {renderLines(sheet.liabilities, 'ไม่มีข้อมูลหนี้สิน', 'text-ios-red')}
          <div className="mt-3 flex items-center justify-between rounded-ios bg-ios-red/10 px-3 py-2.5">
            <span className="text-xs font-semibold uppercase tracking-wide text-ios-label-secondary">
              รวมหนี้สิน
            </span>
            <span className="text-lg font-bold text-ios-red">
              {formatMoney(sheet.totalLiabilities, preferences)}
            </span>
          </div>
        </div>
      </div>

      {/* Equity */}
      <div className="ios-card flex flex-col items-center gap-1 p-4 text-center sm:p-6">
        <span className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-ios-label-tertiary">
          <Scale className="h-4 w-4 text-ios-blue" />
          ส่วนของผู้ถือหุ้น (Equity)
        </span>
        <span
          className={cn(
            'text-4xl font-bold tracking-tight',
            sheet.equity >= 0 ? 'text-ios-blue' : 'text-ios-red'
          )}
        >
          {formatMoney(sheet.equity, preferences)}
        </span>
        <span className="text-xs text-ios-label-tertiary">
          สินทรัพย์ − หนี้สิน • ณ วันที่ {asOfDate}
        </span>
      </div>

      <p className="text-center text-[11px] text-ios-label-tertiary">
        คลิกที่บัญชีเพื่อดูรายการ • คลิกที่สินทรัพย์เพื่อดูประวัติราคา • คลิกที่หนี้สินเพื่อดูประวัติการชำระ
      </p>

      <AssetPriceDialog
        asset={assetDialog}
        onClose={() => setAssetDialog(null)}
        onOpenTransaction={(tx) => setDetailTx(tx)}
      />
      <LiabilityDetailDialog
        liability={liabilityDialog}
        onClose={() => setLiabilityDialog(null)}
        onOpenTransaction={(id) => {
          const tx = data.transactions.find((item) => item.id === id)
          if (tx) {
            setLiabilityDialog(null)
            setDetailTx(tx)
          }
        }}
      />
      <CreditCardDetailDialog
        card={cardDialog}
        onClose={() => setCardDialog(null)}
        onPay={() => {
          setCardDialog(null)
          navigate('/credit-cards')
        }}
      />
      <TransactionDetailDialog transaction={detailTx} onClose={() => setDetailTx(null)} />
    </div>
  )
}
