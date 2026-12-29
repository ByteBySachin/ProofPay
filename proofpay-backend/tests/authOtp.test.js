const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const bcrypt = require("bcryptjs");
const ResendModule = require("resend");

process.env.JWT_SECRET = "test-jwt-secret-for-proofpay-otp-suite";
process.env.OTP_HASH_SECRET = "test-otp-hmac-secret-for-proofpay";
process.env.RESEND_API_KEY = "re_test_mock_key";
process.env.EMAIL_FROM = "noreply@sachinverma.co.in";

// Capture outbound Resend emails in memory
const sentEmails = [];
ResendModule.Resend.prototype.emails = {};
const OriginalResend = ResendModule.Resend;
function MockResend() {
  return {
    emails: {
      send: async (payload) => {
        if (MockResend.shouldFail) {
          return { data: null, error: { message: "Simulated Resend outage" } };
        }
        const match = payload.text.match(/\b(\d{6})\b/);
        sentEmails.push({ ...payload, otp: match ? match[1] : null });
        return { data: { id: `email_${sentEmails.length}` }, error: null };
      },
    },
  };
}
MockResend.shouldFail = false;
require.cache[require.resolve("resend")].exports = { Resend: MockResend };

// In-memory backing stores for User, Business, and PendingRegistration
const users = new Map();
const businesses = new Map();
const pendingRegistrations = new Map();
let idCounter = 1;
const nextId = () => `507f1f77bcf86cd7994390${String(idCounter++).padStart(2, "0")}`;

const User = require("../src/models/User");
const Business = require("../src/models/Business");
const PendingRegistration = require("../src/models/PendingRegistration");

User.exists = async ({ email }) => (users.has(email) ? { _id: users.get(email)._id } : null);
User.create = async (doc) => {
  if (users.has(doc.email)) {
    const err = new Error("Duplicate email");
    err.code = 11000;
    throw err;
  }
  const record = {
    _id: nextId(),
    role: "owner",
    phone: "",
    avatar: "",
    businessId: null,
    isEmailVerified: doc.isEmailVerified !== undefined ? doc.isEmailVerified : true,
    createdAt: new Date(),
    ...doc,
    async save() {
      users.set(this.email, this);
      return this;
    },
  };
  users.set(record.email, record);
  return record;
};
User.findOne = ({ email }) => ({
  select: async () => {
    const u = users.get(email);
    if (!u) return null;
    // Simulate legacy record without isEmailVerified property defaulting to true via schema
    return {
      ...u,
      isEmailVerified: u.isEmailVerified === undefined ? true : u.isEmailVerified,
    };
  },
});
User.findById = (id) => ({
  select: async () => {
    for (const u of users.values()) {
      if (u._id === id) return u;
    }
    return null;
  },
});
User.findByIdAndDelete = async (id) => {
  for (const [email, u] of users.entries()) {
    if (u._id === id) users.delete(email);
  }
};

Business.create = async (doc) => {
  const record = {
    _id: nextId(),
    businessType: "Wholesale / Distribution",
    address: "",
    razorpayAccountStatus: "not_connected",
    ...doc,
  };
  businesses.set(record._id, record);
  return record;
};
Business.findById = (id) => ({
  select: () => ({
    lean: async () => businesses.get(id) || null,
  }),
  lean: async () => businesses.get(id) || null,
});
Business.deleteMany = async ({ ownerId }) => {
  for (const [id, b] of businesses.entries()) {
    if (b.ownerId === ownerId) businesses.delete(id);
  }
};

const wrapPendingDoc = (doc) =>
  doc
    ? {
        ...doc,
        async save() {
          pendingRegistrations.set(this.email, { ...this });
          return this;
        },
      }
    : null;

PendingRegistration.findOne = ({ email }) => {
  const promise = Promise.resolve(wrapPendingDoc(pendingRegistrations.get(email)));
  promise.select = async () => wrapPendingDoc(pendingRegistrations.get(email));
  return promise;
};
PendingRegistration.findOneAndUpdate = async ({ email }, update) => {
  const existing = pendingRegistrations.get(email) || { _id: nextId() };
  const merged = { ...existing, ...update };
  pendingRegistrations.set(email, merged);
  return wrapPendingDoc(merged);
};
PendingRegistration.updateOne = async (filter, update) => {
  const targetEmail =
    filter.email ||
    [...pendingRegistrations.values()].find((p) => p._id === filter._id)?.email;
  if (targetEmail && pendingRegistrations.has(targetEmail)) {
    pendingRegistrations.set(targetEmail, {
      ...pendingRegistrations.get(targetEmail),
      ...update,
    });
  }
};
PendingRegistration.deleteOne = async (filter) => {
  if (filter.email) pendingRegistrations.delete(filter.email);
  if (filter._id) {
    for (const [email, p] of pendingRegistrations.entries()) {
      if (p._id === filter._id) pendingRegistrations.delete(email);
    }
  }
};

