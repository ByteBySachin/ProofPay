import { useCallback, useEffect, useMemo, useState } from 'react'
import { useAuth } from '@clerk/react'
import {
  ArrowDownToLine,
  ArrowDownUp,
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  CircleAlert,
  CircleDollarSign,
  Clock3,
  Filter,
  Mail,
  MapPin,
  Pencil,
  Plus,
  Search,
  Trash2,
  Users,
  X,
  LoaderCircle,
  Phone,
  UserRoundPlus,
} from 'lucide-react'

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5001'
const PAGE_SIZE = 7

const emptyForm = {
  name: '',
  phone: '',
  email: '',
  city: '',
}

const currency = (amount) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Number(amount) || 0)

const dateLabel = (value) => {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date)
}

const initials = (name = '') =>
  name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('') || 'CU'

const avatarTones = [
  'bg-blue-50 text-blue-700',
  'bg-emerald-50 text-emerald-700',
  'bg-violet-50 text-violet-700',
  'bg-amber-50 text-amber-700',
  'bg-rose-50 text-rose-700',
  'bg-cyan-50 text-cyan-700',
]

export default function CustomersPage() {
  const { isLoaded, isSignedIn, getToken } = useAuth()
  const [customers, setCustomers] = useState([])
  const [loading, setLoading] = useState(true)
  const [fetchError, setFetchError] = useState('')
  const [search, setSearch] = useState('')
  const [balanceFilter, setBalanceFilter] = useState('all')
  const [sortBy, setSortBy] = useState('newest')
  const [page, setPage] = useState(1)
  const [modalOpen, setModalOpen] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [form, setForm] = useState(emptyForm)
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)
  const [deletingId, setDeletingId] = useState(null)

  const fetchCustomers = useCallback(async () => {
    if (!isLoaded) return
    const token = isSignedIn ? await getToken() : null
    if (!token) {
      setFetchError('Please log in to view your customers.')
      setLoading(false)
      return
    }

    try {
      setLoading(true)
      setFetchError('')
      const response = await fetch(`${API_BASE_URL}/api/customers`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      const result = await response.json()

      if (!response.ok) {
        throw new Error(result.message || 'Unable to load customers.')
      }

      setCustomers(Array.isArray(result.data) ? result.data : [])
    } catch (error) {
      setFetchError(error.message || 'Unable to load customers from the server.')
    } finally {
      setLoading(false)
    }
  }, [isLoaded, isSignedIn, getToken])

  useEffect(() => {
    void fetchCustomers()
  }, [fetchCustomers])

  const currentMonthStart = useMemo(() => {
    const now = new Date()
    return new Date(now.getFullYear(), now.getMonth(), 1)
  }, [])

  const totalOutstanding = customers.reduce(
    (total, customer) => total + Math.max(0, Number(customer.outstanding) || 0),
    0,
  )
  const customersWithDues = customers.filter(
    (customer) => Number(customer.outstanding) > 0,
  ).length
  const newThisMonth = customers.filter((customer) => {
    const createdAt = new Date(customer.createdAt)
    return !Number.isNaN(createdAt.getTime()) && createdAt >= currentMonthStart
  }).length

  const filteredCustomers = useMemo(() => {
    const query = search.trim().toLowerCase()
    const result = customers.filter((customer) => {
      const matchesSearch = [
        customer.name,
        customer.phone,
        customer.email,
        customer.city,
      ]
        .join(' ')
        .toLowerCase()
        .includes(query)
      const hasDues = Number(customer.outstanding) > 0
      const matchesBalance =
        balanceFilter === 'all' ||
        (balanceFilter === 'dues' && hasDues) ||
        (balanceFilter === 'clear' && !hasDues)

      return matchesSearch && matchesBalance
    })

    return result.sort((a, b) => {
      if (sortBy === 'name') return (a.name || '').localeCompare(b.name || '')
      if (sortBy === 'outstanding') {
        return (Number(b.outstanding) || 0) - (Number(a.outstanding) || 0)
      }
      const dateA = new Date(a.createdAt || 0).getTime()
      const dateB = new Date(b.createdAt || 0).getTime()
      return sortBy === 'oldest' ? dateA - dateB : dateB - dateA
    })
  }, [customers, search, balanceFilter, sortBy])

  const pageCount = Math.max(1, Math.ceil(filteredCustomers.length / PAGE_SIZE))
  const visibleCustomers = filteredCustomers.slice(
    (page - 1) * PAGE_SIZE,
    page * PAGE_SIZE,
  )
  const rangeStart = filteredCustomers.length ? (page - 1) * PAGE_SIZE + 1 : 0
  const rangeEnd = Math.min(page * PAGE_SIZE, filteredCustomers.length)

  function openAddModal() {
    setEditingId(null)
    setForm(emptyForm)
    setFormError('')
    setModalOpen(true)
  }

  function openEditModal(customer) {
    setEditingId(customer._id || customer.id)
    setForm({
      name: customer.name || '',
      phone: customer.phone || '',
      email: customer.email || '',
      city: customer.city || '',
    })
    setFormError('')
    setModalOpen(true)
  }

  function handleFormChange(event) {
    const { name, value } = event.target
    const nextValue =
      name === 'phone' ? value.replace(/\D/g, '').slice(0, 10) : value
    setForm((previous) => ({ ...previous, [name]: nextValue }))
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setFormError('')

    const name = form.name.trim()
    const phone = form.phone.trim()
    const email = form.email.trim()
    const city = form.city.trim()

    if (!name || !phone || !city) {
      setFormError('Customer name, phone number, and city are required.')
      return
    }
    if (!/^[A-Za-z ]+$/.test(name)) {
      setFormError('Name must contain letters and spaces only.')
      return
    }
    if (!/^[0-9]{10}$/.test(phone)) {
      setFormError('Phone number must contain exactly 10 digits.')
      return
    }
    if (!/^[A-Za-z ]+$/.test(city)) {
      setFormError('City must contain letters and spaces only.')
      return
    }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setFormError('Please enter a valid email address.')
      return
    }

    const token = isSignedIn ? await getToken() : null
    if (!token) {
      setFormError('Your session has expired. Please log in again.')
      return
    }

    setSaving(true)
    try {
      const url = editingId
        ? `${API_BASE_URL}/api/customers/${editingId}`
        : `${API_BASE_URL}/api/customers`
      const response = await fetch(url, {
        method: editingId ? 'PUT' : 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ name, phone, email, city }),
      })
      const result = await response.json()

      if (!response.ok) {
        throw new Error(result.message || 'Unable to save customer.')
      }

      setModalOpen(false)
      setForm(emptyForm)
      setEditingId(null)
      await fetchCustomers()
    } catch (error) {
      setFormError(error.message || 'Network error. Unable to save customer.')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete(customer) {
    const customerId = customer._id || customer.id
    if (!window.confirm(`Delete ${customer.name}? This cannot be undone.`)) return

    const token = isSignedIn ? await getToken() : null
    if (!token) return

    setDeletingId(customerId)
    try {
      const response = await fetch(`${API_BASE_URL}/api/customers/${customerId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.message || 'Unable to delete customer.')
      setCustomers((previous) =>
        previous.filter((item) => (item._id || item.id) !== customerId),
      )
    } catch (error) {
      window.alert(error.message || 'Network error while deleting customer.')
    } finally {
      setDeletingId(null)
    }
  }

  function exportCustomers() {
    const headers = ['Name', 'Email', 'Phone', 'City', 'Outstanding', 'Created At']
    const rows = filteredCustomers.map((customer) => [
      customer.name,
      customer.email,
      customer.phone,
      customer.city,
      Number(customer.outstanding) || 0,
      customer.createdAt || '',
    ])
    const csvCell = (value) => `"${String(value ?? '').replaceAll('"', '""')}"`
    const csv = [headers, ...rows].map((row) => row.map(csvCell).join(',')).join('\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'proofpay-customers.csv'
    link.click()
    URL.revokeObjectURL(url)
  }

  if (loading) {
    return (
      <section className="space-y-6" aria-label="Loading customers">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }, (_, index) => (
            <div key={index} className="h-32 animate-pulse rounded-2xl border border-slate-200 bg-white" />
          ))}
        </div>
        <div className="h-[520px] animate-pulse rounded-2xl border border-slate-200 bg-white" />
      </section>
    )
  }

  return (
    <section className="space-y-6">
      {fetchError && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <span className="flex items-center gap-2">
            <CircleAlert size={17} />
            {fetchError}
          </span>
          <button
            type="button"
            onClick={() => void fetchCustomers()}
            className="font-semibold underline underline-offset-2"
          >
            Try again
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-blue-600">
            Workspace / Customers
          </p>
          <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-950 sm:text-[28px]">
            Customers
          </h2>
          <p className="mt-1.5 max-w-xl text-sm leading-6 text-slate-500">
            Manage your customer relationships and keep every account organized.
          </p>
        </div>
        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white shadow-sm shadow-blue-600/20 transition hover:bg-blue-700 focus:outline-none focus:ring-4 focus:ring-blue-100"
        >
          <Plus size={18} />
          Add customer
        </button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-4">
        <MetricCard
          icon={Users}
          label="Total customers"
          value={customers.length.toLocaleString('en-IN')}
          detail="Registered business customers"
          iconTone="bg-blue-50 text-blue-600"
        />
        <MetricCard
          icon={UserRoundPlus}
          label="New this month"
          value={newThisMonth.toLocaleString('en-IN')}
          detail="Based on customer creation date"
          iconTone="bg-violet-50 text-violet-600"
        />
        <MetricCard
          icon={CircleDollarSign}
          label="Outstanding balance"
          value={currency(totalOutstanding)}
          detail="Across all customer accounts"
          iconTone="bg-amber-50 text-amber-600"
        />
        <MetricCard
          icon={Clock3}
          label="Customers with dues"
          value={customersWithDues.toLocaleString('en-IN')}
          detail="Accounts with a pending balance"
          iconTone="bg-rose-50 text-rose-600"
        />
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_2px_12px_rgba(15,23,42,0.035)]">
        <div className="flex flex-wrap items-start justify-between gap-4 px-5 pb-5 pt-6 sm:px-6">
          <div>
            <h3 className="text-lg font-bold tracking-tight text-slate-950">
              Customer directory
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              A complete view of your customers, contact details, and account balances.
            </p>
          </div>
          <span className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-600">
            {customers.length.toLocaleString('en-IN')} records
          </span>
        </div>

        <div className="flex flex-col gap-3 px-5 pb-5 sm:flex-row sm:items-center sm:px-6">
          <label className="relative min-w-0 flex-1 sm:max-w-sm">
            <Search
              size={17}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              value={search}
              onChange={(event) => {
                setSearch(event.target.value)
                setPage(1)
              }}
              placeholder="Search name, email, phone or city"
              aria-label="Search customers"
              className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-10 pr-4 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-blue-400 focus:bg-white focus:ring-4 focus:ring-blue-50"
            />
          </label>

          <label className="relative">
            <Filter
              size={15}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500"
            />
            <select
              value={balanceFilter}
              onChange={(event) => {
                setBalanceFilter(event.target.value)
                setPage(1)
              }}
              aria-label="Filter customers by balance"
              className="h-11 w-full appearance-none rounded-xl border border-slate-200 bg-white pl-9 pr-9 text-sm font-medium text-slate-700 outline-none focus:border-blue-400 focus:ring-4 focus:ring-blue-50 sm:w-40"
            >
              <option value="all">All customers</option>
              <option value="dues">With dues</option>
              <option value="clear">Balance clear</option>
            </select>
            <ChevronDown size={15} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
          </label>

          <label className="relative">
            <ArrowDownUp
              size={15}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500"
            />
            <select
              value={sortBy}
              onChange={(event) => {
                setSortBy(event.target.value)
                setPage(1)
              }}
              aria-label="Sort customers"
              className="h-11 w-full appearance-none rounded-xl border border-slate-200 bg-white pl-9 pr-9 text-sm font-medium text-slate-700 outline-none focus:border-blue-400 focus:ring-4 focus:ring-blue-50 sm:w-36"
            >
              <option value="newest">Newest</option>
              <option value="oldest">Oldest</option>
              <option value="name">Name A–Z</option>
              <option value="outstanding">Highest dues</option>
            </select>
            <ChevronDown size={15} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
          </label>

          <button
            type="button"
            onClick={exportCustomers}
            disabled={!filteredCustomers.length}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ArrowDownToLine size={16} />
            Export
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] border-collapse text-left">
            <thead>
              <tr className="border-y border-slate-100 bg-slate-50/80">
                <th className="px-6 py-3.5 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-500">
                  Customer
                </th>
                <th className="px-4 py-3.5 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-500">
                  City
                </th>
                <th className="px-4 py-3.5 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-500">
                  Phone
                </th>
                <th className="px-4 py-3.5 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-500">
                  Outstanding
                </th>
                <th className="px-4 py-3.5 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-500">
                  Added on
                </th>
                <th className="px-5 py-3.5 text-right text-[10px] font-bold uppercase tracking-[0.12em] text-slate-500">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visibleCustomers.map((customer, index) => {
                const customerId = customer._id || customer.id
                const outstanding = Number(customer.outstanding) || 0
                return (
                  <tr key={customerId} className="group transition hover:bg-blue-50/30">
                    <td className="px-6 py-4">
                      <div className="flex min-w-0 items-center gap-3">
                        <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${avatarTones[((page - 1) * PAGE_SIZE + index) % avatarTones.length]}`}>
                          {initials(customer.name)}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-[13px] font-semibold text-slate-900">
                            {customer.name}
                          </p>
                          <p className="mt-1 flex items-center gap-1.5 truncate text-xs text-slate-500">
                            <Mail size={12} className="shrink-0 text-slate-400" />
                            {customer.email || 'No email added'}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-4 text-[13px] text-slate-600">
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin size={13} className="text-slate-400" />
                        {customer.city || '—'}
                      </span>
                    </td>
                    <td className="px-4 py-4 text-[13px] text-slate-600">
                      <span className="inline-flex items-center gap-1.5">
                        <Phone size={13} className="text-slate-400" />
                        {customer.phone || '—'}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-4">
                      <span className="text-[13px] font-semibold text-slate-900">
                        {currency(outstanding)}
                      </span>
                      <span className={`ml-2 inline-flex rounded-full px-2 py-1 text-[10px] font-semibold ${outstanding > 0 ? 'bg-amber-50 text-amber-700' : 'bg-emerald-50 text-emerald-700'}`}>
                        {outstanding > 0 ? 'Due' : 'Clear'}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-4 text-[12px] text-slate-500">
                      {dateLabel(customer.createdAt)}
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(customer)}
                          aria-label={`Edit ${customer.name}`}
                          className="rounded-lg p-2 text-slate-400 transition hover:bg-blue-50 hover:text-blue-700"
                        >
                          <Pencil size={15} />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(customer)}
                          disabled={deletingId === customerId}
                          aria-label={`Delete ${customer.name}`}
                          className="rounded-lg p-2 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40"
                        >
                          {deletingId === customerId ? (
                            <LoaderCircle size={15} className="animate-spin" />
                          ) : (
                            <Trash2 size={15} />
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })}
              {visibleCustomers.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-6 py-16 text-center">
                    <div className="mx-auto flex max-w-sm flex-col items-center">
                      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                        <Users size={22} />
                      </div>
                      <p className="mt-4 text-sm font-semibold text-slate-800">
                        {search || balanceFilter !== 'all'
                          ? 'No matching customers'
                          : 'No customers yet'}
                      </p>
                      <p className="mt-1 text-xs leading-5 text-slate-500">
                        {search || balanceFilter !== 'all'
                          ? 'Try changing your search or filter.'
                          : 'Add your first customer to start managing their account.'}
                      </p>
                      {!search && balanceFilter === 'all' && (
                        <button
                          type="button"
                          onClick={openAddModal}
                          className="mt-4 inline-flex items-center gap-2 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                        >
                          <Plus size={14} />
                          Add customer
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-5 py-4 sm:px-6">
          <p className="text-xs text-slate-500">
            Showing <span className="font-semibold text-slate-700">{rangeStart}–{rangeEnd}</span> of{' '}
            <span className="font-semibold text-slate-700">{filteredCustomers.length}</span> customers
          </p>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setPage((current) => Math.max(1, current - 1))}
              disabled={page <= 1}
              aria-label="Previous page"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-500 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-35"
            >
              <ArrowLeft size={15} />
            </button>
            <span className="flex h-9 min-w-9 items-center justify-center rounded-lg bg-blue-50 px-2 text-xs font-bold text-blue-700">
              {page}
            </span>
            <span className="px-1 text-xs text-slate-400">of {pageCount}</span>
            <button
              type="button"
              onClick={() => setPage((current) => Math.min(pageCount, current + 1))}
              disabled={page >= pageCount}
              aria-label="Next page"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-500 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-35"
            >
              <ArrowRight size={15} />
            </button>
          </div>
        </div>
      </div>

      {modalOpen && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setModalOpen(false)
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="customer-form-title"
            className="w-full max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
          >
            <div className="flex items-start justify-between border-b border-slate-100 px-6 py-5">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.12em] text-blue-600">
                  Customer directory
                </p>
                <h3 id="customer-form-title" className="mt-1 text-xl font-bold tracking-tight text-slate-950">
                  {editingId ? 'Edit customer' : 'Add a customer'}
                </h3>
                <p className="mt-1 text-sm text-slate-500">
                  {editingId
                    ? 'Update this customer’s contact information.'
                    : 'Add customer details for invoice and payment tracking.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close dialog"
                className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-5 px-6 py-6">
              {formError && (
                <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-700">
                  <CircleAlert size={17} className="mt-0.5 shrink-0" />
                  {formError}
                </div>
              )}
              <div>
                <label htmlFor="customer-name" className="mb-1.5 block text-sm font-semibold text-slate-700">
                  Customer name <span className="text-rose-500">*</span>
                </label>
                <input
                  id="customer-name"
                  name="name"
                  value={form.name}
                  onChange={handleFormChange}
                  placeholder="e.g. Ramesh Trading"
                  autoComplete="name"
                  className="h-11 w-full rounded-xl border border-slate-200 px-3.5 text-sm outline-none transition placeholder:text-slate-400 focus:border-blue-400 focus:ring-4 focus:ring-blue-50"
                />
              </div>
              <div className="grid gap-5 sm:grid-cols-2">
                <div>
                  <label htmlFor="customer-phone" className="mb-1.5 block text-sm font-semibold text-slate-700">
                    Phone number <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="customer-phone"
                    name="phone"
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    value={form.phone}
                    onChange={handleFormChange}
                    placeholder="10-digit phone number"
                    autoComplete="tel"
                    className="h-11 w-full rounded-xl border border-slate-200 px-3.5 text-sm outline-none transition placeholder:text-slate-400 focus:border-blue-400 focus:ring-4 focus:ring-blue-50"
                  />
                </div>
                <div>
                  <label htmlFor="customer-city" className="mb-1.5 block text-sm font-semibold text-slate-700">
                    City <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="customer-city"
                    name="city"
                    value={form.city}
                    onChange={handleFormChange}
                    placeholder="e.g. Mumbai"
                    autoComplete="address-level2"
                    className="h-11 w-full rounded-xl border border-slate-200 px-3.5 text-sm outline-none transition placeholder:text-slate-400 focus:border-blue-400 focus:ring-4 focus:ring-blue-50"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="customer-email" className="mb-1.5 block text-sm font-semibold text-slate-700">
                  Email address <span className="font-normal text-slate-400">(optional)</span>
                </label>
                <input
                  id="customer-email"
                  name="email"
                  type="email"
                  value={form.email}
                  onChange={handleFormChange}
                  placeholder="name@business.com"
                  autoComplete="email"
                  className="h-11 w-full rounded-xl border border-slate-200 px-3.5 text-sm outline-none transition placeholder:text-slate-400 focus:border-blue-400 focus:ring-4 focus:ring-blue-50"
                />
              </div>
              <div className="flex flex-col-reverse gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {saving ? (
                    <LoaderCircle size={16} className="animate-spin" />
                  ) : (
                    <Check size={16} />
                  )}
                  {saving ? 'Saving…' : editingId ? 'Save changes' : 'Add customer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  )
}

function MetricCard({ icon: Icon, label, value, detail, iconTone }) {
  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_2px_12px_rgba(15,23,42,0.035)]">
      <div className="flex items-center justify-between gap-3">
        <p className="text-[13px] font-semibold text-slate-500">{label}</p>
        <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${iconTone}`}>
          <Icon size={18} />
        </span>
      </div>
      <p className="mt-4 truncate text-[25px] font-bold tracking-tight text-slate-950">
        {value}
      </p>
      <p className="mt-1.5 text-xs text-slate-500">{detail}</p>
    </article>
  )
}
