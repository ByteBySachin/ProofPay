const { getAuth, verifyToken } = require("@clerk/express");
const User = require("../models/User");
const { syncClerkUserWithDatabase } = require("../services/clerkSyncService");

let customTokenVerifier = null;

const setTokenVerifierForTesting = (fn) => {
  customTokenVerifier = fn;
};

/**
 * Extract and verify the authenticated Clerk userId from the incoming request.
 * Uses @clerk/express getAuth(req) when clerkMiddleware ran with publishableKey,
 * and falls back to cryptographic @clerk/express verifyToken(bearerToken, { secretKey })
 * when running on a backend-only host where only CLERK_SECRET_KEY is configured.
 *
 * Legacy custom JWT_SECRET tokens are intentionally NOT accepted here.
 */
const resolveAuthenticatedClerkUserId = async (req) => {
  const authHeader = req.headers.authorization || "";
  const bearerToken = authHeader.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : "";

  if (customTokenVerifier) {
    return customTokenVerifier(req, bearerToken);
  }

  // 1. Check @clerk/express getAuth(req) populated by clerkMiddleware()
  try {
    const auth = getAuth(req);
    if (auth?.userId) {
      return auth.userId;
    }
  } catch {
    // clerkMiddleware is bypassed when CLERK_PUBLISHABLE_KEY is not set; verify Bearer token directly below.
  }

  // 2. Cryptographically verify Bearer Clerk session JWT using CLERK_SECRET_KEY
  if (!bearerToken) {
    return null;
  }

  const secretKey = (process.env.CLERK_SECRET_KEY || "").trim();
  if (!secretKey) {
    throw new Error("CLERK_SECRET_KEY is not configured");
  }

  const verifiedPayload = await verifyToken(bearerToken, { secretKey });
  return verifiedPayload?.sub || null;
};

/**
 * Middleware for auth/onboarding endpoints: verifies Clerk session and attaches
 * req.clerkUserId and req.user (synchronizing from Clerk if first request),
 * even if the user has not completed business onboarding yet.
 */
const requireClerkUser = async (req, res, next) => {
  try {
    const clerkUserId = await resolveAuthenticatedClerkUserId(req);

    if (!clerkUserId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    req.clerkUserId = clerkUserId;

    let user = await User.findOne({ clerkUserId }).select(
      "_id clerkUserId name email phone avatar isEmailVerified isPhoneVerified businessId role createdAt"
    );

    if (!user && req.path !== "/sync") {
      const synced = await syncClerkUserWithDatabase({ clerkUserId });
      user = synced.user;
    }

    req.user = user || null;
    req.businessId = user?.businessId || null;

    return next();
  } catch (error) {
    const status = error.statusCode || 401;
    return res.status(status).json({
      success: false,
      message:
        status === 401
          ? "Invalid or expired session token"
          : error.message || "Authentication failed",
    });
  }
};

/**
 * Primary protection middleware for all business workspace routes
 * (/api/dashboard, /api/customers, /api/invoices, /api/payments).
 * Strictly requires BOTH a verified Clerk session AND an associated Business record.
 */
const authMiddleware = async (req, res, next) => {
  try {
    const clerkUserId = await resolveAuthenticatedClerkUserId(req);

    if (!clerkUserId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    req.clerkUserId = clerkUserId;

    let user = await User.findOne({ clerkUserId }).select(
      "_id clerkUserId name email phone avatar isEmailVerified isPhoneVerified businessId role createdAt"
    );

    if (!user) {
      const synced = await syncClerkUserWithDatabase({ clerkUserId });
      user = synced.user;
    }

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Authenticated user not found",
      });
    }

    if (!user.businessId) {
      return res.status(403).json({
        success: false,
        code: "ONBOARDING_REQUIRED",
        message: "Complete business onboarding to access workspace data",
      });
    }

    req.user = user;
    req.businessId = user.businessId;

    return next();
  } catch (error) {
    const status = error.statusCode || 401;
    return res.status(status).json({
      success: false,
      message:
        status === 401
          ? "Invalid or expired session token"
          : error.message || "Authentication failed",
    });
  }
};

authMiddleware.requireClerkUser = requireClerkUser;
authMiddleware.resolveAuthenticatedClerkUserId = resolveAuthenticatedClerkUserId;
authMiddleware.setTokenVerifierForTesting = setTokenVerifierForTesting;

module.exports = authMiddleware;
