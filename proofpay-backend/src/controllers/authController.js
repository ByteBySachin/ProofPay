
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const { Resend } = require("resend");
const User = require("../models/User");
const Business = require("../models/Business");
const PendingRegistration = require("../models/PendingRegistration");
const {
  formatUserProfile,
  ensureBusinessForUser,
  syncClerkUserWithDatabase,
} = require("../services/clerkSyncService");

const OTP_EXPIRY_SECONDS = 300; // 5 minutes
const RESEND_COOLDOWN_SECONDS = 60; // 60 seconds
const MAX_OTP_ATTEMPTS = 5;

const createToken = (userId) => {
  if (!process.env.JWT_SECRET) {
    throw new Error("JWT_SECRET is not configured");
  }

  return jwt.sign({ userId }, process.env.JWT_SECRET, {
    expiresIn: "1d",
  });
};

const cleanEnvValue = (val, expectedKeys = []) => {
  let cleaned = String(val || "")
    .trim()
    .replace(/^["']+|["']+$/g, "")
    .trim();

  for (const key of expectedKeys) {
    const prefixRegex = new RegExp(`^${key}\\s*=\\s*`, "i");
    if (prefixRegex.test(cleaned)) {
      cleaned = cleaned
        .replace(prefixRegex, "")
        .trim()
        .replace(/^["']+|["']+$/g, "")
        .trim();
    }
  }
  return cleaned;
};

const readEnv = (...names) => {
  for (const name of names) {
    const direct = cleanEnvValue(process.env[name], names);
    if (direct) return direct;
  }
  const targetSet = new Set(names.map((n) => n.toUpperCase()));
  for (const [rawKey, rawVal] of Object.entries(process.env)) {
    if (targetSet.has(rawKey.trim().toUpperCase())) {
      const cleaned = cleanEnvValue(rawVal, names);
      if (cleaned) return cleaned;
    }
  }
  return "";
};

const formatFromAddress = (rawFrom) => {
  const cleaned = cleanEnvValue(rawFrom, [
    "RESEND_FROM_EMAIL",
    "EMAIL_FROM",
    "FROM_EMAIL",
    "RESEND_FROM",
  ]);
  if (!cleaned) return "";
  if (cleaned.startsWith("<") && cleaned.endsWith(">")) {
    return `ProofPay ${cleaned}`;
  }
  if (cleaned.includes("<") && cleaned.includes(">")) {
    return cleaned;
  }
  return `ProofPay <${cleaned}>`;
};

const getEmailDiagnostics = () => {
  const hasExact = (key) => Boolean(cleanEnvValue(process.env[key], [key]));
  const apiKey = readEnv("RESEND_API_KEY").replace(/^Bearer\s+/i, "").trim();
  const rawSender = readEnv(
    "RESEND_FROM_EMAIL",
    "EMAIL_FROM",
    "FROM_EMAIL",
    "RESEND_FROM"
  );
  const fromAddress = formatFromAddress(rawSender);
  const emailMatch = fromAddress.match(/<([^<>]+)>$/) || [null, rawSender];
  const senderAddress = (emailMatch[1] || "").trim();
  const senderFormatValid = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(
    senderAddress
  );

  return {
    configured: Boolean(apiKey && rawSender),
    apiKeyPrefixValid: apiKey ? apiKey.startsWith("re_") : false,
    senderFormatValid: rawSender ? senderFormatValid : false,
    env: {
      RESEND_API_KEY: hasExact("RESEND_API_KEY"),
      RESEND_FROM_EMAIL: hasExact("RESEND_FROM_EMAIL"),
      EMAIL_FROM: hasExact("EMAIL_FROM"),
      OTP_HASH_SECRET: hasExact("OTP_HASH_SECRET"),
      JWT_SECRET: hasExact("JWT_SECRET"),
      RESOLVED_API_KEY: Boolean(apiKey),
      RESOLVED_SENDER: Boolean(rawSender),
    },
  };
};

const hashOtp = (otp) => {
  const secret = readEnv("OTP_HASH_SECRET", "JWT_SECRET");
  if (!secret) {
    throw new Error("OTP_HASH_SECRET or JWT_SECRET must be configured");
  }
  return crypto.createHmac("sha256", secret).update(String(otp)).digest("hex");
};

const generateOtp = () => crypto.randomInt(100000, 1000000).toString();

const sendOtpEmail = async (email, otp) => {
  const RESEND_API_KEY = readEnv("RESEND_API_KEY")
    .replace(/^Bearer\s+/i, "")
    .trim();
  const RAW_SENDER = readEnv(
    "RESEND_FROM_EMAIL",
    "EMAIL_FROM",
    "FROM_EMAIL",
    "RESEND_FROM"
  );

  if (!RESEND_API_KEY || !RAW_SENDER) {
    const diagnostics = getEmailDiagnostics();
    console.error("Resend config check failed:", diagnostics);
    const missing = [
      !RESEND_API_KEY ? "RESEND_API_KEY" : null,
      !RAW_SENDER ? "RESEND_FROM_EMAIL" : null,
    ]
      .filter(Boolean)
      .join(", ");
    const configErr = new Error(
      `Resend email service is not configured (missing: ${missing})`
    );
    configErr.code = "EMAIL_NOT_CONFIGURED";
    throw configErr;
  }

  const fromAddress = formatFromAddress(RAW_SENDER);

  const resend = new Resend(RESEND_API_KEY);
  const { data, error } = await resend.emails.send({
    from: fromAddress,
    to: [email],
    subject: "Verify your ProofPay email",
    text: `Your ProofPay verification code is ${otp}. It expires in 5 minutes. Do not share this code with anyone.`,
    html: `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:28px;color:#0f172a">
      <h2 style="margin:0 0 12px">Verify your email</h2>
      <p style="margin:0 0 16px;color:#334155">Use this 6-digit verification code to finish creating your ProofPay account:</p>
      <div style="font-size:32px;font-weight:700;letter-spacing:8px;padding:18px 0;color:#2563eb">${otp}</div>
      <p style="margin:16px 0 0;color:#64748b;font-size:14px">This code expires in 5 minutes. Do not share it with anyone.</p>
    </div>`,
  });

  if (error) {
    console.error("Resend API error:", {
      name: error.name || "ResendError",
      statusCode: error.statusCode || null,
      message: error.message || "Unknown Resend error",
    });
    const providerErr = new Error(
      error.message || "Failed to send verification email"
    );
    providerErr.code = "EMAIL_PROVIDER_REJECTED";
    providerErr.providerError = error.name || "ResendError";
    throw providerErr;
  }

  return data;
};

const signup = async (req, res) => {
  try {
    const name = (req.body.name || req.body.fullName || "").trim();
    const email = (req.body.email || "").trim().toLowerCase();
    const password = req.body.password;
    const businessName = (req.body.businessName || "").trim();

    if (!name || !email || !password || !businessName) {
      return res.status(400).json({
        success: false,
        message: "Name, email, password and business name are required",
      });
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({
        success: false,
        message: "Enter a valid email address",
      });
    }

    if (typeof password !== "string" || password.length < 8) {
      return res.status(400).json({
        success: false,
        message: "Password must be at least 8 characters",
      });
    }

    const existingUser = await User.exists({ email });
    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: "An account with this email already exists",
      });
    }

    const now = new Date();
    const existingPending = await PendingRegistration.findOne({ email }).select(
      "+otpHash"
    );

    if (existingPending && existingPending.resendAvailableAt > now) {
      const retryAfter = Math.ceil(
        (existingPending.resendAvailableAt.getTime() - now.getTime()) / 1000
      );
      return res.status(429).json({
        success: false,
        message: `Please wait ${retryAfter}s before requesting another verification code`,
        retryAfter,
      });
    }

    const otp = generateOtp();
    const passwordHash = await bcrypt.hash(password, 12);
    const previousSnapshot = existingPending
      ? {
          name: existingPending.name,
          passwordHash: existingPending.passwordHash,
          businessName: existingPending.businessName,
          otpHash: existingPending.otpHash,
          otpExpiresAt: existingPending.otpExpiresAt,
          resendAvailableAt: existingPending.resendAvailableAt,
          attempts: existingPending.attempts,
          resendCount: existingPending.resendCount || 0,
          createdAt: existingPending.createdAt,
        }
      : null;

    await PendingRegistration.findOneAndUpdate(
      { email },
      {
        name,
        email,
        passwordHash,
        businessName,
        otpHash: hashOtp(otp),
        otpExpiresAt: new Date(now.getTime() + OTP_EXPIRY_SECONDS * 1000),
        resendAvailableAt: new Date(
          now.getTime() + RESEND_COOLDOWN_SECONDS * 1000
        ),
        attempts: 0,
        resendCount: existingPending ? (existingPending.resendCount || 0) + 1 : 0,
        createdAt: now,
      },
      { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
    );

    try {
      await sendOtpEmail(email, otp);
    } catch (mailError) {
      if (previousSnapshot) {
        await PendingRegistration.updateOne({ email }, previousSnapshot);
      } else {
        await PendingRegistration.deleteOne({ email });
      }
      console.error("Signup OTP email failed:", mailError.message);
      return res.status(503).json({
        success: false,
        code: mailError.code || "EMAIL_SEND_FAILED",
        providerError: mailError.providerError || undefined,
        message:
          "Unable to send verification email. Check email configuration and try again.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Verification code sent to your email",
      email,
      expiresIn: OTP_EXPIRY_SECONDS,
      resendAfter: RESEND_COOLDOWN_SECONDS,
    });
  } catch (error) {
    console.error("Signup error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to start signup",
    });
  }
};

const verifyOtp = async (req, res) => {
  try {
    const email = (req.body.email || "").trim().toLowerCase();
    const otp = String(req.body.otp || "").trim();

    if (!email || !/^\d{6}$/.test(otp)) {
      return res.status(400).json({
        success: false,
        message: "Enter a valid email address and 6-digit verification code",
      });
    }

    const pending = await PendingRegistration.findOne({ email }).select(
      "+otpHash"
    );

    if (!pending) {
      if (await User.exists({ email })) {
        return res.status(409).json({
          success: false,
          message: "An account with this email already exists. Please sign in.",
        });
      }
      return res.status(400).json({
        success: false,
        message: "Verification request not found. Please sign up again.",
      });
    }

    if (pending.otpExpiresAt <= new Date()) {
      return res.status(400).json({
        success: false,
        message: "Verification code has expired. Please request a new code.",
      });
    }

    if (pending.attempts >= MAX_OTP_ATTEMPTS) {
      return res.status(429).json({
        success: false,
        message:
          "Too many incorrect attempts. Please request a new verification code.",
        attemptsRemaining: 0,
      });
    }

    const submittedHash = Buffer.from(hashOtp(otp), "hex");
    const storedHash = Buffer.from(pending.otpHash, "hex");
    const isValid =
      submittedHash.length === storedHash.length &&
      crypto.timingSafeEqual(submittedHash, storedHash);

    if (!isValid) {
      pending.attempts += 1;
      await pending.save();
      const attemptsRemaining = Math.max(0, MAX_OTP_ATTEMPTS - pending.attempts);

      if (attemptsRemaining === 0) {
        return res.status(429).json({
          success: false,
          message:
            "Too many incorrect attempts. Please request a new verification code.",
          attemptsRemaining: 0,
        });
      }

      return res.status(400).json({
        success: false,
        message: `Incorrect verification code. ${attemptsRemaining} ${
          attemptsRemaining === 1 ? "attempt" : "attempts"
        } remaining.`,
        attemptsRemaining,
      });
    }

    if (await User.exists({ email })) {
      await PendingRegistration.deleteOne({ _id: pending._id });
      return res.status(409).json({
        success: false,
        message: "An account with this email already exists. Please sign in.",
      });
    }

    // Create User and Business records only after successful OTP verification.
    let user;
    try {
      user = await User.create({
        name: pending.name,
        email: pending.email,
        password: pending.passwordHash,
        isEmailVerified: true,
      });

      const business = await Business.create({
        name: pending.businessName,
        ownerId: user._id,
        email: pending.email,
      });

      user.businessId = business._id;
      await user.save();
    } catch (creationError) {
      if (user?._id) {
        await Business.deleteMany({ ownerId: user._id });
        await User.findByIdAndDelete(user._id);
      }
      if (creationError.code === 11000) {
        return res.status(409).json({
          success: false,
          message: "An account with this email already exists. Please sign in.",
        });
      }
      throw creationError;
    }

    await PendingRegistration.deleteOne({ _id: pending._id });

    const business = await Business.findById(user.businessId)
      .select("name")
      .lean();

    return res.status(201).json({
      success: true,
      message: "Email verified and account created successfully",
      token: createToken(user._id),
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        businessId: user.businessId,
        businessName: business?.name || "",
        role: user.role,
        createdAt: user.createdAt,
      },
    });
  } catch (error) {
    console.error("OTP verification error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to verify email and create account",
    });
  }
};

