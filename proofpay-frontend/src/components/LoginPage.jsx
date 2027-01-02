import { useEffect, useState } from "react";
import { useAuth, useSignIn } from "@clerk/react";
import {
  Mail,
  Phone,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
  ReceiptText,
  Wallet,
  TrendingUp,
  Loader2,
} from "lucide-react";
import { useProfile } from "../context/ProfileContext";

const COUNTRY_CODES = [
  { code: "+91", label: "IN +91" },
  { code: "+1", label: "US +1" },
  { code: "+44", label: "UK +44" },
  { code: "+971", label: "AE +971" },
  { code: "+65", label: "SG +65" },
  { code: "+61", label: "AU +61" },
];

const productBenefits = [
  "Track customer invoices, due dates, and balances in real time",
  "Reconcile full or partial payments with clear audit trails",
  "Keep delivery proofs and billing records linked in one place",
];

function normalizeE164Phone(rawInput, defaultDialCode = "+91") {
  const trimmed = String(rawInput || "").trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("+")) {
    return `+${trimmed.slice(1).replace(/\D/g, "")}`;
  }
  const digits = trimmed.replace(/\D/g, "").replace(/^0+/, "");
  return digits ? `${defaultDialCode}${digits}` : "";
}

function formatClerkError(err, fallbackMessage) {
  if (!err) return fallbackMessage;
  const firstItem = Array.isArray(err.errors) ? err.errors[0] : null;
  const code = firstItem?.code || err.code || "";
  if (code === "form_code_incorrect") {
    return "Incorrect verification code. Check the 6-digit code and try again.";
  }
  if (code === "verification_expired") {
    return "This verification code has expired. Click Resend code for a fresh code.";
  }
  if (code === "form_identifier_not_found") {
    return "No ProofPay account was found for these details. Please create an account first.";
  }
  if (code === "too_many_requests") {
    return "Too many requests. Please wait a moment and try again.";
  }
  return (
    firstItem?.longMessage ||
    firstItem?.message ||
    err.longMessage ||
    err.message ||
    fallbackMessage
  );
}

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
  const { isLoaded: isAuthLoaded, isSignedIn } = useAuth();
  const { signIn, fetchStatus } = useSignIn();
  const { syncProfile } = useProfile();

  const [authMethod, setAuthMethod] = useState("email"); // 'email' | 'phone'
  const [step, setStep] = useState("identifier"); // 'identifier' | 'otp'
  const [email, setEmail] = useState("");
  const [dialCode, setDialCode] = useState("+91");
  const [phoneInput, setPhoneInput] = useState("");
  const [otp, setOtp] = useState("");
  const [targetLabel, setTargetLabel] = useState("");
  const [resendSeconds, setResendSeconds] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loading = submitting || fetchStatus === "fetching";

  useEffect(() => {
    if (isAuthLoaded && isSignedIn) {
      if (onNavigate) onNavigate("Dashboard");
      else window.location.assign("/?page=Dashboard");
    }
  }, [isAuthLoaded, isSignedIn, onNavigate]);

  useEffect(() => {
    if (step !== "otp" || resendSeconds <= 0) return undefined;
    const timer = window.setTimeout(
      () => setResendSeconds((value) => Math.max(0, value - 1)),
      1000
    );
    return () => window.clearTimeout(timer);
  }, [step, resendSeconds]);

  function switchMethod(nextMethod) {
    if (nextMethod === authMethod) return;
    setAuthMethod(nextMethod);
    setStep("identifier");
    setOtp("");
    setError("");
    setSuccess("");
    if (signIn) {
      void signIn.reset();
    }
  }

  async function handleRequestOtp(event) {
    event.preventDefault();
    setError("");
    setSuccess("");

    if (!signIn) {
      setError("Authentication service is initializing. Please try again in a moment.");
      return;
    }

    setSubmitting(true);
    try {
      await signIn.reset();

      if (authMethod === "email") {
        const normalizedEmail = email.trim().toLowerCase();
        if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
          setError("Enter a valid business email address.");
          return;
        }

        const { error: sendError } = await signIn.emailCode.sendCode({
          emailAddress: normalizedEmail,
        });
        if (sendError) {
          setError(formatClerkError(sendError, "Unable to send email verification code."));
          return;
        }

        setTargetLabel(normalizedEmail);
        setStep("otp");
        setOtp("");
        setResendSeconds(60);
        setSuccess("A 6-digit verification code has been sent to your email.");
      } else {
        const normalizedPhone = normalizeE164Phone(phoneInput, dialCode);
        if (!/^\+[1-9]\d{7,14}$/.test(normalizedPhone)) {
          setError("Enter a valid mobile number (e.g. 9876543210 or +14155550100).");
          return;
        }

        const { error: sendError } = await signIn.phoneCode.sendCode({
          phoneNumber: normalizedPhone,
        });
        if (sendError) {
          setError(formatClerkError(sendError, "Unable to send SMS verification code."));
          return;
        }

        setTargetLabel(normalizedPhone);
        setStep("otp");
        setOtp("");
        setResendSeconds(60);
        setSuccess("A 6-digit SMS verification code has been sent to your phone.");
      }
    } catch (err) {
      setError(formatClerkError(err, "Unable to start sign-in. Please try again."));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleVerifyOtp(event) {
    event.preventDefault();
    setError("");
    setSuccess("");

    if (!/^\d{6}$/.test(otp)) {
      setError("Enter the 6-digit verification code.");
      return;
    }
    if (!signIn) {
      setError("Authentication session unavailable. Please try again.");
      return;
    }

    setSubmitting(true);
    try {
      const verifyResult =
        authMethod === "email"
          ? await signIn.emailCode.verifyCode({ code: otp })
          : await signIn.phoneCode.verifyCode({ code: otp });

      if (verifyResult.error) {
        setError(formatClerkError(verifyResult.error, "Invalid or expired verification code."));
        return;
      }

      if (signIn.status !== "complete") {
        setError(
          `Additional verification is required (${signIn.status}). Please complete account setup or contact support.`
        );
        return;
      }

      const { error: finalizeError } = await signIn.finalize();
      if (finalizeError) {
        setError(formatClerkError(finalizeError, "Unable to activate your session."));
        return;
      }

      setSuccess("Verified! Opening your ProofPay workspace…");
      await syncProfile();

      if (onNavigate) onNavigate("Dashboard");
      else window.location.assign("/?page=Dashboard");
    } catch (err) {
      setError(formatClerkError(err, "Verification failed. Please try again."));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResendOtp() {
    if (!signIn || resendSeconds > 0) return;
    setError("");
    setSuccess("");
    setSubmitting(true);

    try {
      const resendResult =
        authMethod === "email"
          ? await signIn.emailCode.sendCode({ emailAddress: targetLabel })
          : await signIn.phoneCode.sendCode({ phoneNumber: targetLabel });

      if (resendResult.error) {
        setError(formatClerkError(resendResult.error, "Unable to resend verification code."));
        return;
      }

      setOtp("");
      setResendSeconds(60);
      setSuccess("A fresh 6-digit verification code has been sent.");
    } catch (err) {
      setError(formatClerkError(err, "Unable to resend verification code."));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleGoogleAuth() {
    setError("");
    setSuccess("");

    if (!signIn) {
      setError("Authentication service is still loading. Please try again.");
      return;
    }

    setGoogleLoading(true);
    try {
      const origin = window.location.origin;
      const { error: ssoError } = await signIn.sso({
        strategy: "oauth_google",
        redirectUrl: `${origin}/?page=Dashboard`,
        redirectCallbackUrl: `${origin}/?sso-callback=1`,
      });
      if (ssoError) {
        setError(formatClerkError(ssoError, "Unable to start Google sign-in."));
        setGoogleLoading(false);
      }
    } catch (err) {
      setError(formatClerkError(err, "Unable to connect to Google sign-in."));
      setGoogleLoading(false);
    }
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
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -left-20 -top-20 h-72 w-72 rounded-full bg-blue-500/20 blur-3xl"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-24 -right-16 h-80 w-80 rounded-full bg-indigo-400/25 blur-3xl"
            />

            <div className="relative z-10 flex items-center justify-between">
              <button
                type="button"
                onClick={goHome}
                className="group inline-flex items-center gap-2.5 text-left opacity-95 transition hover:opacity-100"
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

              <ul className="mt-6 space-y-2.5">
                {productBenefits.map((benefit) => (
                  <li
                    key={benefit}
                    className="flex items-start gap-2.5 text-[13.5px] leading-5 text-blue-50/90"
                  >
                    <CheckCircle2 size={17} className="mt-0.5 shrink-0 text-emerald-300" />
                    <span>{benefit}</span>
                  </li>
                ))}
              </ul>

              <div
                aria-hidden="true"
                className="mt-8 space-y-3 rounded-2xl border border-white/15 bg-white/[0.08] p-4 shadow-xl backdrop-blur-md"
              >
                <div className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-slate-950/45 px-4 py-3 transition duration-300 hover:border-white/20">
                  <div className="flex min-w-0 items-center gap-3">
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
                  <div className="shrink-0 text-right">
                    <p className="text-sm font-bold text-white tabular-nums">₹48,500</p>
                    <span className="mt-0.5 inline-flex items-center gap-1 rounded-full bg-emerald-400/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-200">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-300" />
                      Paid
                    </span>
                  </div>
                </div>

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
                    <p className="mt-1.5 text-base font-bold text-white tabular-nums">₹20,000</p>
                    <p className="mt-1 truncate text-[11px] text-blue-200/80">
                      Sharma Traders · Due in 2d
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="relative z-10 flex items-center justify-between border-t border-white/10 pt-5 text-[12.5px] text-blue-100/80">
              <span>A clearer way to manage your business.</span>
              <span className="inline-flex items-center gap-1.5 font-medium text-blue-200">
                <ShieldCheck size={15} className="text-emerald-300" />
                Verified Workspace
              </span>
            </div>
          </section>

          {/* Right Column: Clean White Clerk Passwordless & OAuth Sign-In */}
          <section className="flex flex-col justify-center bg-white p-6 sm:p-10 lg:p-12">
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
              <span className="text-[11px] font-medium text-blue-100">Know what’s paid.</span>
            </div>

            <div className="mx-auto w-full max-w-[420px]">
              {step === "identifier" ? (
                <>
                  <div className="mb-6">
                    <p className="text-[12px] font-semibold tracking-wider text-blue-600 uppercase">
                      Your Workspace
                    </p>
                    <h2 className="mt-1.5 text-[26px] font-bold tracking-tight text-slate-900 sm:text-[28px]">
                      Sign in to ProofPay
                    </h2>
                    <p className="mt-1.5 text-[14px] leading-relaxed text-slate-500">
                      Sign in securely with a one-time verification code or Google.
                    </p>
                  </div>

                  {/* Email OTP / Phone OTP Switcher */}
                  <div
                    role="tablist"
                    aria-label="Sign in verification method"
                    className="mb-5 grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={authMethod === "email"}
                      onClick={() => switchMethod("email")}
                      className={`flex items-center justify-center gap-2 rounded-lg py-2.5 text-xs font-semibold transition ${
                        authMethod === "email"
                          ? "bg-white text-blue-700 shadow-xs"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      <Mail size={15} />
                      <span>Email OTP</span>
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={authMethod === "phone"}
                      onClick={() => switchMethod("phone")}
                      className={`flex items-center justify-center gap-2 rounded-lg py-2.5 text-xs font-semibold transition ${
                        authMethod === "phone"
                          ? "bg-white text-blue-700 shadow-xs"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      <Phone size={15} />
                      <span>Phone SMS OTP</span>
                    </button>
                  </div>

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

                  <form onSubmit={handleRequestOtp} className="space-y-4">
                    {authMethod === "email" ? (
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
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="you@business.com"
                            className="w-full bg-transparent py-3.5 text-sm text-slate-900 placeholder:text-slate-400 outline-none"
                          />
                        </div>
                      </div>
                    ) : (
                      <div>
                        <label
                          htmlFor="login-phone"
                          className="mb-1.5 block text-[13.5px] font-medium text-slate-700"
                        >
                          Mobile phone number
                        </label>
                        <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/50 px-3 transition duration-200 focus-within:border-blue-600 focus-within:bg-white focus-within:ring-4 focus-within:ring-blue-500/10 hover:border-slate-300">
                          <select
                            aria-label="Country code"
                            value={dialCode}
                            onChange={(e) => setDialCode(e.target.value)}
                            className="border-r border-slate-200 bg-transparent py-3.5 pr-2 text-xs font-semibold text-slate-700 outline-none"
                          >
                            {COUNTRY_CODES.map((c) => (
                              <option key={c.code} value={c.code}>
                                {c.label}
                              </option>
                            ))}
                          </select>
                          <Phone size={16} className="shrink-0 text-slate-400" />
                          <input
                            id="login-phone"
                            name="phone"
                            type="tel"
                            autoComplete="tel"
                            required
                            value={phoneInput}
                            onChange={(e) => setPhoneInput(e.target.value)}
                            placeholder="98765 43210"
                            className="w-full bg-transparent py-3.5 text-sm text-slate-900 placeholder:text-slate-400 outline-none"
                          />
                        </div>
                        <p className="mt-1.5 text-xs text-slate-400">
                          We’ll send a 6-digit SMS verification code.
                        </p>
                      </div>
                    )}

                    <div id="clerk-captcha" />

                    <button
                      disabled={loading || googleLoading || !isAuthLoaded}
                      type="submit"
                      className="group mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3.5 text-sm font-semibold text-white shadow-md shadow-blue-600/20 transition-all duration-200 hover:-translate-y-0.5 hover:bg-blue-700 hover:shadow-lg hover:shadow-blue-600/25 active:translate-y-0 disabled:pointer-events-none disabled:opacity-60"
                    >
                      {loading ? (
                        <>
                          <Loader2 size={17} className="animate-spin" />
                          <span>Sending verification code…</span>
                        </>
                      ) : (
                        <>
                          <span>
                            {authMethod === "email" ? "Send email OTP" : "Send SMS OTP"}
                          </span>
                          <ArrowRight
                            size={17}
                            className="transition-transform duration-200 group-hover:translate-x-0.5"
                          />
                        </>
                      )}
                    </button>
                  </form>

                  <div className="my-5 flex items-center gap-3">
                    <div className="h-px flex-1 bg-slate-200" />
                    <span className="text-xs font-medium text-slate-400">or continue with</span>
                    <div className="h-px flex-1 bg-slate-200" />
                  </div>

                  <button
                    type="button"
                    disabled={loading || googleLoading || !isAuthLoaded}
                    onClick={handleGoogleAuth}
                    className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 shadow-2xs transition duration-200 hover:border-slate-300 hover:bg-slate-50 active:bg-slate-100/70 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {googleLoading ? (
                      <Loader2 size={17} className="animate-spin text-blue-600" />
                    ) : (
                      <GoogleIcon />
                    )}
                    <span>{googleLoading ? "Connecting to Google…" : "Continue with Google"}</span>
                  </button>
                </>
              ) : (
                <>
                  <div className="mb-7 text-center">
                    <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
                      <ShieldCheck size={28} />
                    </div>
                    <p className="text-[12px] font-semibold tracking-wider text-blue-600 uppercase">
                      {authMethod === "email" ? "Email Verification" : "Phone SMS Verification"}
                    </p>
                    <h2 className="mt-2 text-[26px] font-bold tracking-tight text-slate-900">
                      Enter verification code
                    </h2>
                    <p className="mt-2 text-[14px] leading-relaxed text-slate-500">
                      We sent a 6-digit code to{" "}
                      <strong className="text-slate-800">{targetLabel}</strong>.
                    </p>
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

                  {success && (
                    <div
                      role="status"
                      className="mb-5 flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-700"
                    >
                      <CheckCircle2 size={18} className="mt-0.5 shrink-0" />
                      <span>{success}</span>
                    </div>
                  )}

                  <form onSubmit={handleVerifyOtp} className="space-y-5">
                    <div>
                      <label
                        htmlFor="login-otp"
                        className="mb-2 block text-sm font-medium text-slate-700"
                      >
                        6-digit verification code
                      </label>
                      <input
                        id="login-otp"
                        name="otp"
                        type="text"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        maxLength={6}
                        required
                        value={otp}
                        onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                        placeholder="000000"
                        className="w-full rounded-xl border border-slate-200 px-4 py-4 text-center text-2xl font-bold tracking-[0.5em] text-slate-900 outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-100"
                      />
                    </div>

                    <button
                      disabled={loading || otp.length !== 6}
                      type="submit"
                      className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3.5 text-sm font-semibold text-white shadow-md shadow-blue-600/20 transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {loading ? (
                        <>
                          <Loader2 size={17} className="animate-spin" />
                          <span>Verifying…</span>
                        </>
                      ) : (
                        <>
                          <span>Verify &amp; Sign in</span>
                          <CheckCircle2 size={17} />
                        </>
                      )}
                    </button>
                  </form>

                  <div className="mt-5 flex items-center justify-between text-sm">
                    <button
                      type="button"
                      disabled={loading || resendSeconds > 0}
                      onClick={handleResendOtp}
                      className="font-semibold text-blue-600 hover:text-blue-700 disabled:cursor-not-allowed disabled:text-slate-400"
                    >
                      {resendSeconds > 0 ? `Resend code in ${resendSeconds}s` : "Resend code"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (signIn) void signIn.reset();
                        setStep("identifier");
                        setOtp("");
                        setError("");
                        setSuccess("");
                      }}
                      className="font-medium text-slate-500 hover:text-slate-700"
                    >
                      {authMethod === "email" ? "Change email" : "Change phone"}
                    </button>
                  </div>
                </>
              )}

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

              <div className="mt-7 flex items-center justify-center gap-2 rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5 text-center text-[12px] leading-5 text-slate-500">
                <ShieldCheck size={15} className="shrink-0 text-blue-600" />
                <span>
                  Protected by Clerk session verification &amp; multi-channel OTP security.
                </span>
              </div>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
