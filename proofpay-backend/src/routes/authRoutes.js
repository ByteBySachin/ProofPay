const express = require("express");
const {
  signup,
  verifyOtp,
  resendOtp,
  login,
  syncAuthUser,
  completeOnboarding,
  logoutSession,
  getMe,
  updateMe,
} = require("../controllers/authController");
const authMiddleware = require("../middleware/authMiddleware");
const { requireClerkUser } = authMiddleware;

const router = express.Router();

// Clerk-authenticated user synchronization, onboarding, and profile routes
router.post("/sync", requireClerkUser, syncAuthUser);
router.post("/onboarding", requireClerkUser, completeOnboarding);
router.post("/logout", logoutSession);
router.get("/me", requireClerkUser, getMe);
router.put("/me", requireClerkUser, updateMe);

// Legacy endpoints retained for reference (protected workspace routes strictly enforce Clerk sessions)
router.post("/signup", signup);
router.post("/verify-otp", verifyOtp);
router.post("/resend-otp", resendOtp);
router.post("/signup/request-otp", signup);
router.post("/signup/verify-otp", verifyOtp);
router.post("/signup/resend-otp", resendOtp);
router.post("/login", login);

module.exports = router;