const app = require("../src/app");

let server;
let baseUrl;

const requestJson = (method, path, body, token) =>
  new Promise((resolve, reject) => {
    const payload = body ? JSON.stringify(body) : "";
    const req = http.request(
      `${baseUrl}${path}`,
      {
        method,
        headers: {
          "Content-Type": "application/json",
          "Content-Length": Buffer.byteLength(payload),
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      },
      (res) => {
        let raw = "";
        res.on("data", (chunk) => (raw += chunk));
        res.on("end", () => {
          resolve({
            status: res.statusCode,
            body: raw ? JSON.parse(raw) : {},
          });
        });
      }
    );
    req.on("error", reject);
    if (payload) req.write(payload);
    req.end();
  });

test.before(async () => {
  await new Promise((resolve) => {
    server = app.listen(0, "127.0.0.1", () => {
      baseUrl = `http://127.0.0.1:${server.address().port}`;
      resolve();
    });
  });
});

test.after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  // Restore original Resend export
  require.cache[require.resolve("resend")].exports = { Resend: OriginalResend };
});

test.beforeEach(() => {
  users.clear();
  businesses.clear();
  pendingRegistrations.clear();
  sentEmails.length = 0;
  MockResend.shouldFail = false;
});

test("1. Complete signup -> OTP email -> verification -> account creation -> /me -> login flow", async () => {
  const signupPayload = {
    name: "Aarav Sharma",
    email: "Aarav@Example.com",
    password: "StrongPassword123!",
    businessName: "Sharma Wholesale",
  };

  // Step 1: Start signup -> sends OTP, does NOT create User or Business yet
  const signupRes = await requestJson("POST", "/api/auth/signup", signupPayload);
  assert.equal(signupRes.status, 200);
  assert.equal(signupRes.body.success, true);
  assert.equal(signupRes.body.expiresIn, 300);
  assert.equal(signupRes.body.resendAfter, 60);
  assert.equal(users.size, 0, "User must NOT be created before OTP verification");
  assert.equal(businesses.size, 0, "Business must NOT be created before OTP verification");
  assert.equal(sentEmails.length, 1);

  const deliveredOtp = sentEmails[0].otp;
  assert.match(deliveredOtp, /^\d{6}$/);
  assert.notEqual(
    pendingRegistrations.get("aarav@example.com").otpHash,
    deliveredOtp,
    "OTP must be stored hashed, never in plaintext"
  );

  // Step 2: Verify OTP -> creates User & Business and returns JWT
  const verifyRes = await requestJson("POST", "/api/auth/verify-otp", {
    email: "aarav@example.com",
    otp: deliveredOtp,
  });
  assert.equal(verifyRes.status, 201);
  assert.equal(verifyRes.body.success, true);
  assert.ok(verifyRes.body.token);
  assert.equal(verifyRes.body.user.email, "aarav@example.com");
  assert.equal(verifyRes.body.user.businessName, "Sharma Wholesale");
  assert.equal(users.size, 1);
  assert.equal(businesses.size, 1);
  assert.equal(pendingRegistrations.size, 0, "PendingRegistration cleaned up after verification");

  // Step 3: Load authenticated profile via /api/auth/me
  const meRes = await requestJson("GET", "/api/auth/me", null, verifyRes.body.token);
  assert.equal(meRes.status, 200);
  assert.equal(meRes.body.user.name, "Aarav Sharma");
  assert.equal(meRes.body.user.businessName, "Sharma Wholesale");

  // Step 4: Duplicate signup blocked with 409
  const dupRes = await requestJson("POST", "/api/auth/signup", signupPayload);
  assert.equal(dupRes.status, 409);

  // Step 5: Login with verified account works
  const loginRes = await requestJson("POST", "/api/auth/login", {
    email: "aarav@example.com",
    password: "StrongPassword123!",
  });
  assert.equal(loginRes.status, 200);
  assert.equal(loginRes.body.success, true);
  assert.ok(loginRes.body.token);
});

