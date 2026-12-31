import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { cn } from '@/lib/utils'
import { DataProvider, useData } from '@/lib/store'
import { prefetchGoogleMapsKey } from '@/lib/googleMaps'
import { AuthProvider, useAuth } from '@/providers/AuthProvider'
import { useTheme } from '@/providers/ThemeProvider'
import { TransactionDialogProvider } from '@/components/transactions/TransactionDialogProvider'
import { BudgetDetailProvider } from '@/components/budgets/BudgetDetailProvider'
import { DrilldownProvider } from '@/components/reports/DrilldownProvider'
import { LightboxProvider } from '@/components/common/ImageLightbox'
import { ErrorBoundary } from '@/components/common/ErrorBoundary'
import { SpecialDrilldownProvider, SpecialDrilldownHost } from '@/components/common/SpecialDrilldownProvider'
import { CelebrationProvider } from '@/components/common/CelebrationProvider'
import { Sidebar } from '@/components/layout/Sidebar'
import { Header } from '@/components/layout/Header'
import { BottomNav } from '@/components/layout/BottomNav'
import { PullToRefresh } from '@/components/layout/PullToRefresh'
import { ThemeAmbience } from '@/components/layout/ThemeAmbience'
import { SyncBanner } from '@/components/layout/SyncStatus'
import { Login } from '@/pages/Login'
import { Toaster } from 'sonner'
import { DashboardSkeleton, PageSkeleton } from '@/components/common/Skeleton'

const Dashboard = lazy(() => import('@/pages/Dashboard').then((module) => ({ default: module.Dashboard })))
const Transactions = lazy(() => import('@/pages/Transactions').then((module) => ({ default: module.Transactions })))
const CreditCards = lazy(() => import('@/pages/CreditCards').then((module) => ({ default: module.CreditCards })))
const Investments = lazy(() => import('@/pages/Investments').then((module) => ({ default: module.Investments })))
const Reports = lazy(() => import('@/pages/Reports').then((module) => ({ default: module.Reports })))
const Liabilities = lazy(() => import('@/pages/Liabilities').then((module) => ({ default: module.Liabilities })))
const Masters = lazy(() => import('@/pages/Masters').then((module) => ({ default: module.Masters })))
const Settings = lazy(() => import('@/pages/Settings').then((module) => ({ default: module.Settings })))
const YearlyComparison = lazy(() =>
  import('@/pages/YearlyComparison').then((module) => ({ default: module.YearlyComparison }))
)
const MapReport = lazy(() => import('@/pages/MapReport').then((module) => ({ default: module.MapReport })))
const LiabilityPayoff = lazy(() =>
  import('@/pages/LiabilityPayoff').then((module) => ({ default: module.LiabilityPayoff }))
)
const CashFlowForecast = lazy(() =>
  import('@/pages/CashFlowForecast').then((module) => ({ default: module.CashFlowForecast }))
)

function RouteFallback() {
  const { pathname } = useLocation()
  return (
    <div className="pt-2">
      {pathname === '/dashboard' ? <DashboardSkeleton /> : <PageSkeleton />}
    </div>
  )
}

/** Toasts sit above the header on desktop and above the tab bar on phones. */
function ResponsiveToaster() {
  const { resolvedTheme } = useTheme()
  const [mobile, setMobile] = useState(() =>
    typeof window === 'undefined' ? false : window.matchMedia('(max-width: 639px)').matches
  )

  useEffect(() => {
    const query = window.matchMedia('(max-width: 639px)')
    const onChange = (event: MediaQueryListEvent) => setMobile(event.matches)
    query.addEventListener('change', onChange)
    return () => query.removeEventListener('change', onChange)
  }, [])

  return (
    <Toaster
      theme={resolvedTheme}
      position={mobile ? 'bottom-center' : 'top-right'}
      mobileOffset={{ bottom: 88 }}
      richColors
      closeButton
    />
  )
}