const resendOtp = async (req, res) => {
  try {
    const email = (req.body.email || "").trim().toLowerCase();

    if (!email) {
      return res.status(400).json({
        success: false,
        message: "Email is required",
      });
    }

    if (await User.exists({ email })) {
      return res.status(409).json({
        success: false,
        message: "An account with this email already exists. Please sign in.",
      });
    }

    const pending = await PendingRegistration.findOne({ email }).select(
      "+otpHash"
    );

    if (!pending) {
      return res.status(404).json({
        success: false,
        message: "Signup request not found. Please sign up again.",
      });
    }

    const now = new Date();
    if (pending.resendAvailableAt > now) {
      const retryAfter = Math.ceil(
        (pending.resendAvailableAt.getTime() - now.getTime()) / 1000
      );
      return res.status(429).json({
        success: false,
        message: `Please wait ${retryAfter}s before requesting another verification code`,
        retryAfter,
      });
    }

    const previousState = {
      otpHash: pending.otpHash,
      otpExpiresAt: pending.otpExpiresAt,
      resendAvailableAt: pending.resendAvailableAt,
      attempts: pending.attempts,
      resendCount: pending.resendCount || 0,
    };

    const otp = generateOtp();
    pending.otpHash = hashOtp(otp);
    pending.otpExpiresAt = new Date(now.getTime() + OTP_EXPIRY_SECONDS * 1000);
    pending.resendAvailableAt = new Date(
      now.getTime() + RESEND_COOLDOWN_SECONDS * 1000
    );
    pending.attempts = 0;
    pending.resendCount = (pending.resendCount || 0) + 1;
    await pending.save();

    try {
      await sendOtpEmail(email, otp);
    } catch (mailError) {
      await PendingRegistration.updateOne({ _id: pending._id }, previousState);
      console.error("Resend OTP email failed:", mailError.message);
      return res.status(503).json({
        success: false,
        message: "Unable to send verification email. Please try again later.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "A new verification code has been sent",
      expiresIn: OTP_EXPIRY_SECONDS,
      resendAfter: RESEND_COOLDOWN_SECONDS,
    });
  } catch (error) {
    console.error("Resend OTP error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to resend verification code",
    });
  }
};

