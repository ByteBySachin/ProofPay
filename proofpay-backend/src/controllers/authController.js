const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const nodemailer = require("nodemailer");
const User = require("../models/User");
const Business = require("../models/Business");
const PendingRegistration = require("../models/PendingRegistration");

const createToken = (userId) => {
  if (!process.env.JWT_SECRET) throw new Error("JWT_SECRET is not configured");
  return jwt.sign({ userId }, process.env.JWT_SECRET, { expiresIn: "1d" });
};

const getOtpSecret = () => process.env.OTP_HASH_SECRET || process.env.JWT_SECRET;
const hashOtp = (otp) => {
  if (!getOtpSecret()) throw new Error("OTP_HASH_SECRET or JWT_SECRET must be configured");
  return crypto.createHmac("sha256", getOtpSecret()).update(otp).digest("hex");
};

const sendOtpEmail = async (email, otp) => {
  const { EMAIL_USER, EMAIL_APP_PASSWORD } = process.env;
  if (!EMAIL_USER || !EMAIL_APP_PASSWORD) throw new Error("Email service is not configured");
  const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: { user: EMAIL_USER, pass: EMAIL_APP_PASSWORD },
  });
  await transporter.sendMail({
    from: `ProofPay <${EMAIL_USER}>`,
    to: email,
    subject: "Verify your ProofPay email",
    text: `Your ProofPay verification code is ${otp}. It expires in 5 minutes. If you did not request this, you can ignore this email.`,
    html: `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:28px;color:#0f172a"><h2>Verify your email</h2><p>Use this code to finish creating your ProofPay account:</p><div style="font-size:32px;font-weight:700;letter-spacing:8px;padding:18px 0;color:#2563eb">${otp}</div><p>This code expires in 5 minutes. Do not share it with anyone.</p></div>`,
  });
};

const signup = async (req, res) => {
  try {
    const name = (req.body.name || req.body.fullName || "").trim();
    const email = (req.body.email || "").trim().toLowerCase();
    const password = req.body.password;
    const businessName = (req.body.businessName || "").trim();

    if (!name || !email || !password || !businessName) {
      return res.status(400).json({ success: false, message: "Name, email, password and business name are required" });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ success: false, message: "Enter a valid email address" });
    }
    if (typeof password !== "string" || password.length < 8) {
      return res.status(400).json({ success: false, message: "Password must be at least 8 characters" });
    }
    if (await User.exists({ email })) {
      return res.status(409).json({ success: false, message: "An account with this email already exists" });
    }

    const now = new Date();
    const pending = await PendingRegistration.findOne({ email });
    if (pending && pending.resendAvailableAt > now) {
      return res.status(429).json({ success: false, message: "Please wait before requesting another code", retryAfter: Math.ceil((pending.resendAvailableAt - now) / 1000) });
    }

    const otp = crypto.randomInt(100000, 1000000).toString();
    const passwordHash = await bcrypt.hash(password, 12);
    const otpExpiresAt = new Date(now.getTime() + 5 * 60 * 1000);
    const resendAvailableAt = new Date(now.getTime() + 60 * 1000);

    await PendingRegistration.findOneAndUpdate(
      { email },
      { name, email, passwordHash, businessName, otpHash: hashOtp(otp), otpExpiresAt, resendAvailableAt, attempts: 0, createdAt: now },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    try {
      await sendOtpEmail(email, otp);
    } catch (mailError) {
      await PendingRegistration.deleteOne({ email });
      console.error("Signup OTP email failed:", mailError.message);
      return res.status(503).json({ success: false, message: "Unable to send verification email. Check email configuration and try again." });
    }

    return res.status(200).json({ success: true, message: "Verification code sent to your email", email, expiresIn: 300, resendAfter: 60 });
  } catch (error) {
    console.error("Signup error:", error.message);
    return res.status(500).json({ success: false, message: "Unable to start signup" });
  }
};

const verifyOtp = async (req, res) => {
  try {
    const email = (req.body.email || "").trim().toLowerCase();
    const otp = String(req.body.otp || "").trim();
    if (!email || !/^\d{6}$/.test(otp)) {
      return res.status(400).json({ success: false, message: "Enter the email address and 6-digit verification code" });
    }

    const pending = await PendingRegistration.findOne({ email });
    if (!pending) return res.status(400).json({ success: false, message: "Verification request not found. Please sign up again." });
    if (pending.otpExpiresAt <= new Date()) {
      await PendingRegistration.deleteOne({ _id: pending._id });
      return res.status(400).json({ success: false, message: "Verification code expired. Please sign up again." });
    }
    if (pending.attempts >= 5) {
      await PendingRegistration.deleteOne({ _id: pending._id });
      return res.status(429).json({ success: false, message: "Too many incorrect attempts. Please sign up again." });
    }

    if (hashOtp(otp) !== pending.otpHash) {
      pending.attempts += 1;
      await pending.save();
      return res.status(400).json({ success: false, message: "Incorrect verification code", attemptsRemaining: Math.max(0, 5 - pending.attempts) });
    }

    if (await User.exists({ email })) {
      await PendingRegistration.deleteOne({ _id: pending._id });
      return res.status(409).json({ success: false, message: "An account with this email already exists. Please sign in." });
    }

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
        return res.status(409).json({ success: false, message: "An account with this email already exists. Please sign in." });
      }
      throw creationError;
    }

    await PendingRegistration.deleteOne({ _id: pending._id });
    const business = await Business.findById(user.businessId).select("name").lean();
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
    return res.status(500).json({ success: false, message: "Unable to verify email and create account" });
  }
};