function AppShell() {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const location = useLocation()

  return (
    <div className="app-backdrop min-h-dvh">
      <ThemeAmbience />
      <PullToRefresh />
      <Sidebar
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((prev) => !prev)}
        mobileOpen={mobileOpen}
        onMobileClose={() => setMobileOpen(false)}
      />

      <div
        className={cn(
          'relative z-10 min-h-dvh transition-[padding] duration-300',
          sidebarCollapsed ? 'lg:pl-[76px]' : 'lg:pl-64'
        )}
      >
        <Header onMenuClick={() => setMobileOpen(true)} />

        <main className="mx-auto w-full max-w-7xl px-3 pb-36 pt-3 sm:px-4 md:px-6 md:pt-5 lg:pb-10">
          <SyncBanner />
          <ErrorBoundary key={location.pathname} label="หน้านี้">
            <Suspense fallback={<RouteFallback />}>
              <div key={location.pathname} className="page-enter">
                <Routes>
                  <Route path="/dashboard" element={<Dashboard />} />
                  <Route path="/transactions" element={<Transactions />} />
                  <Route path="/credit-cards" element={<CreditCards />} />
                  <Route path="/investments" element={<Investments />} />
                  <Route path="/reports" element={<Reports />} />
                  <Route path="/liabilities" element={<Liabilities />} />
                  <Route path="/liabilities/payoff" element={<LiabilityPayoff />} />
                  <Route path="/forecast" element={<CashFlowForecast />} />
                  <Route path="/masters" element={<Masters />} />
                  <Route path="/settings" element={<Settings />} />
                  <Route path="/yearly-comparison" element={<YearlyComparison />} />
                  <Route path="/map-report" element={<MapReport />} />
                  <Route path="/" element={<Navigate to="/dashboard" replace />} />
                  <Route path="*" element={<Navigate to="/dashboard" replace />} />
                </Routes>
              </div>
            </Suspense>
          </ErrorBoundary>
        </main>
      </div>

      <BottomNav />
    </div>
  )
}

function Gate() {
  const { status } = useAuth()

  // Warm the Google Maps key right after login so the map starts without waiting
  // for the first backend round-trip (it is cached in localStorage).
  useEffect(() => {
    if (status !== 'authenticated') return
    prefetchGoogleMapsKey()
  }, [status])

  if (status === 'checking') {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-ios-bg-primary text-ios-label-primary">
        <div className="h-9 w-9 animate-spin rounded-full border-4 border-ios-gray-5 border-t-ios-blue" />
        <p className="text-sm text-ios-label-secondary">กำลังตรวจสอบเซสชัน…</p>
      </div>
    )
  }

  if (status === 'unauthenticated') {
    return <Login />
  }

  return (
    <DataProvider mode={status === 'demo' ? 'demo' : 'live'}>
      <ThemeSettingsSync />
      <TransactionDialogProvider>
        <SpecialDrilldownProvider>
          <DrilldownProvider>
            <BudgetDetailProvider>
              <CelebrationProvider>
                <ResponsiveToaster />
                <AppShell />
                <SpecialDrilldownHost />
              </CelebrationProvider>
            </BudgetDetailProvider>
          </DrilldownProvider>
        </SpecialDrilldownProvider>
      </TransactionDialogProvider>
    </DataProvider>
  )
}

/** Apply the custom background stored in Apps Script UserProperties (Drive URL). */
function ThemeSettingsSync() {
  const { preferences, isLive } = useData()
  const { setCustomBackground } = useTheme()
  const lastServerUrl = useRef<string | undefined>(undefined)

  useEffect(() => {
    if (!isLive) return
    const url = preferences.customBackgroundUrl
    if (url) {
      if (lastServerUrl.current === url) return
      lastServerUrl.current = url
      setCustomBackground(url)
      return
    }
    if (lastServerUrl.current) {
      lastServerUrl.current = undefined
      setCustomBackground(null)
    }
  }, [preferences.customBackgroundUrl, isLive, setCustomBackground])

  return null
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <LightboxProvider>
          <Gate />
        </LightboxProvider>
      </AuthProvider>
    </BrowserRouter>
  )
}