const login = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email?.trim() || !password) {
      return res.status(400).json({
        success: false,
        message: "Email and password are required",
      });
    }

    const user = await User.findOne({
      email: email.trim().toLowerCase(),
    }).select("+password");

    if (!user || !(await bcrypt.compare(password, user.password))) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password",
      });
    }

    if (user.isEmailVerified === false) {
      return res.status(403).json({
        success: false,
        message: "Please verify your email before signing in",
      });
    }

    // Fetch the business so we can include its name in the response.
    const business = await Business.findById(user.businessId)
      .select("name")
      .lean();

    return res.status(200).json({
      success: true,
      message: "Login successful",
      token: createToken(user._id),
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        businessId: user.businessId,
        businessName: business?.name || "",
        role: user.role,
        createdAt: user.createdAt,
      },
    });
  } catch (error) {
    console.error("Login error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to log in",
    });
  }
};

const syncAuthUser = async (req, res) => {
  try {
    const clerkUserId = req.clerkUserId;
    const requestedName = (req.body?.fullName || req.body?.name || "").trim();
    const requestedBusinessName = (req.body?.businessName || "").trim();
    const requestedBusinessType = (req.body?.businessType || "").trim();
    const requestedBusinessAddress = (req.body?.businessAddress || "").trim();

    const { profile } = await syncClerkUserWithDatabase({
      clerkUserId,
      requestedName,
      requestedBusinessName,
      requestedBusinessType,
      requestedBusinessAddress,
    });

    return res.status(200).json({
      success: true,
      needsOnboarding: profile.needsOnboarding,
      user: profile,
    });
  } catch (error) {
    console.error("Clerk user sync error:", error.message);
    const status = error.statusCode || 500;
    return res.status(status).json({
      success: false,
      message: error.message || "Unable to synchronize user account",
    });
  }
};

