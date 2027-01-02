import NotificationsPage from './components/NotificationsPage'
import ProfilePage from './components/ProfilePage'
import SettingsPage from './components/SettingsPage'
import CustomersPage from './components/CustomersPage'
import InvoicesPage from './components/InvoicesPage'
import DocumentsPage from './components/DocumentsPage'
import GeneralSettingsPage from './components/GeneralSettingsPage'
import ProfileSettingsPage from './components/ProfileSettingsPage'
import PaymentsPage from './components/PaymentsPage'
import DashboardPage from './components/DashboardPage'
import LandingPage from './components/LandingPage'
import LoginPage from './components/LoginPage'
import SignupPage from './components/SignupPage'
import BusinessOnboardingPage from './components/BusinessOnboardingPage'
import { useEffect, useState } from 'react'
import { AuthenticateWithRedirectCallback, useAuth } from '@clerk/react'
import {
  Bell,
  Search,
  Download,
  Menu,
  X,
  UserRound,
  Settings,
  LogOut,
  Loader2,
  Users,
  FileText,
  Wallet,
} from 'lucide-react'

import Sidebar from './components/Sidebar'
import AccountSettingsPage from './components/AccountSettingsPage'
import { useProfile } from './context/ProfileContext'

function getInitials(name) {
  if (!name) return '?'
  return name
    .split(' ')
    .filter(Boolean)
    .map((w) => w[0])
    .join('')
    .toUpperCase()
    .slice(0, 2)
}

function getGreeting() {
  const hour = new Date().getHours()
  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'
  return 'Good evening'
}

function PlaceholderPage({ page, onNavigate }) {
  const descriptions = {
    Customers: 'Manage retailer and business customer information.',
    Invoices: 'Create and manage customer invoices.',
    Payments: 'Record payments and track outstanding balances.',
    Documents: 'Organize invoice documents and delivery evidence.',
    Settings: 'Manage your business profile and preferences.',
  }

  const icons = {
    Customers: Users,
    Invoices: FileText,
    Payments: Wallet,
    Documents: FileText,
    Settings: Users,
  }

  const Icon = icons[page] || FileText

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-8 sm:p-12">
      <div className="mx-auto flex max-w-md flex-col items-center text-center">
        <div className="rounded-2xl bg-blue-50 p-4 text-blue-600">
          <Icon size={30} />
        </div>

        <h2 className="mt-5 text-[24px] font-bold tracking-tight text-slate-900">{page}</h2>

        <p className="mt-2 text-sm leading-6 text-slate-500">
          {descriptions[page] ||
            'This section will be available as we build the application.'}
        </p>

        <p className="mt-4 rounded-full bg-amber-50 px-3 py-1.5 text-[12px] font-medium text-amber-700">
          UI module — functionality not connected yet
        </p>

        <button
          type="button"
          onClick={() => onNavigate('Dashboard')}
          className="mt-6 rounded-xl bg-blue-600 px-5 py-3 text-sm font-medium text-white hover:bg-blue-700"
        >
          Back to Dashboard
        </button>
      </div>
    </div>
  )
}

