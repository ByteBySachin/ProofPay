
const express = require("express");
const {
  signup,
  verifyOtp,
  resendOtp,
  login,
  getMe,
  updateMe,
} = require("../controllers/authController");
const authMiddleware = require("../middleware/authMiddleware");

const router = express.Router();

// Mandatory email OTP verification before account creation
router.post("/signup", signup);
router.post("/verify-otp", verifyOtp);
router.post("/resend-otp", resendOtp);
router.post("/signup/request-otp", signup);
router.post("/signup/verify-otp", verifyOtp);
router.post("/signup/resend-otp", resendOtp);

router.post("/login", login);
router.get("/me", authMiddleware, getMe);
router.put("/me", authMiddleware, updateMe);

module.exports = router;