const completeOnboarding = async (req, res) => {
  try {
    const user = req.user;
    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    const businessName = (req.body?.businessName || "").trim();
    const effectiveName = (req.body?.fullName || req.body?.name || "").trim();
    const businessType = (req.body?.businessType || "").trim();
    const businessAddress = (req.body?.businessAddress || "").trim();

    if (!user.businessId && !businessName) {
      return res.status(400).json({
        success: false,
        message: "Business name is required to complete workspace setup",
      });
    }

    let currentUser = user;
    if (effectiveName && effectiveName !== currentUser.name) {
      currentUser = await User.findByIdAndUpdate(
        currentUser._id,
        { $set: { name: effectiveName } },
        { returnDocument: "after", runValidators: true }
      );
    }

    if (!currentUser.businessId) {
      currentUser = await ensureBusinessForUser(currentUser, {
        businessName,
        businessType,
        businessAddress,
      });
    }

    const business = currentUser.businessId
      ? await Business.findById(currentUser.businessId)
          .select("name email businessType address razorpayAccountStatus")
          .lean()
      : null;

    const profile = formatUserProfile(currentUser, business);

    return res.status(200).json({
      success: true,
      message: "Workspace setup completed successfully",
      needsOnboarding: profile.needsOnboarding,
      user: profile,
    });
  } catch (error) {
    console.error("Onboarding error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Unable to complete business onboarding",
    });
  }
};

