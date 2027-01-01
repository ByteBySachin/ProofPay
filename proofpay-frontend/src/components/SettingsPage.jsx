import {
  UserRound,
  Settings2,
  Bell,
  ArrowRight,
  ShieldCheck,
  Globe2,
  LockKeyhole,
  CheckCircle2,
  SlidersHorizontal,
  Building2,
  Zap,
} from 'lucide-react'
import { useProfile } from '../context/ProfileContext'

const settingsCards = [
  {
    title: 'Profile Settings',
    badge: 'Identity & Contact',
    description:
      'Update your full name, verified email address, and primary phone details used across your workspace.',
    page: 'Profile Settings',
    cta: 'Manage profile',
    icon: UserRound,
    iconWrap:
      'bg-blue-50 text-blue-600 ring-1 ring-blue-100 group-hover:bg-blue-600 group-hover:text-white group-hover:ring-blue-600',
    badgeStyle: 'bg-blue-50/90 text-blue-700 ring-1 ring-blue-100',
    accentBar: 'from-blue-600 via-blue-500 to-indigo-500',
    highlights: ['Personal & owner identity', 'Direct contact details'],
  },
  {
    title: 'General Settings',
    badge: 'Regional & Display',
    description:
      'Configure your workspace language, time zone, invoice date formatting, and visual interface theme.',
    page: 'General Settings',
    cta: 'Configure preferences',
    icon: Settings2,
    iconWrap:
      'bg-violet-50 text-violet-600 ring-1 ring-violet-100 group-hover:bg-violet-600 group-hover:text-white group-hover:ring-violet-600',
    badgeStyle: 'bg-violet-50/90 text-violet-700 ring-1 ring-violet-100',
    accentBar: 'from-violet-600 via-indigo-500 to-blue-500',
    highlights: ['Language & IST/UTC time zone', 'Date format & appearance'],
  },
  {
    title: 'Notifications',
    badge: 'Alerts & Reminders',
    description:
      'Control automated invoice due reminders, overdue balance alerts, payment confirmations, and email updates.',
    page: 'Notifications',
    cta: 'Customize alerts',
    icon: Bell,
    iconWrap:
      'bg-amber-50 text-amber-600 ring-1 ring-amber-100 group-hover:bg-amber-500 group-hover:text-white group-hover:ring-amber-500',
    badgeStyle: 'bg-amber-50/90 text-amber-700 ring-1 ring-amber-100',
    accentBar: 'from-amber-500 via-orange-500 to-amber-400',
    highlights: ['Invoice due & overdue alerts', 'Real-time payment updates'],
  },
]

const featureHighlights = [
  {
    title: 'Unified Business Identity',
    description:
      'Keep your owner profile and contact records synchronized across invoices, receipts, and customer communications.',
    icon: Building2,
    tone: 'bg-blue-50 text-blue-600 ring-blue-100/80',
  },
  {
    title: 'Regional Precision',
    description:
      'Standardize time zones, date formats, and language settings so every financial record stays clear and audit-ready.',
    icon: Globe2,
    tone: 'bg-indigo-50 text-indigo-600 ring-indigo-100/80',
  },
  {
    title: 'Smart Billing Alerts',
    description:
      'Stay ahead of upcoming due dates, overdue collections, and incoming customer payments without manual follow-up.',
    icon: Zap,
    tone: 'bg-amber-50 text-amber-600 ring-amber-100/80',
  },
  {
    title: 'Protected Workspace',
    description:
      'Verified email security and role-aware account controls safeguard your business data at every step.',
    icon: LockKeyhole,
    tone: 'bg-emerald-50 text-emerald-600 ring-emerald-100/80',
  },
]

