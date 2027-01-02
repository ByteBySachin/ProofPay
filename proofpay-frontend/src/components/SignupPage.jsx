import { useEffect, useState } from "react";
import { useAuth, useSignUp } from "@clerk/react";
import {
  Building2,
  UserRound,
  Mail,
  Phone,
  LockKeyhole,
  ArrowRight,
  AlertCircle,
  CheckCircle2,
  ShieldCheck,
  Loader2,
} from "lucide-react";
import { savePendingOnboarding, useProfile } from "../context/ProfileContext";

const COUNTRY_CODES = [
  { code: "+91", label: "IN +91" },
  { code: "+1", label: "US +1" },
  { code: "+44", label: "UK +44" },
  { code: "+971", label: "AE +971" },
  { code: "+65", label: "SG +65" },
  { code: "+61", label: "AU +61" },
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

function splitFullName(fullName) {
  const parts = String(fullName || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return { firstName: "", lastName: "" };
  if (parts.length === 1) return { firstName: parts[0], lastName: "" };
  return { firstName: parts[0], lastName: parts.slice(1).join(" ") };
}

function formatClerkError(err, fallbackMessage) {
  if (!err) return fallbackMessage;
  const firstItem = Array.isArray(err.errors) ? err.errors[0] : null;
  const code = firstItem?.code || err.code || "";
  if (code === "form_code_incorrect") {
    return "Incorrect verification code. Check the 6-digit code and try again.";
  }
  if (code === "verification_expired") {
    return "This verification code has expired. Click Resend code for a new one.";
  }
  if (code === "form_identifier_exists") {
    return "An account already exists with this email or phone number. Please sign in instead.";
  }
  if (code === "too_many_requests") {
    return "Too many attempts. Please wait a moment before trying again.";
  }
  return (
    firstItem?.longMessage ||
    firstItem?.message ||
    err.longMessage ||
    err.message ||
    fallbackMessage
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

export default function SignupPage({ onNavigate, onSwitchPage }) {
  const { isLoaded: isAuthLoaded, isSignedIn } = useAuth();
  const { signUp, fetchStatus } = useSignUp();
  const { syncProfile } = useProfile();

  const [authMethod, setAuthMethod] = useState("email"); // 'email' | 'phone'
  const [step, setStep] = useState("details"); // 'details' | 'otp' | 'password_requirement'
  const [form, setForm] = useState({
    name: "",
    businessName: "",
    email: "",
    phone: "",
    requiredPassword: "",
  });
  const [dialCode, setDialCode] = useState("+91");
  const [otp, setOtp] = useState("");
  const [targetLabel, setTargetLabel] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [resendSeconds, setResendSeconds] = useState(0);
  const [expiresSeconds, setExpiresSeconds] = useState(0);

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

  useEffect(() => {
    if (step !== "otp" || expiresSeconds <= 0) return undefined;
    const timer = window.setTimeout(
      () => setExpiresSeconds((value) => Math.max(0, value - 1)),
      1000
    );
    return () => window.clearTimeout(timer);
  }, [step, expiresSeconds]);

  const update = (event) =>
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));

  function switchMethod(nextMethod) {
    if (nextMethod === authMethod) return;
    setAuthMethod(nextMethod);
    setStep("details");
    setOtp("");
    setError("");
    setSuccess("");
    if (signUp) void signUp.reset();
  }

  async function finalizeSignupSession() {
    const { error: finalizeError } = await signUp.finalize();
    if (finalizeError) {
      setError(formatClerkError(finalizeError, "Unable to activate your new account session."));
      return;
    }

    setSuccess("Verified! Creating your ProofPay workspace…");
    await syncProfile({
      fullName: form.name.trim(),
      businessName: form.businessName.trim(),
    });

    if (onNavigate) onNavigate("Dashboard");
    else window.location.assign("/?page=Dashboard");
  }

  async function handleRequestOtp(event) {
    event.preventDefault();
    setError("");
    setSuccess("");

    const fullName = form.name.trim();
    const businessName = form.businessName.trim();

    if (!fullName || !businessName) {
      setError("Enter your full name and business name to create your workspace.");
      return;
    }

    if (!signUp) {
      setError("Authentication service is initializing. Please try again.");
      return;
    }

    setSubmitting(true);
    try {
      await signUp.reset();
      savePendingOnboarding({ fullName, businessName });

      const { firstName, lastName } = splitFullName(fullName);
      const baseMetadata = { unsafeMetadata: { fullName, businessName } };

      if (authMethod === "email") {
        const normalizedEmail = form.email.trim().toLowerCase();
        if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
          setError("Enter a valid business email address.");
          return;
        }

        let createResult = await signUp.create({
          emailAddress: normalizedEmail,
          ...(firstName ? { firstName } : {}),
          ...(lastName ? { lastName } : {}),
          ...baseMetadata,
        });

        // Retry without firstName/lastName if disabled in Clerk instance user model settings
        if (
          createResult.error &&
          String(createResult.error?.errors?.[0]?.code || "").includes("form_param_unknown")
        ) {
          await signUp.reset();
          createResult = await signUp.create({
            emailAddress: normalizedEmail,
            ...baseMetadata,
          });
        }

        if (createResult.error) {
          setError(formatClerkError(createResult.error, "Unable to start account registration."));
          return;
        }

        const sendResult = await signUp.verifications.sendEmailCode();
        if (sendResult.error) {
          setError(formatClerkError(sendResult.error, "Unable to send email verification code."));
          return;
        }

        setTargetLabel(normalizedEmail);
        setStep("otp");
        setOtp("");
        setResendSeconds(60);
        setExpiresSeconds(300);
        setSuccess("A 6-digit verification code has been sent to your email.");
      } else {
        const normalizedPhone = normalizeE164Phone(form.phone, dialCode);
        if (!/^\+[1-9]\d{7,14}$/.test(normalizedPhone)) {
          setError("Enter a valid mobile number (e.g. 9876543210 or +14155550100).");
          return;
        }

        let createResult = await signUp.create({
          phoneNumber: normalizedPhone,
          ...(firstName ? { firstName } : {}),
          ...(lastName ? { lastName } : {}),
          ...baseMetadata,
        });

        if (
          createResult.error &&
          String(createResult.error?.errors?.[0]?.code || "").includes("form_param_unknown")
        ) {
          await signUp.reset();
          createResult = await signUp.create({
            phoneNumber: normalizedPhone,
            ...baseMetadata,
          });
        }

        if (createResult.error) {
          setError(formatClerkError(createResult.error, "Unable to start phone registration."));
          return;
        }

        const sendResult = await signUp.verifications.sendPhoneCode();
        if (sendResult.error) {
          setError(formatClerkError(sendResult.error, "Unable to send SMS verification code."));
          return;
        }

        setTargetLabel(normalizedPhone);
        setStep("otp");
        setOtp("");
        setResendSeconds(60);
        setExpiresSeconds(300);
        setSuccess("A 6-digit SMS verification code has been sent to your phone.");
      }
    } catch (err) {
      setError(formatClerkError(err, "Unable to start signup. Please try again."));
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
    if (!signUp) {
      setError("Signup session unavailable. Please try again.");
      return;
    }

    setSubmitting(true);
    try {
      const verifyResult =
        authMethod === "email"
          ? await signUp.verifications.verifyEmailCode({ code: otp })
          : await signUp.verifications.verifyPhoneCode({ code: otp });

      if (verifyResult.error) {
        setError(formatClerkError(verifyResult.error, "Verification failed. Check your code."));
        return;
      }

      if (signUp.status === "complete") {
        await finalizeSignupSession();
        return;
      }

      if (
        signUp.status === "missing_requirements" &&
        Array.isArray(signUp.missingFields) &&
        signUp.missingFields.includes("password")
      ) {
        setStep("password_requirement");
        setSuccess("Code verified! Set a password to finish creating your account.");
        return;
      }

      setError(
        `Additional signup information is required (${(signUp.missingFields || []).join(", ") || signUp.status}).`
      );
    } catch (err) {
      setError(formatClerkError(err, "Unable to verify your code."));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCompleteRequiredPassword(event) {
    event.preventDefault();
    setError("");
    setSuccess("");

    if (!form.requiredPassword || form.requiredPassword.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (!signUp) return;

    setSubmitting(true);
    try {
      const updateResult = await signUp.update({ password: form.requiredPassword });
      if (updateResult.error) {
        setError(formatClerkError(updateResult.error, "Unable to set password."));
        return;
      }

      if (signUp.status === "complete") {
        await finalizeSignupSession();
        return;
      }

      setError("Unable to finalize signup requirements. Please try again.");
    } catch (err) {
      setError(formatClerkError(err, "Unable to complete account creation."));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResendOtp() {
    if (!signUp || resendSeconds > 0) return;
    setError("");
    setSuccess("");
    setSubmitting(true);

    try {
      const resendResult =
        authMethod === "email"
          ? await signUp.verifications.sendEmailCode()
          : await signUp.verifications.sendPhoneCode();

      if (resendResult.error) {
        setError(formatClerkError(resendResult.error, "Unable to resend verification code."));
        return;
      }

      setOtp("");
      setResendSeconds(60);
      setExpiresSeconds(300);
      setSuccess("A new 6-digit verification code has been sent.");
    } catch (err) {
      setError(formatClerkError(err, "Unable to resend verification code."));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleGoogleSignup() {
    setError("");
    setSuccess("");

    if (!signUp) {
      setError("Authentication service is still loading. Please try again.");
      return;
    }

    if (form.name.trim() || form.businessName.trim()) {
      savePendingOnboarding({
        fullName: form.name.trim(),
        businessName: form.businessName.trim(),
      });
    }

    setGoogleLoading(true);
    try {
      const origin = window.location.origin;
      const { error: ssoError } = await signUp.sso({
        strategy: "oauth_google",
        redirectUrl: `${origin}/?page=Dashboard`,
        redirectCallbackUrl: `${origin}/?sso-callback=1`,
        ...(form.businessName.trim()
          ? {
              unsafeMetadata: {
                fullName: form.name.trim(),
                businessName: form.businessName.trim(),
              },
            }
          : {}),
      });
      if (ssoError) {
        setError(formatClerkError(ssoError, "Unable to start Google sign-up."));
        setGoogleLoading(false);
      }
    } catch (err) {
      setError(formatClerkError(err, "Unable to connect to Google sign-up."));
      setGoogleLoading(false);
    }
  }

  const goToLogin = () =>
    onSwitchPage ? onSwitchPage("Login") : window.location.assign("/?page=Login");
  const goHome = () => (onNavigate ? onNavigate("Landing") : window.location.assign("/"));

  return (
    <main className="min-h-screen bg-gradient-to-br from-slate-100 via-slate-50 to-blue-50/60 px-4 py-8 sm:px-6 lg:py-12">
      <div className="mx-auto flex min-h-[82vh] w-full max-w-[1140px] items-center justify-center">
        <div className="grid w-full overflow-hidden rounded-[28px] border border-slate-200/90 bg-white shadow-[0_24px_70px_-20px_rgba(15,23,42,0.16)] md:grid-cols-2">
          <section className="relative hidden flex-col justify-between overflow-hidden bg-gradient-to-br from-slate-950 via-[#0b1f4d] to-blue-700 p-10 text-white md:flex xl:p-12">
            <button
              type="button"
              onClick={goHome}
              className="flex w-fit items-center gap-2.5 text-xl font-bold tracking-tight"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/20">
                ✓
              </span>
              <span>
                Proof<span className="text-blue-300">Pay</span>
              </span>
            </button>

            <div className="my-8">
              <p className="mb-3 text-[12px] font-semibold uppercase tracking-widest text-blue-200">
                GET STARTED
              </p>
              <h1 className="max-w-md text-[32px] font-bold leading-tight tracking-tight">
                A clearer way to run your business.
              </h1>
              <p className="mt-4 max-w-md text-[15px] leading-7 text-blue-100/85">
                Create your workspace to organize customers, invoices, payments, and outstanding
                balances with verified multi-channel security.
              </p>

              <ul className="mt-6 space-y-2.5 text-sm text-blue-50/90">
                <li className="flex items-center gap-2.5">
                  <CheckCircle2 size={17} className="shrink-0 text-emerald-300" />
                  <span>Instant Email OTP, Phone SMS OTP, or Google sign-up</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <CheckCircle2 size={17} className="shrink-0 text-emerald-300" />
                  <span>Dedicated B2B workspace created upon verification</span>
                </li>
              </ul>
            </div>

            <p className="text-[13px] text-blue-100/80">
              One verified workspace for your business records.
            </p>
          </section>

          <section className="p-6 sm:p-10 lg:p-12">
            <button
              type="button"
              onClick={goHome}
              className="mb-7 flex items-center gap-2 text-lg font-bold text-slate-900 md:hidden"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-white">
                ✓
              </span>
              ProofPay
            </button>

            <div className="mx-auto max-w-md">
              {step === "details" ? (
                <>
                  <div className="mb-6">
                    <p className="text-[12px] font-semibold uppercase tracking-wider text-blue-600">
                      CREATE YOUR WORKSPACE
                    </p>
                    <h2 className="mt-1.5 text-[26px] font-bold tracking-tight text-slate-900">
                      Create an account
                    </h2>
                    <p className="mt-1.5 text-[14px] leading-relaxed text-slate-500">
                      Enter your business details and verify via Email OTP, SMS OTP, or Google.
                    </p>
                  </div>

                  {/* Email OTP / Phone OTP Switcher */}
                  <div
                    role="tablist"
                    aria-label="Sign up verification method"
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
                      className="mb-5 flex gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"
                    >
                      <AlertCircle size={18} className="mt-0.5 shrink-0" />
                      <span>{error}</span>
                    </div>
                  )}

                  {success && (
                    <div
                      role="status"
                      className="mb-5 flex gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700"
                    >
                      <CheckCircle2 size={18} className="mt-0.5 shrink-0" />
                      <span>{success}</span>
                    </div>
                  )}

                  <form onSubmit={handleRequestOtp} className="space-y-4">
                    <div>
                      <label
                        htmlFor="signup-name"
                        className="mb-1.5 block text-sm font-medium text-slate-700"
                      >
                        Your full name
                      </label>
                      <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/50 px-3 focus-within:border-blue-600 focus-within:bg-white focus-within:ring-4 focus-within:ring-blue-500/10">
                        <UserRound size={18} className="shrink-0 text-slate-400" />
                        <input
                          id="signup-name"
                          name="name"
                          type="text"
                          autoComplete="name"
                          required
                          value={form.name}
                          onChange={update}
                          placeholder="Your full name"
                          className="w-full bg-transparent py-3 text-sm outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="signup-business"
                        className="mb-1.5 block text-sm font-medium text-slate-700"
                      >
                        Business name
                      </label>
                      <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/50 px-3 focus-within:border-blue-600 focus-within:bg-white focus-within:ring-4 focus-within:ring-blue-500/10">
                        <Building2 size={18} className="shrink-0 text-slate-400" />
                        <input
                          id="signup-business"
                          name="businessName"
                          type="text"
                          autoComplete="organization"
                          required
                          value={form.businessName}
                          onChange={update}
                          placeholder="Your business name"
                          className="w-full bg-transparent py-3 text-sm outline-none"
                        />
                      </div>
                    </div>

                    {authMethod === "email" ? (
                      <div>
                        <label
                          htmlFor="signup-email"
                          className="mb-1.5 block text-sm font-medium text-slate-700"
                        >
                          Email address
                        </label>
                        <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/50 px-3 focus-within:border-blue-600 focus-within:bg-white focus-within:ring-4 focus-within:ring-blue-500/10">
                          <Mail size={18} className="shrink-0 text-slate-400" />
                          <input
                            id="signup-email"
                            name="email"
                            type="email"
                            autoComplete="email"
                            required
                            value={form.email}
                            onChange={update}
                            placeholder="you@business.com"
                            className="w-full bg-transparent py-3 text-sm outline-none"
                          />
                        </div>
                      </div>
                    ) : (
                      <div>
                        <label
                          htmlFor="signup-phone"
                          className="mb-1.5 block text-sm font-medium text-slate-700"
                        >
                          Mobile phone number
                        </label>
                        <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/50 px-3 focus-within:border-blue-600 focus-within:bg-white focus-within:ring-4 focus-within:ring-blue-500/10">
                          <select
                            aria-label="Country code"
                            value={dialCode}
                            onChange={(e) => setDialCode(e.target.value)}
                            className="border-r border-slate-200 bg-transparent py-3 pr-2 text-xs font-semibold text-slate-700 outline-none"
                          >
                            {COUNTRY_CODES.map((c) => (
                              <option key={c.code} value={c.code}>
                                {c.label}
                              </option>
                            ))}
                          </select>
                          <Phone size={16} className="shrink-0 text-slate-400" />
                          <input
                            id="signup-phone"
                            name="phone"
                            type="tel"
                            autoComplete="tel"
                            required
                            value={form.phone}
                            onChange={update}
                            placeholder="98765 43210"
                            className="w-full bg-transparent py-3 text-sm outline-none"
                          />
                        </div>
                      </div>
                    )}

                    <div id="clerk-captcha" />

                    <button
                      disabled={loading || googleLoading || !isAuthLoaded}
                      type="submit"
                      className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3.5 text-sm font-semibold text-white shadow-md shadow-blue-600/20 transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {loading ? (
                        <>
                          <Loader2 size={17} className="animate-spin" />
                          <span>Sending verification code…</span>
                        </>
                      ) : (
                        <>
                          <span>
                            {authMethod === "email"
                              ? "Continue with Email OTP"
                              : "Continue with SMS OTP"}
                          </span>
                          <ArrowRight size={17} />
                        </>
                      )}
                    </button>
                  </form>

                  <div className="my-5 flex items-center gap-3">
                    <div className="h-px flex-1 bg-slate-200" />
                    <span className="text-xs font-medium text-slate-400">or sign up with</span>
                    <div className="h-px flex-1 bg-slate-200" />
                  </div>

                  <button
                    type="button"
                    disabled={loading || googleLoading || !isAuthLoaded}
                    onClick={handleGoogleSignup}
                    className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 shadow-2xs transition hover:border-slate-300 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {googleLoading ? (
                      <Loader2 size={17} className="animate-spin text-blue-600" />
                    ) : (
                      <GoogleIcon />
                    )}
                    <span>{googleLoading ? "Connecting to Google…" : "Continue with Google"}</span>
                  </button>
                </>
              ) : step === "otp" ? (
                <>
                  <div className="mb-7 text-center">
                    <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
                      <ShieldCheck size={28} />
                    </div>
                    <p className="text-[12px] font-semibold uppercase tracking-wider text-blue-600">
                      {authMethod === "email" ? "EMAIL VERIFICATION" : "PHONE SMS VERIFICATION"}
                    </p>
                    <h2 className="mt-2 text-[26px] font-bold tracking-tight text-slate-900">
                      Verify your {authMethod === "email" ? "inbox" : "phone"}
                    </h2>
                    <p className="mt-2 text-[14px] leading-relaxed text-slate-500">
                      We sent a 6-digit verification code to{" "}
                      <strong className="text-slate-700">{targetLabel}</strong>.
                    </p>
                  </div>

                  {error && (
                    <div
                      role="alert"
                      className="mb-5 flex gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"
                    >
                      <AlertCircle size={18} className="mt-0.5 shrink-0" />
                      <span>{error}</span>
                    </div>
                  )}

                  {success && (
                    <div
                      role="status"
                      className="mb-5 flex gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700"
                    >
                      <CheckCircle2 size={18} className="mt-0.5 shrink-0" />
                      <span>{success}</span>
                    </div>
                  )}

                  <form onSubmit={handleVerifyOtp} className="space-y-5">
                    <div>
                      <label
                        htmlFor="signup-otp"
                        className="mb-2 block text-sm font-medium text-slate-700"
                      >
                        6-digit verification code
                      </label>
                      <input
                        id="signup-otp"
                        name="otp"
                        type="text"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        maxLength={6}
                        required
                        value={otp}
                        onChange={(event) =>
                          setOtp(event.target.value.replace(/\D/g, "").slice(0, 6))
                        }
                        placeholder="000000"
                        className="w-full rounded-xl border border-slate-200 px-4 py-4 text-center text-2xl font-bold tracking-[0.5em] text-slate-900 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                      />
                    </div>

                    <p className="text-center text-xs text-slate-500">
                      {expiresSeconds > 0
                        ? `Code expires in ${Math.floor(expiresSeconds / 60)}:${String(
                            expiresSeconds % 60
                          ).padStart(2, "0")}`
                        : "Code may have expired. Request a new one below."}
                    </p>

                    <button
                      disabled={loading || otp.length !== 6}
                      type="submit"
                      className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {loading ? (
                        <>
                          <Loader2 size={17} className="animate-spin" />
                          <span>Verifying…</span>
                        </>
                      ) : (
                        <>
                          <span>Verify &amp; Create Workspace</span>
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
                        if (signUp) void signUp.reset();
                        setStep("details");
                        setOtp("");
                        setError("");
                        setSuccess("");
                      }}
                      className="font-medium text-slate-500 hover:text-slate-700"
                    >
                      Change details
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div className="mb-6">
                    <p className="text-[12px] font-semibold uppercase tracking-wider text-blue-600">
                      FINAL SECURITY STEP
                    </p>
                    <h2 className="mt-1.5 text-[24px] font-bold tracking-tight text-slate-900">
                      Set an account password
                    </h2>
                    <p className="mt-1.5 text-sm text-slate-500">
                      Your identity is verified. Choose a password (at least 8 characters) to finish
                      creating your workspace.
                    </p>
                  </div>

                  {error && (
                    <div
                      role="alert"
                      className="mb-5 flex gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"
                    >
                      <AlertCircle size={18} className="mt-0.5 shrink-0" />
                      <span>{error}</span>
                    </div>
                  )}

                  <form onSubmit={handleCompleteRequiredPassword} className="space-y-4">
                    <div>
                      <label
                        htmlFor="signup-required-password"
                        className="mb-1.5 block text-sm font-medium text-slate-700"
                      >
                        Password
                      </label>
                      <div className="flex items-center gap-3 rounded-xl border border-slate-200 px-3 focus-within:border-blue-600 focus-within:ring-4 focus-within:ring-blue-100">
                        <LockKeyhole size={18} className="text-slate-400" />
                        <input
                          id="signup-required-password"
                          name="requiredPassword"
                          type="password"
                          minLength={8}
                          required
                          value={form.requiredPassword}
                          onChange={update}
                          placeholder="At least 8 characters"
                          className="w-full bg-transparent py-3 text-sm outline-none"
                        />
                      </div>
                    </div>

                    <button
                      disabled={loading}
                      type="submit"
                      className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-60"
                    >
                      {loading ? (
                        <>
                          <Loader2 size={17} className="animate-spin" />
                          <span>Creating workspace…</span>
                        </>
                      ) : (
                        <>
                          <span>Complete Workspace Setup</span>
                          <ArrowRight size={17} />
                        </>
                      )}
                    </button>
                  </form>
                </>
              )}

              <p className="mt-6 text-center text-sm text-slate-500">
                Already have an account?{" "}
                <button
                  type="button"
                  onClick={goToLogin}
                  className="font-semibold text-blue-600 hover:text-blue-700 hover:underline"
                >
                  Sign in
                </button>
              </p>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
