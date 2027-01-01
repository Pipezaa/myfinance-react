import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { cn } from '@/lib/utils'
import { useData, type MasterKind } from '@/lib/store'
import { accountBalance, assetStats, budgetStatuses, creditUsed } from '@/lib/analytics'
import { formatMoney, currentMonthKey, monthLabel } from '@/lib/format'
import {
  ACCOUNT_TYPE_LABELS,
  LIABILITY_TYPE_LABELS,
  categoryColor,
  type Budget,
  type Category,
  type Liability,
  type Account,
  type Asset,
  type Payee,
  type Tag,
} from '@/lib/types'
import { CategoryAvatar } from '@/components/common/CategoryAvatar'
import { BudgetPeriodPicker } from '@/components/common/BudgetPeriodPicker'
import { SortableTh } from '@/components/common/SortableHeader'
import { useTableSort } from '@/lib/tableSort'
import { MasterDialog } from '@/components/masters/MasterDialog'
import { useDrilldown } from '@/components/reports/DrilldownProvider'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Progress } from '@/components/ui/progress'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import { Edit, Plus, Search, Sparkles, Trash2 } from 'lucide-react'

const TABS: Array<{ id: MasterKind; label: string }> = [
  { id: 'account', label: 'บัญชี' },
  { id: 'category', label: 'หมวดหมู่' },
  { id: 'asset', label: 'สินทรัพย์' },
  { id: 'payee', label: 'ผู้รับ/จ่าย' },
  { id: 'liability', label: 'หนี้สิน' },
  { id: 'tag', label: 'แท็ก' },
  { id: 'budget', label: 'งบประมาณ' },
]

