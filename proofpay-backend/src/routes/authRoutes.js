const express = require("express");
const { login, getMe, updateMe } = require("../controllers/authController");
const { requestSignupOtp, verifySignupOtp } = require("../controllers/signupOtpController");
const authMiddleware = require("../middleware/authMiddleware");

const router = express.Router();

// New accounts must complete email verification before account creation.
router.post("/signup/request-otp", requestSignupOtp);
router.post("/signup/verify-otp", verifySignupOtp);
router.post("/login", login);
router.get("/me", authMiddleware, getMe);
router.put("/me", authMiddleware, updateMe);

module.exports = router;