const resendOtp = async (req, res) => {
  try {
    const email = (req.body.email || "").trim().toLowerCase();
    if (!email) return res.status(400).json({ success: false, message: "Email is required" });
    const pending = await PendingRegistration.findOne({ email });
    if (!pending) return res.status(404).json({ success: false, message: "Signup request not found. Please sign up again." });
    const now = new Date();
    if (pending.resendAvailableAt > now) {
      return res.status(429).json({ success: false, message: "Please wait before requesting another code", retryAfter: Math.ceil((pending.resendAvailableAt - now) / 1000) });
    }

    const otp = crypto.randomInt(100000, 1000000).toString();
    pending.otpHash = hashOtp(otp);
    pending.otpExpiresAt = new Date(now.getTime() + 5 * 60 * 1000);
    pending.resendAvailableAt = new Date(now.getTime() + 60 * 1000);
    pending.attempts = 0;
    await pending.save();
    try {
      await sendOtpEmail(email, otp);
    } catch (mailError) {
      console.error("Resend OTP email failed:", mailError.message);
      return res.status(503).json({ success: false, message: "Unable to send verification email. Please try again later." });
    }
    return res.status(200).json({ success: true, message: "A new verification code has been sent", expiresIn: 300, resendAfter: 60 });
  } catch (error) {
    console.error("Resend OTP error:", error.message);
    return res.status(500).json({ success: false, message: "Unable to resend verification code" });
  }
};

const login = async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email?.trim() || !password) {
      return res.status(400).json({ success: false, message: "Email and password are required" });
    }
    const user = await User.findOne({ email: email.trim().toLowerCase() }).select("+password");
    if (!user || !(await bcrypt.compare(password, user.password))) {
      return res.status(401).json({ success: false, message: "Invalid email or password" });
    }
    if (user.isEmailVerified === false) {
      return res.status(403).json({ success: false, message: "Please verify your email before signing in" });
    }
    const business = await Business.findById(user.businessId).select("name").lean();
    return res.status(200).json({
      success: true,
      message: "Login successful",
      token: createToken(user._id),
      user: { id: user._id, name: user.name, email: user.email, businessId: user.businessId, businessName: business?.name || "", role: user.role, createdAt: user.createdAt },
    });
  } catch (error) {
    console.error("Login error:", error.message);
    return res.status(500).json({ success: false, message: "Unable to log in" });
  }
};

const getMe = async (req, res) => {
  try {
    const user = req.user;
    const business = await Business.findById(user.businessId).select("name email businessType address razorpayAccountStatus").lean();
    return res.status(200).json({
      success: true,
      user: {
        id: user._id, name: user.name, email: user.email, phone: user.phone || "", avatar: user.avatar || "",
        businessId: user.businessId, businessName: business?.name || "", businessEmail: business?.email || user.email,
        businessType: business?.businessType || "Wholesale / Distribution", businessAddress: business?.address || "",
        role: user.role, createdAt: user.createdAt,
      },
    });
  } catch (error) {
    console.error("Get me error:", error.message);
    return res.status(500).json({ success: false, message: "Unable to load profile" });
  }
};

const updateMe = async (req, res) => {
  try {
    const userId = req.user._id;
    const businessId = req.user.businessId;
    const { name, fullName, phone, avatar, businessName, businessEmail, businessType, businessAddress } = req.body;
    const effectiveName = fullName || name;
    const userUpdates = {};
    if (effectiveName !== undefined) userUpdates.name = effectiveName.trim();
    if (phone !== undefined) userUpdates.phone = phone.trim();
    if (avatar !== undefined) userUpdates.avatar = avatar;
    const updatedUser = await User.findByIdAndUpdate(userId, userUpdates, { new: true, runValidators: true })
      .select("_id name email phone avatar businessId role createdAt");
    const businessUpdates = {};
    if (businessName !== undefined) businessUpdates.name = businessName.trim();
    if (businessEmail !== undefined) businessUpdates.email = businessEmail.trim().toLowerCase();
    if (businessType !== undefined) businessUpdates.businessType = businessType.trim();
    if (businessAddress !== undefined) businessUpdates.address = businessAddress.trim();
    let updatedBusiness = null;
    if (businessId && Object.keys(businessUpdates).length > 0) {
      updatedBusiness = await Business.findByIdAndUpdate(businessId, businessUpdates, { new: true, runValidators: true }).lean();
    } else if (businessId) {
      updatedBusiness = await Business.findById(businessId).lean();
    }
    return res.status(200).json({
      success: true, message: "Profile updated successfully",
      user: {
        id: updatedUser._id, name: updatedUser.name, email: updatedUser.email, phone: updatedUser.phone || "",
        avatar: updatedUser.avatar || "", businessId: updatedUser.businessId, businessName: updatedBusiness?.name || "",
        businessEmail: updatedBusiness?.email || updatedUser.email, businessType: updatedBusiness?.businessType || "Wholesale / Distribution",
        businessAddress: updatedBusiness?.address || "", role: updatedUser.role, createdAt: updatedUser.createdAt,
      },
    });
  } catch (error) {
    console.error("Update me error:", error.message);
    return res.status(500).json({ success: false, message: error.message || "Unable to update profile" });
  }
};

module.exports = { signup, verifyOtp, resendOtp, login, getMe, updateMe };
