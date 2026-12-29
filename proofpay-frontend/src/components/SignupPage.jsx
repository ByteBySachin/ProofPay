import { useEffect, useState } from "react";
import { Building2, UserRound, Mail, LockKeyhole, ArrowRight, AlertCircle, CheckCircle2, ShieldCheck } from "lucide-react";

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || "http://localhost:5001")
  .trim()
  .replace(/\/+$/, "")
  .replace(/\/api$/, "");

export default function SignupPage({ onNavigate, onSwitchPage }) {
  const [form, setForm] = useState({ name: "", email: "", password: "", businessName: "" });
  const [otp, setOtp] = useState("");
  const [step, setStep] = useState("details");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [resendSeconds, setResendSeconds] = useState(0);
  const [expiresSeconds, setExpiresSeconds] = useState(0);

  const update = (event) => setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  const normalizedEmail = form.email.trim().toLowerCase();

  useEffect(() => {
    if (step !== "otp" || resendSeconds <= 0) return undefined;
    const timer = window.setTimeout(() => setResendSeconds((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [step, resendSeconds]);

  useEffect(() => {
    if (step !== "otp" || expiresSeconds <= 0) return undefined;
    const timer = window.setTimeout(() => setExpiresSeconds((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [step, expiresSeconds]);

  async function handleRequestOtp(event) {
    event.preventDefault();
    setError("");
    setSuccess("");
    if (!form.name.trim() || !normalizedEmail || !form.password || !form.businessName.trim()) {
      return setError("Complete all fields to create your account.");
    }
    if (form.password.length < 8) {
      return setError("Use a password with at least 8 characters.");
    }

    setLoading(true);
    try {
      const response = await fetch(`${API_BASE_URL}/api/auth/signup`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.name.trim(),
          email: normalizedEmail,
          password: form.password,
          businessName: form.businessName.trim(),
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.success) {
        if (response.status === 429 && data.retryAfter) {
          setStep("otp");
          setResendSeconds(data.retryAfter);
        }
        throw new Error(data.message || "Unable to send verification code. Please try again.");
      }

      setStep("otp");
      setOtp("");
      setResendSeconds(data.resendAfter || 60);
      setExpiresSeconds(data.expiresIn || 300);
      setSuccess("A 6-digit verification code has been sent to your email.");
    } catch (err) {
      setError(err.message || "Unable to connect. Check that the backend is running.");
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyOtp(event) {
    event.preventDefault();
    setError("");
    setSuccess("");
    if (!/^\d{6}$/.test(otp)) {
      return setError("Enter the 6-digit verification code sent to your email.");
    }

    setLoading(true);
    try {
      const response = await fetch(`${API_BASE_URL}/api/auth/verify-otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: normalizedEmail, otp }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.success || !data.token) {
        throw new Error(data.message || "Verification failed. Please try again.");
      }

      // For local development. For production, prefer secure HttpOnly cookies.
      localStorage.removeItem("proofpay-profile");
      localStorage.setItem("proofpay_token", data.token);
      if (data.user) localStorage.setItem("proofpay_user", JSON.stringify(data.user));
      setSuccess("Email verified. Opening your workspace…");
      if (onNavigate) onNavigate("Dashboard");
      else window.location.assign("/?page=Dashboard");
    } catch (err) {
      setError(err.message || "Unable to verify your email.");
    } finally {
      setLoading(false);
    }
  }

  async function handleResendOtp() {
    setError("");
    setSuccess("");
    setLoading(true);
    try {
      const response = await fetch(`${API_BASE_URL}/api/auth/resend-otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: normalizedEmail }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.success) {
        if (response.status === 429 && data.retryAfter) {
          setResendSeconds(data.retryAfter);
        }
        throw new Error(data.message || "Unable to resend verification code.");
      }

      setOtp("");
      setResendSeconds(data.resendAfter || 60);
      setExpiresSeconds(data.expiresIn || 300);
      setSuccess("A new 6-digit verification code has been sent.");
    } catch (err) {
      setError(err.message || "Unable to resend verification code.");
    } finally {
      setLoading(false);
    }
  }

  const goToLogin = () => onSwitchPage ? onSwitchPage("Login") : window.location.assign("/?page=Login");
  const goHome = () => onNavigate ? onNavigate("Landing") : window.location.assign("/");

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-10 sm:px-6">
      <div className="mx-auto flex min-h-[80vh] w-full max-w-6xl items-center justify-center">
        <div className="grid w-full overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl md:grid-cols-2">
          <section className="hidden flex-col justify-between bg-gradient-to-br from-blue-700 via-blue-600 to-indigo-700 p-10 text-white md:flex">
            <button type="button" onClick={goHome} className="flex w-fit items-center gap-2 text-xl font-bold"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15">✓</span>ProofPay</button>
            <div><p className="mb-3 text-[12px] font-semibold uppercase tracking-widest text-blue-100">GET STARTED</p><h1 className="max-w-md text-[32px] font-bold leading-tight tracking-tight">A clearer way to run your business.</h1><p className="mt-5 max-w-md text-[15px] leading-7 text-blue-100">Create your workspace to organize customers, invoices, payments, and outstanding balances.</p></div>
            <p className="text-[13px] text-blue-100">One workspace for your business records.</p>
          </section>
          <section className="p-6 sm:p-10 lg:p-12">
            <button type="button" onClick={goHome} className="mb-8 flex items-center gap-2 text-lg font-bold text-slate-900 md:hidden"><span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-white">✓</span>ProofPay</button>
            <div className="mx-auto max-w-md">
              {step === "details" ? (
                <>
                  <div className="mb-7"><p className="text-[12px] font-semibold uppercase tracking-wider text-blue-600">CREATE YOUR WORKSPACE</p><h2 className="mt-2 text-[26px] font-bold tracking-tight text-slate-900">Create an account</h2><p className="mt-2 text-[14px] leading-relaxed text-slate-500">Enter your details. We’ll verify your email before creating your account.</p></div>
                  {error && <div role="alert" className="mb-5 flex gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"><AlertCircle size={18} className="mt-0.5 shrink-0" />{error}</div>}
                  {success && <div role="status" className="mb-5 flex gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700"><CheckCircle2 size={18} className="mt-0.5 shrink-0" />{success}</div>}
                  <form onSubmit={handleRequestOtp} className="space-y-4">
                    <div><label htmlFor="signup-name" className="mb-2 block text-sm font-medium text-slate-700">Your full name</label><div className="flex items-center gap-3 rounded-xl border border-slate-200 px-3 focus-within:border-blue-500 focus-within:ring-4 focus-within:ring-blue-100"><UserRound size={18} className="text-slate-400" /><input id="signup-name" name="name" type="text" autoComplete="name" required value={form.name} onChange={update} placeholder="Your name" className="w-full bg-transparent py-3 text-sm outline-none" /></div></div>
                    <div><label htmlFor="signup-business" className="mb-2 block text-sm font-medium text-slate-700">Business name</label><div className="flex items-center gap-3 rounded-xl border border-slate-200 px-3 focus-within:border-blue-500 focus-within:ring-4 focus-within:ring-blue-100"><Building2 size={18} className="text-slate-400" /><input id="signup-business" name="businessName" type="text" autoComplete="organization" required value={form.businessName} onChange={update} placeholder="Your business name" className="w-full bg-transparent py-3 text-sm outline-none" /></div></div>
                    <div><label htmlFor="signup-email" className="mb-2 block text-sm font-medium text-slate-700">Email address</label><div className="flex items-center gap-3 rounded-xl border border-slate-200 px-3 focus-within:border-blue-500 focus-within:ring-4 focus-within:ring-blue-100"><Mail size={18} className="text-slate-400" /><input id="signup-email" name="email" type="email" autoComplete="email" required value={form.email} onChange={update} placeholder="you@business.com" className="w-full bg-transparent py-3 text-sm outline-none" /></div></div>
                    <div><label htmlFor="signup-password" className="mb-2 block text-sm font-medium text-slate-700">Password</label><div className="flex items-center gap-3 rounded-xl border border-slate-200 px-3 focus-within:border-blue-500 focus-within:ring-4 focus-within:ring-blue-100"><LockKeyhole size={18} className="text-slate-400" /><input id="signup-password" name="password" type="password" autoComplete="new-password" minLength={8} required value={form.password} onChange={update} placeholder="At least 8 characters" className="w-full bg-transparent py-3 text-sm outline-none" /></div><p className="mt-1.5 text-[12px] text-slate-400">Use at least 8 characters.</p></div>
                    <button disabled={loading} type="submit" className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60">{loading ? "Sending code…" : "Continue with email"}{!loading && <ArrowRight size={17} />}</button>
                  </form>
                </>
              ) : (
                <>
                  <div className="mb-7 text-center"><div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-blue-600"><ShieldCheck size={28} /></div><p className="text-[12px] font-semibold uppercase tracking-wider text-blue-600">EMAIL VERIFICATION</p><h2 className="mt-2 text-[26px] font-bold tracking-tight text-slate-900">Check your inbox</h2><p className="mt-2 text-[14px] leading-relaxed text-slate-500">We sent a 6-digit verification code to <strong className="text-slate-700">{normalizedEmail}</strong>.</p></div>
                  {error && <div role="alert" className="mb-5 flex gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"><AlertCircle size={18} className="mt-0.5 shrink-0" />{error}</div>}
                  {success && <div role="status" className="mb-5 flex gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700"><CheckCircle2 size={18} className="mt-0.5 shrink-0" />{success}</div>}
                  <form onSubmit={handleVerifyOtp} className="space-y-5">
                    <div><label htmlFor="signup-otp" className="mb-2 block text-sm font-medium text-slate-700">6-digit verification code</label><input id="signup-otp" name="otp" type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={6} required value={otp} onChange={(event) => setOtp(event.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="000000" className="w-full rounded-xl border border-slate-200 px-4 py-4 text-center text-2xl font-bold tracking-[0.5em] text-slate-900 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100" /></div>
                    <p className="text-center text-xs text-slate-500">{expiresSeconds > 0 ? `Code expires in ${Math.floor(expiresSeconds / 60)}:${String(expiresSeconds % 60).padStart(2, "0")}` : "Code has expired. Request a new one below."}</p>
                    <button disabled={loading || otp.length !== 6} type="submit" className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60">{loading ? "Verifying…" : "Verify email and create account"}{!loading && <CheckCircle2 size={17} />}</button>
                  </form>
                  <div className="mt-5 flex items-center justify-between text-sm"><button type="button" disabled={loading || resendSeconds > 0} onClick={handleResendOtp} className="font-semibold text-blue-600 hover:text-blue-700 disabled:cursor-not-allowed disabled:text-slate-400">{resendSeconds > 0 ? `Resend code in ${resendSeconds}s` : "Resend code"}</button><button type="button" onClick={() => { setStep("details"); setOtp(""); setError(""); setSuccess(""); }} className="font-medium text-slate-500 hover:text-slate-700">Change details</button></div>
                </>
              )}
              <p className="mt-6 text-center text-sm text-slate-500">Already have an account? <button type="button" onClick={goToLogin} className="font-semibold text-blue-600 hover:text-blue-700">Sign in</button></p>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