const logoutSession = async (_req, res) => {
  return res.status(200).json({
    success: true,
    message: "Signed out successfully",
  });
};

const getMe = async (req, res) => {
  try {
    const user = req.user;
    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    const business = user.businessId
      ? await Business.findById(user.businessId)
          .select("name email businessType address razorpayAccountStatus")
          .lean()
      : null;

    const profile = formatUserProfile(user, business);

    return res.status(200).json({
      success: true,
      needsOnboarding: profile.needsOnboarding,
      user: profile,
    });
  } catch (error) {
    console.error("Get me error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to load profile",
    });
  }
};

const updateMe = async (req, res) => {
  try {
    const userId = req.user._id;
    let businessId = req.user.businessId;
    const {
      name,
      fullName,
      phone,
      avatar,
      businessName,
      businessEmail,
      businessType,
      businessAddress,
    } = req.body;

    const effectiveName = fullName || name;
    const userUpdates = {};
    if (effectiveName !== undefined && String(effectiveName).trim()) {
      userUpdates.name = String(effectiveName).trim();
    }
    if (phone !== undefined) userUpdates.phone = String(phone).trim();
    if (avatar !== undefined) userUpdates.avatar = avatar;

    let updatedUser = await User.findByIdAndUpdate(userId, userUpdates, {
      returnDocument: "after",
      runValidators: true,
    }).select(
      "_id clerkUserId name email phone avatar isEmailVerified isPhoneVerified businessId role createdAt"
    );

    if (!businessId && businessName && String(businessName).trim()) {
      updatedUser = await ensureBusinessForUser(updatedUser, {
        businessName: String(businessName).trim(),
        businessType,
        businessAddress,
      });
      businessId = updatedUser.businessId;
    }

    const businessUpdates = {};
    if (businessName !== undefined && String(businessName).trim()) {
      businessUpdates.name = String(businessName).trim();
    }
    if (businessEmail !== undefined) {
      businessUpdates.email = String(businessEmail).trim().toLowerCase();
    }
    if (businessType !== undefined && String(businessType).trim()) {
      businessUpdates.businessType = String(businessType).trim();
    }
    if (businessAddress !== undefined) {
      businessUpdates.address = String(businessAddress).trim();
    }

    let updatedBusiness = null;
    if (businessId && Object.keys(businessUpdates).length > 0) {
      updatedBusiness = await Business.findByIdAndUpdate(
        businessId,
        businessUpdates,
        { returnDocument: "after", runValidators: true }
      ).lean();
    } else if (businessId) {
      updatedBusiness = await Business.findById(businessId).lean();
    }

    const profile = formatUserProfile(updatedUser, updatedBusiness);

    return res.status(200).json({
      success: true,
      message: "Profile updated successfully",
      needsOnboarding: profile.needsOnboarding,
      user: profile,
    });
  } catch (error) {
    console.error("Update me error:", error.message);

    return res.status(500).json({
      success: false,
      message: error.message || "Unable to update profile",
    });
  }
};

module.exports = {
  signup,
  verifyOtp,
  resendOtp,
  login,
  syncAuthUser,
  completeOnboarding,
  logoutSession,
  getMe,
  updateMe,
  getEmailDiagnostics,
};