function App() {
  const getPageFromUrl = () => {
    const pathname = window.location.pathname
    const params = new URLSearchParams(window.location.search)
    if (pathname === '/sso-callback' || params.get('sso-callback') === '1') {
      return 'SSOCallback'
    }
    if (pathname === '/profile') return 'View Profile'
    const p = params.get('page')
    if (p === 'Profile' || p === 'View Profile') return 'View Profile'
    return p || 'Landing'
  }

  const [activePage, setActivePage] = useState(getPageFromUrl)
  const [search, setSearch] = useState('')
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [topDropdownOpen, setTopDropdownOpen] = useState(false)

  const { isLoaded: isClerkLoaded, isSignedIn } = useAuth()
  const {
    profile,
    fetchProfile,
    needsOnboarding,
    profileReady,
    syncing,
    signOutUser,
  } = useProfile()
  const userName = profile.fullName || 'User'
  const userInitials = getInitials(userName)
  const roleName = profile.role
    ? profile.role.charAt(0).toUpperCase() + profile.role.slice(1)
    : 'Owner'

  function navigate(page) {
    const url = new URL(window.location.href)

    if (page === 'Landing') {
      url.pathname = '/'
      url.searchParams.delete('page')
      url.hash = ''
    } else if (page === 'View Profile' || page === 'Profile') {
      url.pathname = '/profile'
      url.searchParams.delete('page')
      url.hash = ''
    } else {
      url.pathname = '/'
      url.searchParams.set('page', page)
      url.hash = ''
    }

    window.history.pushState({ page }, '', url)
    setActivePage(page)
    setSidebarOpen(false)
    setTopDropdownOpen(false)

    // Re-fetch profile when navigating to dashboard (e.g. after login)
    if (page === 'Dashboard') {
      fetchProfile()
    }
  }

  const handleLogout = async () => {
    setTopDropdownOpen(false)
    await signOutUser()
    navigate('Landing')
  }

  useEffect(() => {
    function handlePopState() {
      setActivePage(getPageFromUrl())
      setSidebarOpen(false)
      setTopDropdownOpen(false)
    }

    window.addEventListener('popstate', handlePopState)

    return () => {
      window.removeEventListener('popstate', handlePopState)
    }
  }, [])

  // Close dropdown on outside click
  useEffect(() => {
    function handleClickOutside(e) {
      if (!e.target.closest('#top-profile-dropdown')) {
        setTopDropdownOpen(false)
      }
    }
    if (topDropdownOpen) {
      document.addEventListener('click', handleClickOutside)
      return () => document.removeEventListener('click', handleClickOutside)
    }
  }, [topDropdownOpen])

  // Clerk Auth guard — protect all private workspace pages and redirect signed-in users away from Login/Signup
  const publicPages = ['Landing', 'Login', 'Signup', 'SSOCallback']
  useEffect(() => {
    if (!isClerkLoaded) return

    if (!publicPages.includes(activePage) && !isSignedIn) {
      navigate('Login')
      return
    }

    if ((activePage === 'Login' || activePage === 'Signup') && isSignedIn) {
      navigate('Dashboard')
    }
  }, [activePage, isClerkLoaded, isSignedIn])

  if (activePage === 'SSOCallback') {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 text-center">
        <Loader2 size={32} className="animate-spin text-blue-600" />
        <p className="mt-3 text-sm font-medium text-slate-600">
          Completing secure sign-in…
        </p>
        <AuthenticateWithRedirectCallback
          signInForceRedirectUrl="/?page=Dashboard"
          signUpForceRedirectUrl="/?page=Dashboard"
        />
      </div>
    )
  }

  if (activePage === 'Landing') {
    return <LandingPage onNavigate={navigate} />
  }

  if (!isClerkLoaded) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 text-center">
        <Loader2 size={30} className="animate-spin text-blue-600" />
        <p className="mt-3 text-sm font-medium text-slate-500">
          Loading ProofPay workspace…
        </p>
      </div>
    )
  }

  if (activePage === 'Login') {
    return (
      <LoginPage
        onNavigate={navigate}
        onSwitchPage={navigate}
      />
    )
  }

  if (activePage === 'Signup') {
    return (
      <SignupPage
        onNavigate={navigate}
        onSwitchPage={navigate}
      />
    )
  }

  if (!isSignedIn) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 text-center">
        <Loader2 size={28} className="animate-spin text-blue-600" />
        <p className="mt-3 text-sm font-medium text-slate-500">
          Redirecting to sign in…
        </p>
      </div>
    )
  }

  if (!profileReady || syncing) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 text-center">
        <Loader2 size={30} className="animate-spin text-blue-600" />
        <p className="mt-3 text-sm font-medium text-slate-500">
          Synchronizing your business workspace…
        </p>
      </div>
    )
  }

  if (needsOnboarding) {
    return (
      <BusinessOnboardingPage
        onComplete={() => navigate('Dashboard')}
        onNavigate={navigate}
      />
    )
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] md:flex text-slate-900">
      {sidebarOpen && (
        <button
          type="button"
          aria-label="Close navigation overlay"
          className="fixed inset-0 z-40 bg-slate-950/60 backdrop-blur-xs md:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <div
        className={`fixed inset-y-0 left-0 z-50 transition-transform duration-200 md:sticky md:top-0 md:h-screen md:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="relative h-full">
          <Sidebar
            activePage={activePage}
            onNavigate={navigate}
            onLogout={handleLogout}
          />

          <button
            type="button"
            aria-label="Close sidebar"
            onClick={() => setSidebarOpen(false)}
            className="absolute right-3 top-4 rounded-lg p-2 text-slate-400 hover:bg-slate-800 md:hidden"
          >
            <X size={18} />
          </button>
        </div>
      </div>

      <main className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8">
        {/* 2. Top Navigation Bar */}
        <header className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-slate-200/80 pb-5">
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-label="Open navigation"
              onClick={() => setSidebarOpen(true)}
              className="rounded-xl border border-slate-200 bg-white p-2 text-slate-600 shadow-sm md:hidden hover:bg-slate-50"
            >
              <Menu size={20} />
            </button>

            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Fintech SaaS Workspace
              </p>

              <h1 className="text-[22px] sm:text-[26px] font-bold text-slate-900 tracking-tight">
                {activePage === 'Dashboard'
                  ? 'Overview'
                  : activePage === 'View Profile'
                  ? 'My Profile'
                  : activePage}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Search Input for Invoices & Customers */}
            <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 shadow-xs focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-100 transition">
              <Search size={16} className="shrink-0 text-slate-400" />

              <input
                aria-label="Search invoices and customers"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search invoices, customers..."
                className="w-36 bg-transparent text-sm outline-none sm:w-52 placeholder:text-slate-400"
              />
            </label>

            {/* Notification Button */}
            <button
              type="button"
              aria-label="Notifications"
              onClick={() => navigate('Notifications')}
              className="relative rounded-xl border border-slate-200 bg-white p-2.5 text-slate-600 shadow-xs hover:bg-slate-50 hover:text-slate-900 transition"
              title="Notifications"
            >
              <Bell size={18} />
              <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-blue-600 ring-2 ring-white" />
            </button>

            {/* User Avatar, Name, and Dropdown */}
            <div className="relative" id="top-profile-dropdown">
              <button
                type="button"
                onClick={() => setTopDropdownOpen((o) => !o)}
                className="flex items-center gap-2.5 rounded-2xl border border-slate-200 bg-white p-1.5 pr-3 shadow-xs hover:bg-slate-50 transition"
                aria-haspopup="true"
                aria-expanded={topDropdownOpen}
              >
                {profile.avatar ? (
                  <img
                    src={profile.avatar}
                    alt={userName}
                    className="h-8 w-8 rounded-xl object-cover ring-1 ring-slate-200"
                  />
                ) : (
                  <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-600 text-xs font-bold text-white">
                    {userInitials}
                  </div>
                )}

                <div className="hidden text-left sm:block">
                  <p className="text-[13px] font-semibold leading-tight text-slate-900 max-w-[120px] truncate">
                    {userName}
                  </p>
                  <p className="text-[12px] leading-tight text-slate-400 max-w-[120px] truncate">
                    {profile.businessName || roleName}
                  </p>
                </div>
              </button>

              {/* Top Navigation Dropdown Menu */}
              {topDropdownOpen && (
                <div className="absolute right-0 mt-2 w-56 rounded-2xl border border-slate-200 bg-white p-2 text-slate-800 shadow-xl z-50 animate-in fade-in zoom-in-95">
                  <div className="border-b border-slate-100 px-3 py-2.5">
                    <p className="text-[13px] font-semibold text-slate-900 truncate">{userName}</p>
                    <p className="text-[12px] text-slate-500 truncate">{profile.email || 'user@proofpay.com'}</p>
                    <span className="mt-1 inline-block rounded-md bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700">
                      {roleName}
                    </span>
                  </div>

                  <div className="py-1">
                    <button
                      type="button"
                      onClick={() => navigate('View Profile')}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] font-medium text-slate-700 hover:bg-slate-50 transition"
                    >
                      <UserRound size={15} className="text-blue-600" />
                      <span>My Profile</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => navigate('Account Settings')}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] font-medium text-slate-700 hover:bg-slate-50 transition"
                    >
                      <Settings size={15} className="text-slate-500" />
                      <span>Account Settings</span>
                    </button>
                  </div>

                  <div className="border-t border-slate-100 pt-1">
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] font-semibold text-red-600 hover:bg-red-50 transition"
                    >
                      <LogOut size={15} />
                      <span>Sign Out</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {activePage === 'Dashboard' ? (
          <DashboardPage onNavigate={navigate} userName={userName} />
        ) : activePage === 'Customers' ? (
          <CustomersPage />
        ) : activePage === 'Invoices' ? (
          <InvoicesPage />
        ) : activePage === 'Documents' ? (
          <DocumentsPage />
        ) : activePage === 'Payments' ? (
          <PaymentsPage />
        ) : activePage === 'View Profile' || activePage === 'Profile' ? (
          <ProfilePage onNavigate={navigate} />
        ) : activePage === 'Settings' ? (
          <SettingsPage onNavigate={navigate} />
        ) : activePage === 'Profile Settings' ||
          activePage === 'Profile Information' ? (
          <ProfileSettingsPage />
        ) : activePage === 'General Settings' ? (
          <GeneralSettingsPage />
        ) : activePage === 'Notifications' ? (
          <NotificationsPage />
        ) : activePage === 'Account Settings' ? (
          <AccountSettingsPage />
        ) : (
          <PlaceholderPage page={activePage} onNavigate={navigate} />
        )}

        <div className="mt-8 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-5 text-xs text-slate-400">
          <span>ProofPay · Premium B2B Payment & Invoice Management</span>

          <span className="flex items-center gap-1 font-medium text-slate-500">
            <Download size={13} />
            {profile.businessName || 'Workspace'}
          </span>
        </div>
      </main>
    </div>
  )
}

export default App