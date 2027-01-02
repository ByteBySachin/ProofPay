import { useState } from "react";
import {
  LockKeyhole,
  Mail,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff,
  ShieldCheck,
  ReceiptText,
  Wallet,
  TrendingUp,
  Loader2,
  Info,
} from "lucide-react";

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || "http://localhost:5001")
  .trim()
  .replace(/\/+$/, "")
  .replace(/\/api$/, "");

const productBenefits = [
  "Track customer invoices, due dates, and balances in real time",
  "Reconcile full or partial payments with clear audit trails",
  "Keep delivery proofs and billing records linked in one place",
];

function BrandMark() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5" aria-hidden="true">
      <path
        d="M5 12.5 9.2 16.5 19 7"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M12 3.5h6.5A2.5 2.5 0 0 1 21 6v12a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 18V6a2.5 2.5 0 0 1 2.5-2.5H12Z"
        stroke="currentColor"
        strokeWidth="1.4"
        opacity=".72"
      />
    </svg>
  );
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-[18px] w-[18px] shrink-0" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29a7.18 7.18 0 0 1 0-4.58V6.62H1.29a12 12 0 0 0 0 10.76l3.98-3.09Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96Z"
      />
    </svg>
  );
}

export default function LoginPage({ onNavigate, onSwitchPage }) {
  const [form, setForm] = useState({ email: "", password: "" });
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [infoNote, setInfoNote] = useState("");

  const update = (event) => {
    setInfoNote("");
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  };

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setSuccess("");
    setInfoNote("");

    if (!form.email.trim() || !form.password) {
      return setError("Enter your email and password.");
    }

    setLoading(true);
    try {
      const response = await fetch(`${API_BASE_URL}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: form.email.trim().toLowerCase(),
          password: form.password,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.success || !data.token) {
        throw new Error(data.message || "Login failed. Check your details and try again.");
      }

      // For local development. For production, prefer secure HttpOnly cookies.
      localStorage.removeItem("proofpay-profile");
      localStorage.setItem("proofpay_token", data.token);
      if (data.user) localStorage.setItem("proofpay_user", JSON.stringify(data.user));
      setSuccess("Login successful. Opening your workspace…");
      if (onNavigate) onNavigate("Dashboard");
      else window.location.assign("/?page=Dashboard");
    } catch (err) {
      setError(err.message || "Unable to connect. Check that the backend is running.");
    } finally {
      setLoading(false);
    }
  }

  function handleGoogleAuth() {
    setError("");
    setSuccess("");
    const googleAuthUrl = import.meta.env.VITE_GOOGLE_AUTH_URL;
    if (googleAuthUrl) {
      window.location.assign(googleAuthUrl);
      return;
    }
    setInfoNote(
      "Google sign-in is not configured for this workspace yet. Please sign in using your email and password."
    );
  }

  const goToSignup = () =>
    onSwitchPage ? onSwitchPage("Signup") : window.location.assign("/?page=Signup");
  const goHome = () => (onNavigate ? onNavigate("Landing") : window.location.assign("/"));

  return (
    <main className="min-h-screen bg-gradient-to-br from-slate-100 via-slate-50 to-blue-50/60 px-4 py-6 sm:px-6 sm:py-10 lg:py-12">
      <div className="mx-auto flex min-h-[calc(100vh-3rem)] w-full max-w-[1140px] items-center justify-center sm:min-h-[calc(100vh-5rem)]">
        <div className="grid w-full overflow-hidden rounded-[28px] border border-slate-200/90 bg-white shadow-[0_24px_70px_-20px_rgba(15,23,42,0.16)] lg:grid-cols-[1.06fr_0.94fr]">
          {/* Left Column: Dark Navy / Royal Blue Fintech Showcase */}
          <section className="relative hidden flex-col justify-between overflow-hidden bg-gradient-to-br from-slate-950 via-[#0b1f4d] to-blue-700 p-10 text-white lg:flex xl:p-12">
            {/* Ambient decorative radial glows */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -left-20 -top-20 h-72 w-72 rounded-full bg-blue-500/20 blur-3xl"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-24 -right-16 h-80 w-80 rounded-full bg-indigo-400/25 blur-3xl"
            />

            {/* Top Branding */}
            <div className="relative z-10 flex items-center justify-between">
              <button
                type="button"
                onClick={goHome}
                className="group inline-flex items-center gap-2.5 text-left transition opacity-95 hover:opacity-100"
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/25 text-white ring-1 ring-white/20 backdrop-blur-xs transition group-hover:bg-blue-500/35">
                  <BrandMark />
                </span>
                <span className="text-[21px] font-bold tracking-tight text-white">
                  Proof<span className="text-blue-300">Pay</span>
                </span>
              </button>

              <span className="rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-semibold tracking-wider text-blue-100 uppercase backdrop-blur-xs">
                B2B Billing Suite
              </span>
            </div>

            {/* Headline, Product Benefits & Invoice/Payment Illustrations */}
            <div className="relative z-10 my-8">
              <p className="mb-3 inline-flex items-center gap-2 text-[12px] font-semibold tracking-[0.16em] text-blue-200 uppercase">
                <span className="h-1.5 w-1.5 rounded-full bg-blue-400" />
                Welcome back
              </p>

              <h1 className="max-w-md text-[32px] font-bold leading-[1.18] tracking-tight text-white xl:text-[36px]">
                Know what’s paid. Know what’s next.
              </h1>

              <p className="mt-4 max-w-md text-[15px] leading-relaxed text-blue-100/85">
                Bring customer records, invoices, payments, and outstanding balances into one clear,
                dependable workspace.
              </p>

              {/* Product Benefits */}
              <ul className="mt-6 space-y-2.5">
                {productBenefits.map((benefit) => (
                  <li
                    key={benefit}
                    className="flex items-start gap-2.5 text-[13.5px] leading-5 text-blue-50/90"
                  >
                    <CheckCircle2
                      size={17}
                      className="mt-0.5 shrink-0 text-emerald-300"
                    />
                    <span>{benefit}</span>
                  </li>
                ))}
              </ul>

              {/* Invoice & Payment Visual Illustration Stack */}
              <div
                aria-hidden="true"
                className="mt-8 space-y-3 rounded-2xl border border-white/15 bg-white/[0.08] p-4 shadow-xl backdrop-blur-md"
              >
                {/* Illustrated Invoice Card */}
                <div className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-slate-950/45 px-4 py-3 transition duration-300 hover:border-white/20">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-500/25 text-blue-200">
                      <ReceiptText size={18} />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-semibold text-white">
                        Gupta Retailers · INV-2026-018
                      </p>
                      <p className="text-[11px] text-blue-200/75">
                        Settled via UPI · Receipt attached
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-sm font-bold text-white tabular-nums">₹48,500</p>
                    <span className="mt-0.5 inline-flex items-center gap-1 rounded-full bg-emerald-400/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-200">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-300" />
                      Paid
                    </span>
                  </div>
                </div>

                {/* Illustrated Payment & Collection Progress Row */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl border border-white/10 bg-white/[0.06] p-3">
                    <div className="flex items-center gap-2 text-[11px] font-medium text-blue-200">
                      <Wallet size={14} className="text-blue-300" />
                      <span>Collected this month</span>
                    </div>
                    <p className="mt-1.5 text-base font-bold text-white tabular-nums">
                      ₹3,42,000
                    </p>
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                      <div className="h-full w-4/5 rounded-full bg-gradient-to-r from-blue-400 to-emerald-300" />
                    </div>
                  </div>

                  <div className="rounded-xl border border-white/10 bg-white/[0.06] p-3">
                    <div className="flex items-center gap-2 text-[11px] font-medium text-blue-200">
                      <TrendingUp size={14} className="text-emerald-300" />
                      <span>Next due follow-up</span>
                    </div>
                    <p className="mt-1.5 text-base font-bold text-white tabular-nums">
                      ₹20,000
                    </p>
                    <p className="mt-1 truncate text-[11px] text-blue-200/80">
                      Sharma Traders · Due in 2d
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Bottom Assurance */}
            <div className="relative z-10 flex items-center justify-between border-t border-white/10 pt-5 text-[12.5px] text-blue-100/80">
              <span>A clearer way to manage your business.</span>
              <span className="inline-flex items-center gap-1.5 font-medium text-blue-200">
                <ShieldCheck size={15} className="text-emerald-300" />
                Verified Workspace
              </span>
            </div>
          </section>

          {/* Right Column: Clean White Login Form */}
          <section className="flex flex-col justify-center bg-white p-6 sm:p-10 lg:p-12">
            {/* Mobile & Tablet Top Brand Banner */}
            <div className="mb-7 flex items-center justify-between rounded-2xl bg-gradient-to-r from-slate-950 via-[#0d2459] to-blue-700 px-4 py-3.5 text-white shadow-sm lg:hidden">
              <button
                type="button"
                onClick={goHome}
                className="inline-flex items-center gap-2.5 text-left"
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/15 text-white ring-1 ring-white/20">
                  <BrandMark />
                </span>
                <span className="text-lg font-bold tracking-tight">
                  Proof<span className="text-blue-300">Pay</span>
                </span>
              </button>
              <span className="text-[11px] font-medium text-blue-100">
                Know what’s paid.
              </span>
            </div>

            <div className="mx-auto w-full max-w-[420px]">
              {/* Form Header */}
              <div className="mb-7">
                <p className="text-[12px] font-semibold tracking-wider text-blue-600 uppercase">
                  Your Workspace
                </p>
                <h2 className="mt-1.5 text-[26px] font-bold tracking-tight text-slate-900 sm:text-[28px]">
                  Sign in to ProofPay
                </h2>
                <p className="mt-1.5 text-[14px] leading-relaxed text-slate-500">
                  Enter your account details to continue to your dashboard.
                </p>
              </div>

              {/* Status Alerts */}
              {error && (
                <div
                  role="alert"
                  className="mb-5 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50/90 p-3.5 text-sm text-red-700"
                >
                  <AlertCircle size={18} className="mt-0.5 shrink-0 text-red-600" />
                  <span>{error}</span>
                </div>
              )}

              {success && (
                <div
                  role="status"
                  className="mb-5 flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/90 p-3.5 text-sm text-emerald-700"
                >
                  <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-emerald-600" />
                  <span>{success}</span>
                </div>
              )}

              {infoNote && (
                <div
                  role="status"
                  className="mb-5 flex items-start gap-2.5 rounded-xl border border-blue-200 bg-blue-50/80 p-3.5 text-[13px] leading-5 text-blue-800"
                >
                  <Info size={17} className="mt-0.5 shrink-0 text-blue-600" />
                  <span>{infoNote}</span>
                </div>
              )}

              {/* Email & Password Form */}
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label
                    htmlFor="login-email"
                    className="mb-1.5 block text-[13.5px] font-medium text-slate-700"
                  >
                    Email address
                  </label>
                  <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 transition duration-200 focus-within:border-blue-600 focus-within:bg-white focus-within:ring-4 focus-within:ring-blue-500/10 hover:border-slate-300">
                    <Mail size={18} className="shrink-0 text-slate-400" />
                    <input
                      id="login-email"
                      name="email"
                      type="email"
                      autoComplete="email"
                      required
                      value={form.email}
                      onChange={update}
                      placeholder="you@business.com"
                      className="w-full bg-transparent py-3.5 text-sm text-slate-900 placeholder:text-slate-400 outline-none"
                    />
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label
                      htmlFor="login-password"
                      className="block text-[13.5px] font-medium text-slate-700"
                    >
                      Password
                    </label>
                  </div>
                  <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 transition duration-200 focus-within:border-blue-600 focus-within:bg-white focus-within:ring-4 focus-within:ring-blue-500/10 hover:border-slate-300">
                    <LockKeyhole size={18} className="shrink-0 text-slate-400" />
                    <input
                      id="login-password"
                      name="password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="current-password"
                      required
                      value={form.password}
                      onChange={update}
                      placeholder="Enter your password"
                      className="w-full bg-transparent py-3.5 text-sm text-slate-900 placeholder:text-slate-400 outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((visible) => !visible)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      aria-pressed={showPassword}
                      className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
                    >
                      {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                </div>

                <button
                  disabled={loading}
                  type="submit"
                  className="group mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3.5 text-sm font-semibold text-white shadow-md shadow-blue-600/20 transition-all duration-200 hover:-translate-y-0.5 hover:bg-blue-700 hover:shadow-lg hover:shadow-blue-600/25 active:translate-y-0 disabled:pointer-events-none disabled:opacity-60"
                >
                  {loading ? (
                    <>
                      <Loader2 size={17} className="animate-spin" />
                      <span>Signing in…</span>
                    </>
                  ) : (
                    <>
                      <span>Sign in</span>
                      <ArrowRight
                        size={17}
                        className="transition-transform duration-200 group-hover:translate-x-0.5"
                      />
                    </>
                  )}
                </button>
              </form>

              {/* Divider */}
              <div className="my-5 flex items-center gap-3">
                <div className="h-px flex-1 bg-slate-200" />
                <span className="text-xs font-medium text-slate-400">or continue with</span>
                <div className="h-px flex-1 bg-slate-200" />
              </div>

              {/* Google Authentication Option */}
              <button
                type="button"
                disabled={loading}
                onClick={handleGoogleAuth}
                className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 shadow-2xs transition duration-200 hover:border-slate-300 hover:bg-slate-50 active:bg-slate-100/70 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <GoogleIcon />
                <span>Continue with Google</span>
              </button>

              {/* Create Account Link */}
              <p className="mt-6 text-center text-sm text-slate-500">
                New to ProofPay?{" "}
                <button
                  type="button"
                  onClick={goToSignup}
                  className="font-semibold text-blue-600 transition hover:text-blue-700 hover:underline"
                >
                  Create an account
                </button>
              </p>

              {/* Security Footer */}
              <div className="mt-7 flex items-center justify-center gap-2 rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5 text-center text-[12px] leading-5 text-slate-500">
                <ShieldCheck size={15} className="shrink-0 text-blue-600" />
                <span>
                  Protected with encrypted sessions &amp; verified email authentication.
                </span>
              </div>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