export function Masters() {
  const data = useData()
  const {
    accounts,
    categories,
    assets,
    payees,
    tags,
    liabilities,
    transactions,
    preferences,
    deleteAccount,
    deleteCategory,
    deleteAsset,
    deletePayee,
    deleteTag,
    deleteLiability,
    deleteBudget,
    autoPlanBudgets,
  } = data

  const [params, setParams] = useSearchParams()
  const [tab, setTab] = useState<MasterKind>(() => {
    const initial = params.get('tab')
    return TABS.some((item) => item.id === initial) ? (initial as MasterKind) : 'account'
  })
  const [search, setSearch] = useState('')
  const [budgetPeriod, setBudgetPeriod] = useState(() => currentMonthKey())
  const { openDrilldown } = useDrilldown()
  const [dialog, setDialog] = useState<{ kind: MasterKind; initial: Record<string, unknown> | null } | null>(null)
  const [pendingDelete, setPendingDelete] = useState<{ kind: MasterKind; id: string; name: string } | null>(null)
  const handledEditRef = useRef<string | null>(null)
  const editId = params.get('edit')

  // Deep link from the command palette: /masters?tab=payee&edit=<id>
  useEffect(() => {
    if (!editId) {
      handledEditRef.current = null
      return
    }
    if (handledEditRef.current === editId) return
    const requested = params.get('tab')
    const kind = TABS.some((item) => item.id === requested)
      ? (requested as MasterKind)
      : tab
    const source: Array<{ id: string }> =
      kind === 'account'
        ? accounts
        : kind === 'category'
          ? categories
          : kind === 'asset'
            ? assets
            : kind === 'payee'
              ? payees
              : kind === 'tag'
                ? tags
                : kind === 'liability'
                  ? liabilities
                  : data.budgets
    const entity = source.find((item) => item.id === editId)
    if (!entity) return
    handledEditRef.current = editId
    setTab(kind)
    setDialog({ kind, initial: entity as unknown as Record<string, unknown> })
  }, [editId, params, tab, accounts, categories, assets, payees, tags, liabilities, data.budgets])

  const needle = search.trim().toLowerCase()
  const statuses = useMemo(() => budgetStatuses(data, budgetPeriod), [data, budgetPeriod])

  const counts: Record<MasterKind, number> = {
    account: accounts.length,
    category: categories.length,
    asset: assets.length,
    payee: payees.length,
    liability: liabilities.length,
    tag: tags.length,
    budget: statuses.length,
  }

  const usageCount = (kind: 'category' | 'payee' | 'tag' | 'account' | 'asset', id: string) => {
    if (kind === 'category') {
      return transactions.filter(
        (tx) => tx.categoryId === id || tx.splits?.some((split) => split.categoryId === id)
      ).length
    }
    if (kind === 'payee') return transactions.filter((tx) => tx.payeeId === id).length
    if (kind === 'tag') return transactions.filter((tx) => tx.tagIds?.includes(id)).length
    if (kind === 'account') {
      return transactions.filter((tx) => tx.accountId === id || tx.toAccountId === id).length
    }
    return data.investmentTransactions.filter((tx) => tx.assetId === id).length
  }

  const filteredAccounts = accounts.filter((item) => item.name.toLowerCase().includes(needle))
  const filteredCategories = categories.filter((item) => item.name.toLowerCase().includes(needle))
  const filteredAssets = assets.filter((item) => item.name.toLowerCase().includes(needle))
  const filteredPayees = payees.filter((item) => item.name.toLowerCase().includes(needle))
  const filteredTags = tags.filter((item) => item.name.toLowerCase().includes(needle))
  const filteredLiabilities = liabilities.filter((item) => item.name.toLowerCase().includes(needle))
  const filteredBudgets = statuses.filter((item) =>
    (item.category?.name ?? '').toLowerCase().includes(needle)
  )

  type AccountSortKey = 'name' | 'type' | 'status' | 'balance'
  const accountSort = useTableSort(filteredAccounts, (item, key: AccountSortKey) => {
    switch (key) {
      case 'name':
        return item.name
      case 'type':
        return ACCOUNT_TYPE_LABELS[item.type]
      case 'status':
        return item.status
      case 'balance':
        return item.type === 'credit' ? creditUsed(data, item.id) : accountBalance(data, item.id)
    }
  })

  type CategorySortKey = 'name' | 'type' | 'status' | 'usage'
  const categorySort = useTableSort(filteredCategories, (item, key: CategorySortKey) => {
    switch (key) {
      case 'name':
        return item.name
      case 'type':
        return item.type
      case 'status':
        return item.status
      case 'usage':
        return usageCount('category', item.id)
    }
  })

  type AssetSortKey = 'name' | 'type' | 'status' | 'units' | 'value'
  const assetSort = useTableSort(filteredAssets, (item, key: AssetSortKey) => {
    switch (key) {
      case 'name':
        return item.name
      case 'type':
        return item.type
      case 'status':
        return item.status
      case 'units':
        return assetStats(data, item).units
      case 'value':
        return assetStats(data, item).value
    }
  })

  type PayeeSortKey = 'name' | 'status' | 'usage'
  const payeeSort = useTableSort(filteredPayees, (item, key: PayeeSortKey) => {
    switch (key) {
      case 'name':
        return item.name
      case 'status':
        return item.status
      case 'usage':
        return usageCount('payee', item.id)
    }
  })

  type LiabilitySortKey = 'name' | 'type' | 'remaining' | 'monthly' | 'status'
  const liabilitySort = useTableSort(filteredLiabilities, (item, key: LiabilitySortKey) => {
    switch (key) {
      case 'name':
        return item.name
      case 'type':
        return LIABILITY_TYPE_LABELS[item.type]
      case 'remaining':
        return item.remaining
      case 'monthly':
        return item.monthly
      case 'status':
        return item.status
    }
  })

  type TagSortKey = 'name' | 'status' | 'usage'
  const tagSort = useTableSort(filteredTags, (item, key: TagSortKey) => {
    switch (key) {
      case 'name':
        return item.name
      case 'status':
        return item.status
      case 'usage':
        return usageCount('tag', item.id)
    }
  })

  const remove = () => {
    if (!pendingDelete) return
    const { kind, id } = pendingDelete
    if (kind === 'account') deleteAccount(id)
    if (kind === 'category') deleteCategory(id)
    if (kind === 'asset') deleteAsset(id)
    if (kind === 'payee') deletePayee(id)
    if (kind === 'tag') deleteTag(id)
    if (kind === 'liability') deleteLiability(id)
    if (kind === 'budget') deleteBudget(id)
  }

  const statusBadge = (status: string) => (
    <span
      className={cn(
        'inline-flex rounded-full px-2 py-0.5 text-xs font-medium',
        status === 'Active'
          ? 'bg-ios-green/10 text-ios-green'
          : 'bg-ios-gray-5 text-ios-label-tertiary dark:bg-gray-800'
      )}
    >
      {status === 'Active' ? 'ใช้งาน' : 'ปิด'}
    </span>
  )

  const editButton = (kind: MasterKind, item: unknown) => (
    <Button
      variant="ghost"
      size="icon"
      className="h-8 w-8"
      aria-label="แก้ไข"
      onClick={() => setDialog({ kind, initial: item as Record<string, unknown> })}
    >
      <Edit className="h-4 w-4" />
    </Button>
  )

  const deleteButton = (kind: MasterKind, id: string, name: string) => (
    <Button
      variant="ghost"
      size="icon"
      className="h-8 w-8 text-ios-red"
      aria-label="ลบ"
      onClick={() => setPendingDelete({ kind, id, name })}
    >
      <Trash2 className="h-4 w-4" />
    </Button>
  )

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 sm:max-w-xs">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ios-label-tertiary" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="ค้นหาข้อมูล..."
            className="pl-9"
          />
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {tab === 'budget' && (
            <>
              <BudgetPeriodPicker value={budgetPeriod} onChange={setBudgetPeriod} />
              {budgetPeriod === currentMonthKey() && (
                <Button variant="outline" className="gap-2" onClick={autoPlanBudgets}>
                  <Sparkles className="h-4 w-4" />
                  วางแผนอัตโนมัติ
                </Button>
              )}
            </>
          )}
          <Button
            className="gap-2"
            onClick={() => setDialog({ kind: tab, initial: null })}
          >
            <Plus className="h-4 w-4" />
            เพิ่ม{TABS.find((item) => item.id === tab)?.label}
          </Button>
        </div>
      </div>

      <Tabs
        value={tab}
        onValueChange={(value) => {
          const next = new URLSearchParams(params)
          next.set('tab', value)
          next.delete('edit')
          setParams(next, { replace: true })
          setTab(value as MasterKind)
        }}
      >
        <TabsList
          className="no-scrollbar flex h-auto w-full justify-start gap-1 overflow-x-auto bg-transparent p-0"
          indicatorClassName="rounded-full bg-ios-blue"
        >
          {TABS.map((item) => (
            <TabsTrigger
              key={item.id}
              value={item.id}
              className="shrink-0 rounded-full border border-ios-gray-5 bg-ios-bg-secondary/90 px-3 py-1.5 text-xs transition-colors data-[state=active]:border-transparent data-[state=active]:bg-transparent data-[state=active]:text-white dark:border-gray-800 dark:bg-gray-900"
            >
              {item.label} ({counts[item.id]})
            </TabsTrigger>
          ))}
        </TabsList>

        {/* Accounts */}
        <TabsContent value="account" className="mt-3">
          <div className="ios-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px]">
                <thead className="bg-ios-bg-secondary dark:bg-gray-900">
                  <tr>
                    <SortableTh label="บัญชี" columnKey="name" sortKey={accountSort.sortKey} sortDir={accountSort.sortDir} onSort={accountSort.toggleSort} className="px-4 py-2.5" />
                    <SortableTh label="ประเภท" columnKey="type" sortKey={accountSort.sortKey} sortDir={accountSort.sortDir} onSort={accountSort.toggleSort} className="px-4 py-2.5" />
                    <SortableTh label="สถานะ" columnKey="status" sortKey={accountSort.sortKey} sortDir={accountSort.sortDir} onSort={accountSort.toggleSort} align="center" className="px-4 py-2.5" />
                    <SortableTh label="ยอดคงเหลือ" columnKey="balance" sortKey={accountSort.sortKey} sortDir={accountSort.sortDir} onSort={accountSort.toggleSort} align="right" className="px-4 py-2.5" />
                    <th className="px-4 py-2.5 text-center text-xs font-semibold text-ios-label-tertiary">จัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ios-gray-5 dark:divide-gray-800">
                  {filteredAccounts.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-sm text-ios-label-tertiary">
                        ไม่พบข้อมูล
                      </td>
                    </tr>
                  ) : (
                    accountSort.sorted.map((account: Account) => {
                      const isCredit = account.type === 'credit'
                      const balance = isCredit ? creditUsed(data, account.id) : accountBalance(data, account.id)
                      return (
                        <tr key={account.id} className="hover:bg-ios-bg-secondary dark:hover:bg-gray-900">
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2">
                              {account.image ? (
                                <img src={account.image} alt="" className="h-8 w-8 rounded-lg object-contain" />
                              ) : (
                                <span className={cn('h-8 w-8 rounded-lg bg-gradient-to-br', account.gradient ?? 'from-slate-500 to-slate-700')} />
                              )}
                              <div>
                                <button
                                  type="button"
                                  onClick={() => openDrilldown({ title: account.name, accountId: account.id })}
                                  className="text-sm font-medium text-ios-label-primary underline-offset-2 hover:text-ios-blue hover:underline"
                                >
                                  {account.name}
                                </button>
                                {account.type === 'credit' && (
                                  <p className="text-[11px] text-ios-label-tertiary">
                                    วงเงิน {formatMoney(account.creditLimit ?? 0, preferences)}
                                  </p>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-sm text-ios-label-secondary">
                            {ACCOUNT_TYPE_LABELS[account.type]}
                          </td>
                          <td className="px-4 py-3 text-center">{statusBadge(account.status)}</td>
                          <td
                            className={cn(
                              'px-4 py-3 text-right text-sm font-semibold',
                              balance < 0 ? 'text-ios-red' : isCredit && balance > 0 ? 'text-ios-red' : 'text-ios-label-primary'
                            )}
                          >
                            {isCredit && balance > 0 ? 'ใช้ไป ' : ''}
                            {formatMoney(Math.abs(balance), preferences)}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex justify-center gap-1">
                              {editButton('account', account)}
                              {deleteButton('account', account.id, account.name)}
                            </div>
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </TabsContent>

        {/* Categories */}
        <TabsContent value="category" className="mt-3">
          <div className="ios-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px]">
                <thead className="bg-ios-bg-secondary dark:bg-gray-900">
                  <tr>
                    <SortableTh label="หมวดหมู่" columnKey="name" sortKey={categorySort.sortKey} sortDir={categorySort.sortDir} onSort={categorySort.toggleSort} className="px-4 py-2.5" />
                    <SortableTh label="ประเภท" columnKey="type" sortKey={categorySort.sortKey} sortDir={categorySort.sortDir} onSort={categorySort.toggleSort} className="px-4 py-2.5" />
                    <SortableTh label="สถานะ" columnKey="status" sortKey={categorySort.sortKey} sortDir={categorySort.sortDir} onSort={categorySort.toggleSort} align="center" className="px-4 py-2.5" />
                    <SortableTh label="รายการ" columnKey="usage" sortKey={categorySort.sortKey} sortDir={categorySort.sortDir} onSort={categorySort.toggleSort} align="right" className="px-4 py-2.5" />
                    <th className="px-4 py-2.5 text-center text-xs font-semibold text-ios-label-tertiary">จัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ios-gray-5 dark:divide-gray-800">
                  {filteredCategories.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-sm text-ios-label-tertiary">
                        ไม่พบข้อมูล
                      </td>
                    </tr>
                  ) : (
                    categorySort.sorted.map((category: Category) => (
                      <tr key={category.id} className="hover:bg-ios-bg-secondary dark:hover:bg-gray-900">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <CategoryAvatar category={category} size="sm" />
                            <div>
                              <button
                                type="button"
                                onClick={() => openDrilldown({ title: category.name, categoryId: category.id })}
                                className="text-sm font-medium text-ios-label-primary underline-offset-2 hover:text-ios-blue hover:underline"
                              >
                                {category.name}
                              </button>
                              <p className="text-[11px] text-ios-label-tertiary">{category.notes || category.icon}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className="rounded-full px-2 py-0.5 text-xs font-medium"
                            style={{
                              backgroundColor: `${categoryColor(category)}1a`,
                              color: categoryColor(category),
                            }}
                          >
                            {category.type === 'income' ? 'รายรับ' : 'รายจ่าย'}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-center">{statusBadge(category.status)}</td>
                        <td className="px-4 py-3 text-right text-sm text-ios-label-secondary">
                          {usageCount('category', category.id)}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex justify-center gap-1">
                            {editButton('category', category)}
                            {deleteButton('category', category.id, category.name)}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </TabsContent>

        {/* Assets */}
        <TabsContent value="asset" className="mt-3">
          <div className="ios-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px]">
                <thead className="bg-ios-bg-secondary dark:bg-gray-900">
                  <tr>
                    <SortableTh label="สินทรัพย์" columnKey="name" sortKey={assetSort.sortKey} sortDir={assetSort.sortDir} onSort={assetSort.toggleSort} className="px-4 py-2.5" />
                    <SortableTh label="ประเภท" columnKey="type" sortKey={assetSort.sortKey} sortDir={assetSort.sortDir} onSort={assetSort.toggleSort} className="px-4 py-2.5" />
                    <SortableTh label="สถานะ" columnKey="status" sortKey={assetSort.sortKey} sortDir={assetSort.sortDir} onSort={assetSort.toggleSort} align="center" className="px-4 py-2.5" />
                    <SortableTh label="หน่วย" columnKey="units" sortKey={assetSort.sortKey} sortDir={assetSort.sortDir} onSort={assetSort.toggleSort} align="right" className="px-4 py-2.5" />
                    <SortableTh label="มูลค่า" columnKey="value" sortKey={assetSort.sortKey} sortDir={assetSort.sortDir} onSort={assetSort.toggleSort} align="right" className="px-4 py-2.5" />
                    <th className="px-4 py-2.5 text-center text-xs font-semibold text-ios-label-tertiary">จัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ios-gray-5 dark:divide-gray-800">
                  {filteredAssets.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-sm text-ios-label-tertiary">
                        ไม่พบข้อมูล
                      </td>
                    </tr>
                  ) : (
                    assetSort.sorted.map((asset: Asset) => {
                      const stats = assetStats(data, asset)
                      return (
                        <tr key={asset.id} className="hover:bg-ios-bg-secondary dark:hover:bg-gray-900">
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2">
                              {asset.image ? (
                                <img src={asset.image} alt="" className="h-8 w-8 rounded-lg object-contain" />
                              ) : (
                                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-ios-purple/10 text-sm">
                                  📈
                                </span>
                              )}
                              <div>
                                <p className="text-sm font-medium text-ios-label-primary">{asset.name}</p>
                                <p className="text-[11px] text-ios-label-tertiary">{asset.symbol || '—'}</p>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-sm text-ios-label-secondary">{asset.type}</td>
                          <td className="px-4 py-3 text-center">{statusBadge(asset.status)}</td>
                          <td className="px-4 py-3 text-right text-sm text-ios-label-secondary">
                            {stats.units.toLocaleString('en-US', { maximumFractionDigits: 4 })}
                          </td>
                          <td className="px-4 py-3 text-right text-sm font-semibold text-ios-label-primary">
                            {formatMoney(stats.value, preferences)}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex justify-center gap-1">
                              {editButton('asset', asset)}
                              {deleteButton('asset', asset.id, asset.name)}
                            </div>
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </TabsContent>

        {/* Payees */}
        <TabsContent value="payee" className="mt-3">
          <div className="ios-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[480px]">
                <thead className="bg-ios-bg-secondary dark:bg-gray-900">
                  <tr>
                    <SortableTh label="ผู้รับ/จ่าย" columnKey="name" sortKey={payeeSort.sortKey} sortDir={payeeSort.sortDir} onSort={payeeSort.toggleSort} className="px-4 py-2.5" />
                    <SortableTh label="สถานะ" columnKey="status" sortKey={payeeSort.sortKey} sortDir={payeeSort.sortDir} onSort={payeeSort.toggleSort} align="center" className="px-4 py-2.5" />
                    <SortableTh label="รายการ" columnKey="usage" sortKey={payeeSort.sortKey} sortDir={payeeSort.sortDir} onSort={payeeSort.toggleSort} align="right" className="px-4 py-2.5" />
                    <th className="px-4 py-2.5 text-center text-xs font-semibold text-ios-label-tertiary">จัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ios-gray-5 dark:divide-gray-800">
                  {payeeSort.sorted.map((payee: Payee) => (
                    <tr key={payee.id} className="hover:bg-ios-bg-secondary dark:hover:bg-gray-900">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          {payee.image ? (
                            <img src={payee.image} alt="" className="h-8 w-8 rounded-lg object-contain" />
                          ) : (
                            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-ios-bg-secondary text-sm dark:bg-gray-800">
                              🏪
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => openDrilldown({ title: payee.name, payeeId: payee.id })}
                            className="text-sm font-medium text-ios-label-primary underline-offset-2 hover:text-ios-blue hover:underline"
                          >
                            {payee.name}
                          </button>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-center">{statusBadge(payee.status)}</td>
                      <td className="px-4 py-3 text-right text-sm text-ios-label-secondary">
                        {usageCount('payee', payee.id)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex justify-center gap-1">
                          {editButton('payee', payee)}
                          {deleteButton('payee', payee.id, payee.name)}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </TabsContent>

        {/* Liabilities */}
        <TabsContent value="liability" className="mt-3">
          <div className="ios-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px]">
                <thead className="bg-ios-bg-secondary dark:bg-gray-900">
                  <tr>
                    <SortableTh label="หนี้สิน" columnKey="name" sortKey={liabilitySort.sortKey} sortDir={liabilitySort.sortDir} onSort={liabilitySort.toggleSort} className="px-4 py-2.5" />
                    <SortableTh label="ประเภท" columnKey="type" sortKey={liabilitySort.sortKey} sortDir={liabilitySort.sortDir} onSort={liabilitySort.toggleSort} className="px-4 py-2.5" />
                    <SortableTh label="คงเหลือ" columnKey="remaining" sortKey={liabilitySort.sortKey} sortDir={liabilitySort.sortDir} onSort={liabilitySort.toggleSort} align="right" className="px-4 py-2.5" />
                    <SortableTh label="ชำระ/เดือน" columnKey="monthly" sortKey={liabilitySort.sortKey} sortDir={liabilitySort.sortDir} onSort={liabilitySort.toggleSort} align="right" className="px-4 py-2.5" />
                    <SortableTh label="สถานะ" columnKey="status" sortKey={liabilitySort.sortKey} sortDir={liabilitySort.sortDir} onSort={liabilitySort.toggleSort} align="center" className="px-4 py-2.5" />
                    <th className="px-4 py-2.5 text-center text-xs font-semibold text-ios-label-tertiary">จัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ios-gray-5 dark:divide-gray-800">
                  {liabilitySort.sorted.map((item: Liability) => (
                    <tr key={item.id} className="hover:bg-ios-bg-secondary dark:hover:bg-gray-900">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          {item.image ? (
                            <img src={item.image} alt="" className="h-8 w-8 rounded-lg object-contain" />
                          ) : (
                            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-ios-red/10 text-xs">
                              🏦
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => openDrilldown({ title: item.name, search: item.name })}
                            className="text-sm font-medium text-ios-label-primary underline-offset-2 hover:text-ios-blue hover:underline"
                          >
                            {item.name}
                          </button>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-sm text-ios-label-secondary">
                        {LIABILITY_TYPE_LABELS[item.type]}
                      </td>
                      <td className="px-4 py-3 text-right text-sm font-semibold text-ios-label-primary">
                        {formatMoney(item.remaining, preferences)}
                      </td>
                      <td className="px-4 py-3 text-right text-sm text-ios-label-secondary">
                        {formatMoney(item.monthly, preferences)}
                      </td>
                      <td className="px-4 py-3 text-center">{statusBadge(item.status)}</td>
                      <td className="px-4 py-3">
                        <div className="flex justify-center gap-1">
                          {editButton('liability', item)}
                          {deleteButton('liability', item.id, item.name)}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </TabsContent>

        {/* Tags */}
        <TabsContent value="tag" className="mt-3">
          <div className="ios-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[420px]">
                <thead className="bg-ios-bg-secondary dark:bg-gray-900">
                  <tr>
                    <SortableTh label="แท็ก" columnKey="name" sortKey={tagSort.sortKey} sortDir={tagSort.sortDir} onSort={tagSort.toggleSort} className="px-4 py-2.5" />
                    <SortableTh label="สถานะ" columnKey="status" sortKey={tagSort.sortKey} sortDir={tagSort.sortDir} onSort={tagSort.toggleSort} align="center" className="px-4 py-2.5" />
                    <SortableTh label="ใช้กับ" columnKey="usage" sortKey={tagSort.sortKey} sortDir={tagSort.sortDir} onSort={tagSort.toggleSort} align="right" className="px-4 py-2.5" />
                    <th className="px-4 py-2.5 text-center text-xs font-semibold text-ios-label-tertiary">จัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ios-gray-5 dark:divide-gray-800">
                  {tagSort.sorted.map((tag: Tag) => (
                    <tr key={tag.id} className="hover:bg-ios-bg-secondary dark:hover:bg-gray-900">
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => openDrilldown({ title: `#${tag.name}`, tagId: tag.id })}
                          className="inline-flex items-center gap-1.5 rounded-full bg-ios-blue/10 px-2.5 py-1 text-xs font-medium text-ios-blue transition-colors hover:bg-ios-blue/20"
                        >
                          {tag.image && (
                            <img src={tag.image} alt="" className="h-4 w-4 rounded-md object-contain" />
                          )}
                          #{tag.name}
                        </button>
                      </td>
                      <td className="px-4 py-3 text-center">{statusBadge(tag.status)}</td>
                      <td className="px-4 py-3 text-right text-sm text-ios-label-secondary">
                        {usageCount('tag', tag.id)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex justify-center gap-1">
                          {editButton('tag', tag)}
                          {deleteButton('tag', tag.id, tag.name)}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </TabsContent>

        {/* Budgets */}
        <TabsContent value="budget" className="mt-3 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ios-label-tertiary">
            <span>{monthLabel(budgetPeriod)}</span>
            <span>{statuses.length} งบประมาณ</span>
          </div>
          {filteredBudgets.length === 0 ? (
            <div className="ios-card p-8 text-center text-sm text-ios-label-tertiary">
              ยังไม่มีงบประมาณในเดือนนี้ — เพิ่มงบหรือเลือกเดือนอื่นเพื่อดูข้อมูลย้อนหลัง
            </div>
          ) : (
            filteredBudgets.map(({ budget, category, spent, remaining, percent, over }) => (
              <div key={budget.id} className="ios-card p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <CategoryAvatar category={category} size="md" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-ios-label-primary">
                        {category?.name ?? 'ไม่ระบุ'}
                      </p>
                      <p className="text-xs text-ios-label-tertiary">
                        ใช้ไป {formatMoney(spent, preferences)} จาก {formatMoney(budget.amount, preferences)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    {editButton('budget', budget as Budget)}
                    {deleteButton('budget', budget.id, category?.name ?? 'งบประมาณ')}
                  </div>
                </div>
                <Progress
                  value={Math.min(100, percent)}
                  indicatorClassName={over ? 'bg-ios-red' : percent > 80 ? 'bg-ios-orange' : 'bg-ios-green'}
                  className="mt-3 h-2"
                />
                <div className="mt-1.5 flex justify-between text-xs">
                  <span className={over ? 'text-ios-red' : 'text-ios-label-tertiary'}>
                    {over ? `เกินงบ ${formatMoney(Math.abs(remaining), preferences)}` : `เหลือ ${formatMoney(remaining, preferences)}`}
                  </span>
                  <span className="text-ios-label-tertiary">{Math.round(percent)}%</span>
                </div>
              </div>
            ))
          )}
        </TabsContent>
      </Tabs>

      {dialog && (
        <MasterDialog
          kind={dialog.kind}
          open={Boolean(dialog)}
          onOpenChange={(open) => {
            if (open) return
            setDialog(null)
            if (params.get('edit')) {
              const next = new URLSearchParams(params)
              next.delete('edit')
              setParams(next, { replace: true })
            }
          }}
          initial={dialog.initial}
          budgetPeriod={budgetPeriod}
        />
      )}

      <ConfirmDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => {
          if (!open) setPendingDelete(null)
        }}
        title={`ลบ${pendingDelete?.name ?? ''}?`}
        description="ข้อมูลที่ลบจะไม่สามารถกู้คืนได้"
        confirmLabel="ลบ"
        destructive
        onConfirm={remove}
      />
    </div>
  )
}
