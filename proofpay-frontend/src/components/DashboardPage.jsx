import { useEffect, useMemo, useState } from 'react'
import { useAuth } from '@clerk/react'
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  CheckCircle2,
  CircleAlert,
  FileText,
  Loader2,
  Plus,
  ReceiptText,
  TrendingUp,
  Wallet,
} from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
} from 'recharts'

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5001'

const currency = (value) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Number(value) || 0)

const compactCurrency = (value) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(Number(value) || 0)

const dateLabel = (value) => {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? '—'
    : date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
}

const titleCase = (value = '') =>
  String(value)
    .replaceAll('_', ' ')
    .split(' ')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')

function MetricCard({ label, value, note, icon: Icon, tone = 'blue' }) {
  const tones = {
    blue: 'bg-blue-50 text-blue-600',
    violet: 'bg-violet-50 text-violet-600',
    green: 'bg-emerald-50 text-emerald-600',
    orange: 'bg-orange-50 text-orange-600',
  }

  return (
    <article className="min-w-0 rounded-[14px] border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.02)]">
      <div className="flex items-center gap-3">
        <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${tones[tone]}`}>
          <Icon size={19} strokeWidth={2} />
        </span>
        <p className="text-[13px] font-medium text-slate-500">{label}</p>
      </div>
      <p className="mt-4 truncate text-[25px] font-bold tracking-tight text-slate-900 tabular-nums">
        {value}
      </p>
      <p className="mt-1.5 text-xs text-slate-400">{note}</p>
    </article>
  )
}

function StatusPill({ status }) {
  const key = String(status || '').toLowerCase().replaceAll('_', ' ')
  const styles = key.includes('paid') || key === 'success'
    ? 'bg-emerald-50 text-emerald-700'
    : key.includes('overdue') || key.includes('failed')
      ? 'bg-rose-50 text-rose-600'
      : key.includes('pending') || key.includes('sent') || key.includes('processing')
        ? 'bg-orange-50 text-orange-700'
        : 'bg-slate-100 text-slate-600'

  return (
    <span className={`inline-flex min-w-[64px] justify-center rounded-full px-3 py-1 text-[11px] font-semibold ${styles}`}>
      {titleCase(status || 'Unknown')}
    </span>
  )
}

function EmptyChart({ hasData }) {
  if (hasData) return null
  return (
    <div className="flex h-[190px] items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-6 text-center">
      <div>
        <TrendingUp className="mx-auto text-slate-300" size={25} />
        <p className="mt-2 text-sm font-medium text-slate-600">Revenue trend will appear here</p>
        <p className="mt-1 text-xs text-slate-400">Monthly data will populate as payment history grows.</p>
      </div>
    </div>
  )
}

export default function DashboardPage({ onNavigate, userName = 'there' }) {
  const { isLoaded, isSignedIn, getToken } = useAuth()
  const [summary, setSummary] = useState(null)
  const [invoices, setInvoices] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!isLoaded) return undefined
    const controller = new AbortController()

    async function loadDashboard() {
      const token = isSignedIn ? await getToken() : null
      if (!token) {
        setError('Your session has expired. Please sign in again.')
        setLoading(false)
        return
      }

      const headers = { Authorization: `Bearer ${token}` }
      try {
        const [summaryResponse, invoicesResponse] = await Promise.all([
          fetch(`${API_BASE_URL}/api/dashboard/summary`, { headers, signal: controller.signal }),
          fetch(`${API_BASE_URL}/api/dashboard/recent-invoices`, { headers, signal: controller.signal }),
        ])

        if (summaryResponse.status === 401 || invoicesResponse.status === 401) {
          onNavigate('Login')
          return
        }

        if (!summaryResponse.ok || !invoicesResponse.ok) {
          throw new Error('We could not load your latest business activity.')
        }

        const [summaryPayload, invoicesPayload] = await Promise.all([
          summaryResponse.json(),
          invoicesResponse.json(),
        ])

        setSummary(summaryPayload?.data || {})
        setInvoices(Array.isArray(invoicesPayload?.data) ? invoicesPayload.data : [])
      } catch (loadError) {
        if (loadError.name !== 'AbortError') {
          setError(loadError.message || 'Unable to load dashboard data. Please try again.')
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }

    void loadDashboard()
    return () => controller.abort()
  }, [onNavigate, isLoaded, isSignedIn, getToken])

  const chartData = useMemo(() => {
    const monthly = summary?.monthlyRevenue || summary?.revenueByMonth || []
    return Array.isArray(monthly)
      ? monthly.map((item) => ({
          month: item.month || item.label || '',
          revenue: Number(item.revenue ?? item.amount ?? item.total ?? 0),
        }))
      : []
  }, [summary])

  const totalRevenue = summary?.totalReceived ?? summary?.totalRevenue ?? 0
  const invoiceCount = summary?.invoiceCount ?? summary?.totalInvoices ?? 0
  const paidCount = summary?.paidInvoiceCount ?? summary?.paidCount ?? null
  const pendingAmount = summary?.outstanding ?? summary?.pendingAmount ?? 0
  const paidShare = summary?.paidPercentage

  if (loading) {
    return (
      <div className="flex min-h-[420px] items-center justify-center gap-3 text-sm text-slate-500">
        <Loader2 size={22} className="animate-spin text-blue-600" />
        Loading your business overview…
      </div>
    )
  }

  if (error) {
    return (
      <section className="mx-auto max-w-xl rounded-2xl border border-rose-200 bg-white p-8 text-center shadow-sm">
        <CircleAlert className="mx-auto text-rose-500" size={30} />
        <h2 className="mt-3 text-lg font-semibold text-slate-900">Dashboard unavailable</h2>
        <p className="mt-2 text-sm leading-6 text-slate-500">{error}</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="mt-5 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700"
        >
          Try again
        </button>
      </section>
    )
  }

  const breakdown = [
    { label: 'Paid', value: summary?.paidInvoiceCount ?? summary?.paidCount, color: 'bg-emerald-500', text: 'text-emerald-600' },
    { label: 'Pending', value: summary?.pendingInvoiceCount ?? summary?.pendingCount, color: 'bg-orange-500', text: 'text-orange-600' },
    { label: 'Overdue', value: summary?.overdueCount, color: 'bg-rose-500', text: 'text-rose-600' },
  ].map((item) => ({ ...item, value: Number(item.value) || 0 }))

  const hasBreakdown = breakdown.some((item) => item.value > 0)
  const totalBreakdown = breakdown.reduce((sum, item) => sum + item.value, 0)

  return (
    <div className="space-y-5 pb-6">
      <section className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-[28px] font-bold tracking-tight text-slate-900 sm:text-[30px]">Good {new Date().getHours() < 12 ? 'morning' : new Date().getHours() < 17 ? 'afternoon' : 'evening'}, {userName.split(' ')[0]}</h2>
          <p className="mt-1 text-sm text-slate-500">Here’s what’s happening with your business today.</p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('Invoices')}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-[10px] bg-blue-600 px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
        >
          <Plus size={17} /> Create new invoice
        </button>
      </section>

      <section aria-label="Business metrics" className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-4">
        <MetricCard label="Total revenue" value={currency(totalRevenue)} note="Payments recorded" icon={Wallet} tone="blue" />
        <MetricCard label="Total invoices" value={Number(invoiceCount).toLocaleString('en-IN')} note="All recorded invoices" icon={ReceiptText} tone="violet" />
        <MetricCard label="Paid invoices" value={paidCount == null ? '—' : Number(paidCount).toLocaleString('en-IN')} note={paidShare == null ? 'Paid invoice count' : `${paidShare}% of all invoices`} icon={CheckCircle2} tone="green" />
        <MetricCard label="Pending amount" value={currency(pendingAmount)} note={summary?.overdueCount ? `${summary.overdueCount} overdue invoice(s) need attention` : 'Balance yet to be collected'} icon={CalendarDays} tone="orange" />
      </section>

      <section className="grid gap-4 xl:grid-cols-[minmax(0,1.65fr)_minmax(280px,1fr)]">
        <article className="min-w-0 rounded-[14px] border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-[16px] font-semibold tracking-tight text-slate-900">Revenue overview</h2>
              <p className="mt-1 text-xs text-slate-500">Track your income over time</p>
            </div>
            <span className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] font-medium text-slate-600">
              Monthly overview
            </span>
          </div>
          <div className="mt-5 flex flex-wrap items-end justify-between gap-2">
            <p className="text-[26px] font-bold tracking-tight text-slate-900 tabular-nums">{currency(totalRevenue)}</p>
            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600">
              <ArrowUpRight size={14} /> Payments received to date
            </span>
          </div>
          <div className="mt-4 h-[190px] w-full">
            {chartData.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke="#e8eef6" />
                  <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 11 }} />
                  <Tooltip
                    cursor={{ fill: '#f1f5f9' }}
                    formatter={(value) => [currency(value), 'Revenue']}
                    contentStyle={{ border: '1px solid #e2e8f0', borderRadius: 10, fontSize: 12 }}
                  />
                  <Bar dataKey="revenue" fill="#2563eb" radius={[5, 5, 0, 0]} maxBarSize={34} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <EmptyChart hasData={false} />
            )}
          </div>
        </article>

        <article className="rounded-[14px] border border-slate-200 bg-white p-5">
          <div>
            <h2 className="text-[16px] font-semibold tracking-tight text-slate-900">Invoice breakdown</h2>
            <p className="mt-1 text-xs text-slate-500">Current status of your invoices</p>
          </div>
          <div className="mt-5">
            <p className="text-[27px] font-bold tracking-tight text-slate-900 tabular-nums">{Number(invoiceCount).toLocaleString('en-IN')}</p>
            <p className="text-xs text-slate-400">Total invoices</p>
          </div>
          {hasBreakdown ? (
            <>
              <div className="mt-5 flex h-2 overflow-hidden rounded-full bg-slate-100">
                {breakdown.map((item) => (
                  <span key={item.label} className={item.color} style={{ width: `${(item.value / (totalBreakdown || 1)) * 100}%` }} />
                ))}
              </div>
              <div className="mt-5 space-y-4">
                {breakdown.map((item) => (
                  <div key={item.label} className="flex items-center justify-between gap-3 text-sm">
                    <span className="flex items-center gap-2 text-slate-600">
                      <span className={`h-2 w-2 rounded-full ${item.color}`} />
                      {item.label}
                    </span>
                    <span className="flex items-center gap-4">
                      <b className="font-semibold text-slate-800 tabular-nums">{item.value.toLocaleString('en-IN')}</b>
                      <span className={`w-10 text-right text-xs font-semibold ${item.text}`}>
                        {totalBreakdown ? `${Math.round((item.value / totalBreakdown) * 100)}%` : '—'}
                      </span>
                    </span>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="mt-5 rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-center">
              <FileText size={22} className="mx-auto text-slate-300" />
              <p className="mt-2 text-xs leading-5 text-slate-500">Status distribution will appear when invoice status totals are available.</p>
            </div>
          )}
        </article>
      </section>

      <section className="overflow-hidden rounded-[14px] border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-5">
          <div>
            <h2 className="text-[16px] font-semibold tracking-tight text-slate-900">Recent invoices</h2>
            <p className="mt-1 text-xs text-slate-500">A quick look at your latest transactions</p>
          </div>
          <button type="button" onClick={() => onNavigate('Invoices')} className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 transition hover:text-blue-700">
            View all invoices <ArrowRight size={14} />
          </button>
        </div>
        {invoices.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead className="border-y border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3">Invoice</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-5 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {invoices.slice(0, 5).map((invoice) => (
                  <tr key={invoice._id || invoice.invoiceNumber} className="transition hover:bg-slate-50/70">
                    <td className="whitespace-nowrap px-5 py-3.5 font-semibold text-blue-600">{invoice.invoiceNumber || invoice._id || '—'}</td>
                    <td className="px-4 py-3.5 text-slate-700">{invoice.customerName || invoice.customerId?.name || '—'}</td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-slate-500">{dateLabel(invoice.issueDate || invoice.createdAt || invoice.date)}</td>
                    <td className="whitespace-nowrap px-4 py-3.5 font-semibold text-slate-800">{currency(invoice.totalAmount ?? invoice.amount ?? 0)}</td>
                    <td className="px-5 py-3.5"><StatusPill status={invoice.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="px-5 py-12 text-center">
            <FileText className="mx-auto text-slate-300" size={28} />
            <p className="mt-3 text-sm font-medium text-slate-700">No invoices yet</p>
            <p className="mt-1 text-xs text-slate-500">Create your first invoice to see activity here.</p>
            <button type="button" onClick={() => onNavigate('Invoices')} className="mt-4 inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-700">
              <Plus size={14} /> Create invoice
            </button>
          </div>
        )}
      </section>
    </div>
  )
}
