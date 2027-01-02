import { useState } from "react";
import {
  Building2,
  UserRound,
  Briefcase,
  MapPin,
  ArrowRight,
  AlertCircle,
  CheckCircle2,
  ShieldCheck,
  Loader2,
  LogOut,
} from "lucide-react";
import { useProfile } from "../context/ProfileContext";

const BUSINESS_TYPES = [
  "Wholesale / Distribution",
  "Retail & Storefront",
  "Manufacturing",
  "B2B Services & Agency",
  "Logistics & Supply Chain",
  "Other",
];

export default function BusinessOnboardingPage({ onComplete, onNavigate }) {
  const { profile, completeBusinessOnboarding, signOutUser } = useProfile();

  const [form, setForm] = useState({
    fullName: profile.fullName || "",
    businessName: profile.businessName || "",
    businessType: profile.businessType || "Wholesale / Distribution",
    businessAddress: profile.businessAddress || "",
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const update = (event) =>
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");

    if (!form.businessName.trim()) {
      setError("Enter your business name to create your ProofPay workspace.");
      return;
    }

    setLoading(true);
    try {
      const result = await completeBusinessOnboarding({
        fullName: form.fullName.trim(),
        businessName: form.businessName.trim(),
        businessType: form.businessType.trim(),
        businessAddress: form.businessAddress.trim(),
      });

      if (!result.success) {
        setError(result.message || "Unable to complete workspace setup.");
        return;
      }

      if (onComplete) onComplete();
      else if (onNavigate) onNavigate("Dashboard");
    } finally {
      setLoading(false);
    }
  }

  async function handleSwitchAccount() {
    await signOutUser();
    if (onNavigate) onNavigate("Login");
  }

  return (
    <main className="min-h-screen bg-gradient-to-br from-slate-100 via-slate-50 to-blue-50/60 px-4 py-8 sm:px-6 lg:py-12">
      <div className="mx-auto flex min-h-[calc(100vh-4rem)] w-full max-w-5xl items-center justify-center">
        <div className="grid w-full overflow-hidden rounded-[28px] border border-slate-200/90 bg-white shadow-[0_24px_70px_-20px_rgba(15,23,42,0.16)] lg:grid-cols-[0.95fr_1.05fr]">
          <section className="relative hidden flex-col justify-between overflow-hidden bg-gradient-to-br from-slate-950 via-[#0b1f4d] to-blue-700 p-10 text-white lg:flex">
            <div className="flex items-center gap-2.5 text-xl font-bold tracking-tight">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/25 ring-1 ring-white/20">
                ✓
              </span>
              <span>
                Proof<span className="text-blue-300">Pay</span>
              </span>
            </div>

            <div className="my-8">
              <p className="mb-3 text-xs font-semibold uppercase tracking-[0.16em] text-blue-200">
                FINAL STEP · WORKSPACE SETUP
              </p>
              <h1 className="text-[30px] font-bold leading-tight tracking-tight">
                Set up your business workspace.
              </h1>
              <p className="mt-4 text-sm leading-6 text-blue-100/85">
                Your identity is verified. Tell us about your business so we can configure your
                dedicated invoice, customer, and payment ledger.
              </p>

              <ul className="mt-6 space-y-3 text-sm text-blue-50/90">
                <li className="flex items-center gap-2.5">
                  <CheckCircle2 size={17} className="shrink-0 text-emerald-300" />
                  <span>Isolated business records and INR financial reporting</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <CheckCircle2 size={17} className="shrink-0 text-emerald-300" />
                  <span>Your business name appears automatically on customer invoices</span>
                </li>
              </ul>
            </div>

            <div className="flex items-center justify-between border-t border-white/10 pt-5 text-xs text-blue-100/80">
              <span>Authenticated via Clerk</span>
              <span className="inline-flex items-center gap-1.5 font-medium text-emerald-200">
                <ShieldCheck size={15} />
                Verified Session
              </span>
            </div>
          </section>

          <section className="p-6 sm:p-10 lg:p-12">
            <div className="mx-auto max-w-md">
              <div className="mb-7 flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-blue-600">
                    BUSINESS ONBOARDING
                  </p>
                  <h2 className="mt-1.5 text-[25px] font-bold tracking-tight text-slate-900">
                    Complete your workspace
                  </h2>
                  <p className="mt-1.5 text-sm text-slate-500">
                    Add your business details to launch your ProofPay dashboard.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleSwitchAccount}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
                  title="Sign out"
                >
                  <LogOut size={14} />
                  <span>Sign out</span>
                </button>
              </div>

              {error && (
                <div
                  role="alert"
                  className="mb-5 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700"
                >
                  <AlertCircle size={18} className="mt-0.5 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label
                    htmlFor="onboard-name"
                    className="mb-1.5 block text-sm font-medium text-slate-700"
                  >
                    Your full name
                  </label>
                  <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 focus-within:border-blue-600 focus-within:bg-white focus-within:ring-4 focus-within:ring-blue-500/10">
                    <UserRound size={18} className="shrink-0 text-slate-400" />
                    <input
                      id="onboard-name"
                      name="fullName"
                      type="text"
                      required
                      value={form.fullName}
                      onChange={update}
                      placeholder="Your full name"
                      className="w-full bg-transparent py-3 text-sm outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="onboard-business"
                    className="mb-1.5 block text-sm font-medium text-slate-700"
                  >
                    Business name <span className="text-red-500">*</span>
                  </label>
                  <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 focus-within:border-blue-600 focus-within:bg-white focus-within:ring-4 focus-within:ring-blue-500/10">
                    <Building2 size={18} className="shrink-0 text-slate-400" />
                    <input
                      id="onboard-business"
                      name="businessName"
                      type="text"
                      required
                      value={form.businessName}
                      onChange={update}
                      placeholder="e.g. Sharma Wholesale Traders"
                      className="w-full bg-transparent py-3 text-sm outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="onboard-type"
                    className="mb-1.5 block text-sm font-medium text-slate-700"
                  >
                    Business category
                  </label>
                  <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 focus-within:border-blue-600 focus-within:bg-white focus-within:ring-4 focus-within:ring-blue-500/10">
                    <Briefcase size={18} className="shrink-0 text-slate-400" />
                    <select
                      id="onboard-type"
                      name="businessType"
                      value={form.businessType}
                      onChange={update}
                      className="w-full bg-transparent py-3 text-sm outline-none"
                    >
                      {BUSINESS_TYPES.map((type) => (
                        <option key={type} value={type}>
                          {type}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="onboard-address"
                    className="mb-1.5 block text-sm font-medium text-slate-700"
                  >
                    Business city / address <span className="text-xs text-slate-400">(optional)</span>
                  </label>
                  <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 focus-within:border-blue-600 focus-within:bg-white focus-within:ring-4 focus-within:ring-blue-500/10">
                    <MapPin size={18} className="shrink-0 text-slate-400" />
                    <input
                      id="onboard-address"
                      name="businessAddress"
                      type="text"
                      value={form.businessAddress}
                      onChange={update}
                      placeholder="City or registered address"
                      className="w-full bg-transparent py-3 text-sm outline-none"
                    />
                  </div>
                </div>

                <button
                  disabled={loading}
                  type="submit"
                  className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3.5 text-sm font-semibold text-white shadow-md shadow-blue-600/20 transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {loading ? (
                    <>
                      <Loader2 size={17} className="animate-spin" />
                      <span>Setting up workspace…</span>
                    </>
                  ) : (
                    <>
                      <span>Launch ProofPay Workspace</span>
                      <ArrowRight size={17} />
                    </>
                  )}
                </button>
              </form>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