export default function SettingsPage({ onNavigate }) {
  const { profile } = useProfile()
  const workspaceName = profile?.businessName || 'ProofPay Workspace'
  const roleLabel = profile?.role
    ? profile.role.charAt(0).toUpperCase() + profile.role.slice(1)
    : 'Owner'

  return (
    <section className="mx-auto w-full max-w-[1180px] space-y-7 pb-10">
      {/* 1. Settings Hero Section */}
      <div className="relative overflow-hidden rounded-[24px] border border-slate-200/90 bg-gradient-to-br from-white via-blue-50/45 to-indigo-50/60 p-6 shadow-[0_8px_30px_rgba(15,23,42,0.04)] sm:p-8 lg:p-9">
        {/* Subtle decorative background glows */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-blue-400/10 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-20 left-1/3 h-48 w-48 rounded-full bg-indigo-400/10 blur-3xl"
        />

        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-blue-100 bg-white/90 px-3.5 py-1.5 text-xs font-semibold tracking-wide text-blue-700 shadow-2xs">
              <SlidersHorizontal size={13} className="text-blue-600" />
              <span>Workspace / Settings</span>
            </div>

            <h1 className="mt-4 text-[26px] font-bold tracking-tight text-slate-900 sm:text-[32px] leading-tight">
              Settings &amp; Workspace Controls
            </h1>

            <p className="mt-2.5 text-sm leading-6 text-slate-600 sm:text-[15px] sm:leading-7">
              Manage your personal profile, customize regional display preferences, and fine-tune
              billing notifications to keep your ProofPay workspace running smoothly.
            </p>
          </div>

          {/* Workspace context summary card */}
          <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-xs backdrop-blur-xs sm:flex-row sm:items-center lg:flex-col lg:items-stretch xl:min-w-[260px]">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-sm shadow-blue-600/20">
                <ShieldCheck size={20} />
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-slate-900">{workspaceName}</p>
                <p className="truncate text-xs text-slate-500">
                  {roleLabel} · Verified Account
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onNavigate('View Profile')}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/80 px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:border-blue-200 hover:bg-blue-50/60 hover:text-blue-700 sm:ml-auto lg:ml-0"
            >
              <span>View full profile</span>
              <ArrowRight size={13} />
            </button>
          </div>
        </div>
      </div>

      {/* 2. Three Large Interactive Settings Cards */}
      <div>
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-[17px] font-semibold tracking-tight text-slate-900 sm:text-[18px]">
              Configuration Modules
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 sm:text-[13px]">
              Select a category below to update your preferences.
            </p>
          </div>
        </div>

        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {settingsCards.map(
            ({
              title,
              badge,
              description,
              page,
              cta,
              icon: Icon,
              iconWrap,
              badgeStyle,
              accentBar,
              highlights,
            }) => (
              <button
                key={page}
                type="button"
                onClick={() => onNavigate(page)}
                className="group relative flex min-h-[280px] flex-col justify-between overflow-hidden rounded-[22px] border border-slate-200/90 bg-white p-6 text-left shadow-[0_2px_10px_rgba(15,23,42,0.03)] transition-all duration-300 ease-out hover:-translate-y-1 hover:border-blue-300/90 hover:shadow-[0_18px_38px_-12px_rgba(37,99,235,0.16)] sm:p-7"
              >
                {/* Top gradient accent reveal on hover */}
                <span
                  aria-hidden="true"
                  className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${accentBar} opacity-0 transition-opacity duration-300 group-hover:opacity-100`}
                />

                <div>
                  <div className="flex items-center justify-between gap-3">
                    <span
                      className={`flex h-12 w-12 items-center justify-center rounded-2xl transition-all duration-300 group-hover:scale-105 group-hover:shadow-md ${iconWrap}`}
                    >
                      <Icon size={22} strokeWidth={2} />
                    </span>

                    <span
                      className={`rounded-full px-3 py-1 text-[11px] font-semibold tracking-wide ${badgeStyle}`}
                    >
                      {badge}
                    </span>
                  </div>

                  <h3 className="mt-5 text-[18px] font-bold tracking-tight text-slate-900 transition-colors group-hover:text-blue-700">
                    {title}
                  </h3>

                  <p className="mt-2 text-sm leading-6 text-slate-500">{description}</p>

                  <ul className="mt-5 space-y-2 border-t border-slate-100 pt-4">
                    {highlights.map((point) => (
                      <li
                        key={point}
                        className="flex items-center gap-2 text-xs font-medium text-slate-600"
                      >
                        <CheckCircle2 size={14} className="shrink-0 text-blue-600" />
                        <span>{point}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-6 flex items-center justify-between pt-2 text-sm font-semibold text-blue-600">
                  <span>{cta}</span>
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-50/80 text-blue-600 transition-all duration-300 group-hover:translate-x-1 group-hover:bg-blue-600 group-hover:text-white">
                    <ArrowRight size={16} />
                  </span>
                </div>
              </button>
            )
          )}
        </div>
      </div>

      {/* 3. Bottom Promotional Section: "Everything in one place" */}
      <div className="relative overflow-hidden rounded-[24px] border border-blue-100/90 bg-gradient-to-br from-slate-50 via-white to-blue-50/65 p-6 shadow-[0_6px_24px_rgba(15,23,42,0.03)] sm:p-8 lg:p-9">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-wider text-blue-600">
              Unified Fintech Workspace
            </p>
            <h2 className="mt-1.5 text-[22px] font-bold tracking-tight text-slate-900 sm:text-[24px]">
              Everything in one place
            </h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              Your profile details, regional formatting, and notification rules work together
              seamlessly across every ProofPay module — from customer onboarding to payment
              reconciliation.
            </p>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('Account Settings')}
            className="inline-flex w-fit shrink-0 items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-blue-600/20 transition hover:bg-blue-700"
          >
            <span>All account controls</span>
            <ArrowRight size={16} />
          </button>
        </div>

        <div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {featureHighlights.map(({ title, description, icon: Icon, tone }) => (
            <div
              key={title}
              className="rounded-2xl border border-slate-200/80 bg-white/95 p-5 shadow-2xs transition duration-200 hover:border-blue-200 hover:shadow-sm"
            >
              <span
                className={`flex h-10 w-10 items-center justify-center rounded-xl ring-1 ${tone}`}
              >
                <Icon size={19} strokeWidth={2} />
              </span>
              <h3 className="mt-4 text-[15px] font-semibold tracking-tight text-slate-900">
                {title}
              </h3>
              <p className="mt-1.5 text-[13px] leading-5 text-slate-500">{description}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