test("2. Enforces 60-second resend cooldown and allows resend after cooldown expires", async () => {
  const email = "cooldown@example.com";
  await requestJson("POST", "/api/auth/signup", {
    name: "Priya",
    email,
    password: "Password123!",
    businessName: "Priya Traders",
  });
  assert.equal(sentEmails.length, 1);

  // Immediate resend within 60s must return 429
  const earlyResend = await requestJson("POST", "/api/auth/resend-otp", { email });
  assert.equal(earlyResend.status, 429);
  assert.ok(earlyResend.body.retryAfter > 0 && earlyResend.body.retryAfter <= 60);

  // Fast-forward resendAvailableAt past 60s cooldown
  const pending = pendingRegistrations.get(email);
  pending.resendAvailableAt = new Date(Date.now() - 1000);
  pendingRegistrations.set(email, pending);

  const okResend = await requestJson("POST", "/api/auth/resend-otp", { email });
  assert.equal(okResend.status, 200);
  assert.equal(sentEmails.length, 2);
});

test("3. Enforces maximum 5 verification attempts and blocks 6th attempt even with valid OTP", async () => {
  const email = "attempts@example.com";
  await requestJson("POST", "/api/auth/signup", {
    name: "Rohan",
    email,
    password: "Password123!",
    businessName: "Rohan Distributors",
  });
  const realOtp = sentEmails[0].otp;
  const wrongOtp = realOtp === "000000" ? "111111" : "000000";

  for (let i = 1; i <= 4; i++) {
    const res = await requestJson("POST", "/api/auth/verify-otp", {
      email,
      otp: wrongOtp,
    });
    assert.equal(res.status, 400);
    assert.equal(res.body.attemptsRemaining, 5 - i);
  }

  // 5th wrong attempt hits max attempts (429, attemptsRemaining: 0)
  const fifthRes = await requestJson("POST", "/api/auth/verify-otp", {
    email,
    otp: wrongOtp,
  });
  assert.equal(fifthRes.status, 429);
  assert.equal(fifthRes.body.attemptsRemaining, 0);

  // 6th attempt with the REAL OTP must still be rejected
  const sixthRes = await requestJson("POST", "/api/auth/verify-otp", {
    email,
    otp: realOtp,
  });
  assert.equal(sixthRes.status, 429);
  assert.equal(users.size, 0);
  assert.equal(businesses.size, 0);
});

test("4. Enforces 5-minute OTP expiry", async () => {
  const email = "expired@example.com";
  await requestJson("POST", "/api/auth/signup", {
    name: "Neha",
    email,
    password: "Password123!",
    businessName: "Neha Enterprises",
  });
  const realOtp = sentEmails[0].otp;

  // Expire the OTP (> 5 minutes)
  const pending = pendingRegistrations.get(email);
  pending.otpExpiresAt = new Date(Date.now() - 1000);
  pendingRegistrations.set(email, pending);

  const expiredRes = await requestJson("POST", "/api/auth/verify-otp", {
    email,
    otp: realOtp,
  });
  assert.equal(expiredRes.status, 400);
  assert.match(expiredRes.body.message, /expired/i);
  assert.equal(users.size, 0);
  assert.equal(businesses.size, 0);
});

test("5. Preserves existing/legacy users login without isEmailVerified field", async () => {
  const legacyEmail = "legacy@proofpay.com";
  const passwordHash = await bcrypt.hash("LegacyPass123!", 12);
  const biz = await Business.create({
    name: "Legacy Corp",
    ownerId: "legacy_user_1",
    email: legacyEmail,
  });
  users.set(legacyEmail, {
    _id: "legacy_user_1",
    name: "Legacy Owner",
    email: legacyEmail,
    password: passwordHash,
    businessId: biz._id,
    role: "owner",
    // Intentionally omit isEmailVerified to represent pre-existing MongoDB user documents
    isEmailVerified: undefined,
    createdAt: new Date("2025-01-01T00:00:00Z"),
  });

  const loginRes = await requestJson("POST", "/api/auth/login", {
    email: legacyEmail,
    password: "LegacyPass123!",
  });
  assert.equal(loginRes.status, 200);
  assert.equal(loginRes.body.success, true);
  assert.ok(loginRes.body.token);
  assert.equal(loginRes.body.user.businessName, "Legacy Corp");
});

test("6. Rolls back pending registration if Resend email delivery fails", async () => {
  MockResend.shouldFail = true;
  const res = await requestJson("POST", "/api/auth/signup", {
    name: "Fail Case",
    email: "mailfail@example.com",
    password: "Password123!",
    businessName: "Fail Co",
  });
  assert.equal(res.status, 503);
  assert.equal(pendingRegistrations.has("mailfail@example.com"), false);
  assert.equal(users.size, 0);
});
