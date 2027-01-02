
const express = require("express");
const cors = require("cors");
const { clerkMiddleware } = require("@clerk/express");

const app = express();

// Middleware
app.use(
  cors({
    origin: [
      "http://localhost:5173",
      "https://proof-pay-omega.vercel.app",
    ],
    credentials: true,
  })
);

// Parse incoming request bodies
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Normalize duplicate slashes (prevents 404 when API base URL has a trailing slash)
app.use((req, res, next) => {
  if (req.url.includes("//")) {
    req.url = req.url.replace(/\/{2,}/g, "/");
  }
  next();
});

// Clerk session verification middleware (activates when both secret and publishable keys are configured;
// authMiddleware also verifies Bearer tokens directly via @clerk/express verifyToken when publishableKey is omitted)
app.use((req, res, next) => {
  const secretKey = (process.env.CLERK_SECRET_KEY || "").trim();
  const publishableKey = (
    process.env.CLERK_PUBLISHABLE_KEY ||
    process.env.VITE_CLERK_PUBLISHABLE_KEY ||
    ""
  ).trim();

  if (!secretKey || !publishableKey) {
    return next();
  }

  return clerkMiddleware({ secretKey, publishableKey })(req, res, next);
});

const { getEmailDiagnostics } = require("./controllers/authController");

// Health check (includes safe boolean-only runtime configuration diagnostics)
app.get("/api/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "ProofPay API is running",
    deploy: {
      commit: (process.env.RENDER_GIT_COMMIT || "").slice(0, 7) || null,
      branch: process.env.RENDER_GIT_BRANCH || null,
    },
    clerk: {
      secretKeyConfigured: Boolean((process.env.CLERK_SECRET_KEY || "").trim()),
      publishableKeyConfigured: Boolean(
        (
          process.env.CLERK_PUBLISHABLE_KEY ||
          process.env.VITE_CLERK_PUBLISHABLE_KEY ||
          ""
        ).trim()
      ),
    },
    email: getEmailDiagnostics(),
  });
});

// Authentication routes
app.use("/api/auth", require("./routes/authRoutes"));

// Dashboard routes
app.use("/api/dashboard", require("./routes/dashboardRoutes"));

// Customer routes
app.use("/api/customers", require("./routes/customerRoutes"));

// Invoice routes
app.use("/api/invoices", require("./routes/invoiceRoutes"));

// Payment routes
app.use("/api/payments", require("./routes/paymentRoutes"));

// 404 handler — must be last
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: "Route not found",
  });
});

module.exports = app;
