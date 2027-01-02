const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const jwt = require("jsonwebtoken");

process.env.JWT_SECRET = "legacy-jwt-secret-must-not-bypass-clerk";
process.env.CLERK_SECRET_KEY = "sk_test_mock_clerk_secret";
process.env.CLERK_PUBLISHABLE_KEY = "pk_test_Y2xlcmsuZXhhbXBsZS5jb20k";
process.env.CLERK_TELEMETRY_DISABLED = "true";

// In-memory stores for User, Business, and Customer
const usersById = new Map();
const businessesById = new Map();
const customersById = new Map();
const clerkDirectory = new Map();
const validSessionTokens = new Map(); // token -> clerkUserId

let seq = 1;
const makeObjectId = () =>
  `65f1a2b3c4d5e6f7a8b9${String(seq++).padStart(4, "0")}`;

const User = require("../src/models/User");
const Business = require("../src/models/Business");
const Customer = require("../src/models/Customer");
const Invoice = require("../src/models/Invoice");
const authMiddleware = require("../src/middleware/authMiddleware");
const { setClerkClientForTesting } = require("../src/services/clerkSyncService");

const wrapUser = (doc) =>
  doc
    ? {
        ...doc,
        async save() {
          usersById.set(String(this._id), { ...this });
          return this;
        },
      }
    : null;

const matchesQuery = (doc, filter) => {
  for (const [key, val] of Object.entries(filter)) {
    if (key === "_id") {
      if (val && typeof val === "object" && "$ne" in val) {
        if (String(doc._id) === String(val.$ne)) return false;
      } else if (String(doc._id) !== String(val)) {
        return false;
      }
    } else if (doc[key] !== val) {
      return false;
    }
  }
  return true;
};

const queryResult = (value) => {
  const p = Promise.resolve(value);
  p.select = () => {
    const p2 = Promise.resolve(value);
    p2.lean = async () => (value ? { ...value } : null);
    return p2;
  };
  p.lean = async () => (value ? { ...value } : null);
  return p;
};

User.findOne = (filter) => {
  for (const u of usersById.values()) {
    if (matchesQuery(u, filter)) return queryResult(wrapUser(u));
  }
  return queryResult(null);
};

User.findById = (id) => queryResult(wrapUser(usersById.get(String(id)) || null));

User.exists = async (filter) => {
  for (const u of usersById.values()) {
    if (matchesQuery(u, filter)) return { _id: u._id };
  }
  return null;
};

User.create = async (payload) => {
  for (const existing of usersById.values()) {
    if (payload.email && existing.email === payload.email) {
      const err = new Error("Duplicate email");
      err.code = 11000;
      throw err;
    }
    if (payload.clerkUserId && existing.clerkUserId === payload.clerkUserId) {
      const err = new Error("Duplicate clerkUserId");
      err.code = 11000;
      throw err;
    }
  }
  const record = {
    _id: payload._id || makeObjectId(),
    clerkUserId: payload.clerkUserId,
    name: payload.name,
    email: payload.email.toLowerCase(),
    isEmailVerified:
      payload.isEmailVerified !== undefined ? payload.isEmailVerified : true,
    isPhoneVerified: Boolean(payload.isPhoneVerified),
    businessId: payload.businessId || null,
    role: payload.role || "owner",
    phone: payload.phone || "",
    avatar: payload.avatar || "",
    createdAt: new Date(),
  };
  usersById.set(String(record._id), record);
  return wrapUser(record);
};

User.findOneAndUpdate = async (filter, update) => {
  for (const u of usersById.values()) {
    if (matchesQuery(u, filter)) {
      const next = { ...u, ...(update.$set || update) };
      usersById.set(String(next._id), next);
      return wrapUser(next);
    }
  }
  return null;
};

User.findByIdAndUpdate = (id, update) => {
  const existing = usersById.get(String(id));
  if (!existing) return queryResult(null);
  const next = { ...existing, ...(update.$set || update) };
  usersById.set(String(id), next);
  return queryResult(wrapUser(next));
};

Business.create = async (payload) => {
  const record = {
    _id: payload._id || makeObjectId(),
    name: payload.name,
    ownerId: payload.ownerId,
    email: payload.email || "",
    businessType: payload.businessType || "Wholesale / Distribution",
    address: payload.address || "",
    razorpayAccountStatus: "not_connected",
    createdAt: new Date(),
  };
  businessesById.set(String(record._id), record);
  return record;
};

Business.findById = (id) =>
  queryResult(businessesById.get(String(id)) || null);

Business.findByIdAndUpdate = (id, update) => {
  const existing = businessesById.get(String(id));
  if (!existing) return queryResult(null);
  const next = { ...existing, ...(update.$set || update) };
  businessesById.set(String(id), next);
  return queryResult(next);
};

Business.findByIdAndDelete = async (id) => {
  businessesById.delete(String(id));
};

Customer.find = (filter) => {
  const matches = [...customersById.values()].filter(
    (c) => String(c.businessId) === String(filter.businessId)
  );
  return {
    sort: () => ({
      lean: async () => matches,
    }),
    lean: async () => matches,
  };
};

Customer.findOne = async (filter) => {
  for (const c of customersById.values()) {
    if (
      (!filter._id || String(c._id) === String(filter._id)) &&
      (!filter.businessId || String(c.businessId) === String(filter.businessId)) &&
      (!filter.phone || c.phone === filter.phone)
    ) {
      return c;
    }
  }
  return null;
};

Customer.create = async (payload) => {
  const record = {
    _id: makeObjectId(),
    ...payload,
    createdAt: new Date(),
  };
  customersById.set(String(record._id), record);
  return {
    ...record,
    toObject() {
      return { ...record };
    },
  };
};

Invoice.aggregate = async () => [];
Invoice.exists = async () => null;
Invoice.countDocuments = async () => 0;

Customer.findOneAndDelete = async (filter) => {
  for (const [id, c] of customersById.entries()) {
    if (
      String(c._id) === String(filter._id) &&
      String(c.businessId) === String(filter.businessId)
    ) {
      customersById.delete(id);
      return c;
    }
  }
  return null;
};

// Inject deterministic Clerk client & token verifier
setClerkClientForTesting({
  users: {
    getUser: async (clerkUserId) => clerkDirectory.get(clerkUserId) || null,
  },
});

authMiddleware.setTokenVerifierForTesting(async (_req, bearerToken) => {
  if (!bearerToken) return null;
  if (!validSessionTokens.has(bearerToken)) {
    const err = new Error("Invalid or expired Clerk token");
    err.statusCode = 401;
    throw err;
  }
  return validSessionTokens.get(bearerToken);
});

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
  authMiddleware.setTokenVerifierForTesting(null);
  setClerkClientForTesting(null);
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
});

test.beforeEach(() => {
  usersById.clear();
  businessesById.clear();
  customersById.clear();
  clerkDirectory.clear();
  validSessionTokens.clear();
});

test("1. Email OTP Clerk signup & sign-in synchronizes User + Business and rejects forged fields", async () => {
  clerkDirectory.set("user_clerk_email_1", {
    id: "user_clerk_email_1",
    firstName: "Sachin",
    lastName: "Verma",
    imageUrl: "https://img.clerk.com/avatar1.png",
    primaryEmailAddressId: "idn_email_1",
    emailAddresses: [
      {
        id: "idn_email_1",
        emailAddress: "Sachin@Business.com",
        verification: { status: "verified" },
      },
    ],
    phoneNumbers: [],
    unsafeMetadata: { businessName: "Verma Exports" },
  });
  validSessionTokens.set("clerk_sess_email_1", "user_clerk_email_1");

  // Attempt sync while trying to spoof role/userId/email in request body
  const syncRes = await requestJson(
    "POST",
    "/api/auth/sync",
    {
      userId: "attacker_id",
      email: "spoofed@evil.com",
      role: "admin",
      businessName: "Verma Exports",
    },
    "clerk_sess_email_1"
  );

  assert.equal(syncRes.status, 200);
  assert.equal(syncRes.body.needsOnboarding, false);
  assert.equal(syncRes.body.user.clerkUserId, "user_clerk_email_1");
  assert.equal(syncRes.body.user.email, "sachin@business.com");
  assert.equal(syncRes.body.user.role, "owner");
  assert.equal(syncRes.body.user.businessName, "Verma Exports");
  assert.equal(usersById.size, 1);
  assert.equal(businessesById.size, 1);

  // Repeat sign-in sync must NOT create duplicate user or duplicate business
  const repeatSync = await requestJson(
    "POST",
    "/api/auth/sync",
    {},
    "clerk_sess_email_1"
  );
  assert.equal(repeatSync.status, 200);
  assert.equal(usersById.size, 1);
  assert.equal(businessesById.size, 1);
});

test("2. Phone SMS OTP Clerk signup & sign-in works for multiple phone-only users without email collisions", async () => {
  clerkDirectory.set("user_phone_1", {
    id: "user_phone_1",
    firstName: "Rohan",
    lastName: "Patel",
    primaryPhoneNumberId: "ph_1",
    emailAddresses: [],
    phoneNumbers: [
      {
        id: "ph_1",
        phoneNumber: "+919876543210",
        verification: { status: "verified" },
      },
    ],
    unsafeMetadata: { businessName: "Patel Logistics" },
  });
  clerkDirectory.set("user_phone_2", {
    id: "user_phone_2",
    firstName: "Kiran",
    lastName: "Rao",
    primaryPhoneNumberId: "ph_2",
    emailAddresses: [],
    phoneNumbers: [
      {
        id: "ph_2",
        phoneNumber: "+919123456789",
        verification: { status: "verified" },
      },
    ],
    unsafeMetadata: { businessName: "Rao Wholesale" },
  });
  validSessionTokens.set("sess_phone_1", "user_phone_1");
  validSessionTokens.set("sess_phone_2", "user_phone_2");

  const res1 = await requestJson("POST", "/api/auth/sync", {}, "sess_phone_1");
  const res2 = await requestJson("POST", "/api/auth/sync", {}, "sess_phone_2");

  assert.equal(res1.status, 200);
  assert.equal(res2.status, 200);
  assert.equal(res1.body.user.email, "");
  assert.equal(res1.body.user.phone, "+919876543210");
  assert.equal(res1.body.user.isPhoneVerified, true);
  assert.equal(res2.body.user.phone, "+919123456789");
  assert.equal(usersById.size, 2);
  assert.equal(businessesById.size, 2);
});

test("3. Google OAuth new user triggers onboarding gate until Business is created", async () => {
  clerkDirectory.set("user_google_1", {
    id: "user_google_1",
    firstName: "Ananya",
    lastName: "Iyer",
    imageUrl: "https://lh3.googleusercontent.com/a/avatar",
    primaryEmailAddressId: "em_g1",
    emailAddresses: [
      {
        id: "em_g1",
        emailAddress: "ananya@iyerstudio.in",
        verification: { status: "verified" },
      },
    ],
    phoneNumbers: [],
    unsafeMetadata: {},
  });
  validSessionTokens.set("sess_google_1", "user_google_1");

  const syncRes = await requestJson("POST", "/api/auth/sync", {}, "sess_google_1");
  assert.equal(syncRes.status, 200);
  assert.equal(syncRes.body.needsOnboarding, true);
  assert.equal(businessesById.size, 0, "Must not create incomplete Business");

  // Accessing business data route before onboarding returns 403 ONBOARDING_REQUIRED
  const blockedCustomers = await requestJson(
    "GET",
    "/api/customers",
    null,
    "sess_google_1"
  );
  assert.equal(blockedCustomers.status, 403);
  assert.equal(blockedCustomers.body.code, "ONBOARDING_REQUIRED");

  // Complete business onboarding
  const onboardRes = await requestJson(
    "POST",
    "/api/auth/onboarding",
    {
      fullName: "Ananya Iyer",
      businessName: "Iyer Design & Supply",
      businessType: "B2B Services & Agency",
    },
    "sess_google_1"
  );
  assert.equal(onboardRes.status, 200);
  assert.equal(onboardRes.body.needsOnboarding, false);
  assert.equal(onboardRes.body.user.businessName, "Iyer Design & Supply");
  assert.equal(businessesById.size, 1);

  // Protected business route now succeeds
  const okCustomers = await requestJson(
    "GET",
    "/api/customers",
    null,
    "sess_google_1"
  );
  assert.equal(okCustomers.status, 200);
});

test("4. Safely links existing legacy MongoDB user & Business ONLY when email is verified in Clerk", async () => {
  const legacyUserId = makeObjectId();
  const legacyBiz = await Business.create({
    name: "Existing Legacy Traders",
    ownerId: legacyUserId,
    email: "owner@legacytraders.com",
  });
  await User.create({
    _id: legacyUserId,
    name: "Legacy Owner",
    email: "owner@legacytraders.com",
    businessId: legacyBiz._id,
    role: "owner",
  });
  await Customer.create({
    businessId: legacyBiz._id,
    name: "Existing Retailer",
    phone: "9876543210",
    city: "Mumbai",
  });

  // 4a. Unverified email in Clerk MUST NOT link the legacy account
  clerkDirectory.set("clerk_unverified_attacker", {
    id: "clerk_unverified_attacker",
    primaryEmailAddressId: "em_unv",
    emailAddresses: [
      {
        id: "em_unv",
        emailAddress: "owner@legacytraders.com",
        verification: { status: "unverified" },
      },
    ],
    phoneNumbers: [],
  });
  validSessionTokens.set("sess_unverified", "clerk_unverified_attacker");

  const unverifiedRes = await requestJson(
    "POST",
    "/api/auth/sync",
    {},
    "sess_unverified"
  );
  assert.equal(unverifiedRes.status, 403);
  assert.equal(usersById.get(legacyUserId).clerkUserId, undefined);

  // 4b. Verified email in Clerk links existing user and preserves Business + Customers
  clerkDirectory.set("clerk_verified_owner", {
    id: "clerk_verified_owner",
    primaryEmailAddressId: "em_ver",
    emailAddresses: [
      {
        id: "em_ver",
        emailAddress: "owner@legacytraders.com",
        verification: { status: "verified" },
      },
    ],
    phoneNumbers: [],
  });
  validSessionTokens.set("sess_verified_owner", "clerk_verified_owner");

  const linkedRes = await requestJson(
    "POST",
    "/api/auth/sync",
    {},
    "sess_verified_owner"
  );
  assert.equal(linkedRes.status, 200);
  assert.equal(linkedRes.body.needsOnboarding, false);
  assert.equal(String(linkedRes.body.user.id), String(legacyUserId));
  assert.equal(linkedRes.body.user.businessName, "Existing Legacy Traders");
  assert.equal(usersById.size, 1);

  const customersRes = await requestJson(
    "GET",
    "/api/customers",
    null,
    "sess_verified_owner"
  );
  assert.equal(customersRes.status, 200);
  assert.equal(customersRes.body.data.length, 1);
  assert.equal(customersRes.body.data[0].name, "Existing Retailer");
});

test("5. Rejects unauthenticated, invalid Clerk tokens, and legacy JWT_SECRET tokens on protected routes", async () => {
  const legacyJwt = jwt.sign({ userId: "any_user_id" }, process.env.JWT_SECRET, {
    expiresIn: "1d",
  });

  const noTokenRes = await requestJson("GET", "/api/customers");
  assert.equal(noTokenRes.status, 401);

  const invalidClerkRes = await requestJson(
    "GET",
    "/api/customers",
    null,
    "expired_or_invalid_clerk_token"
  );
  assert.equal(invalidClerkRes.status, 401);

  const legacyJwtRes = await requestJson(
    "GET",
    "/api/customers",
    null,
    legacyJwt
  );
  assert.equal(legacyJwtRes.status, 401);
});

test("6. Enforces strict cross-business data isolation and safe profile updates", async () => {
  clerkDirectory.set("clerk_biz_a", {
    id: "clerk_biz_a",
    primaryEmailAddressId: "ea",
    emailAddresses: [
      {
        id: "ea",
        emailAddress: "a@biza.com",
        verification: { status: "verified" },
      },
    ],
    phoneNumbers: [],
    unsafeMetadata: { businessName: "Business Alpha" },
  });
  clerkDirectory.set("clerk_biz_b", {
    id: "clerk_biz_b",
    primaryEmailAddressId: "eb",
    emailAddresses: [
      {
        id: "eb",
        emailAddress: "b@bizb.com",
        verification: { status: "verified" },
      },
    ],
    phoneNumbers: [],
    unsafeMetadata: { businessName: "Business Beta" },
  });
  validSessionTokens.set("sess_a", "clerk_biz_a");
  validSessionTokens.set("sess_b", "clerk_biz_b");

  const syncA = await requestJson("POST", "/api/auth/sync", {}, "sess_a");
  await requestJson("POST", "/api/auth/sync", {}, "sess_b");

  // Business A creates a customer
  const createCustA = await requestJson(
    "POST",
    "/api/customers",
    { name: "Alpha Secret Client", phone: "9988776655", city: "Delhi" },
    "sess_a"
  );
  assert.equal(createCustA.status, 201);
  const alphaCustomerId = createCustA.body.data._id;

  // Business B lists customers -> sees 0 records
  const listB = await requestJson("GET", "/api/customers", null, "sess_b");
  assert.equal(listB.status, 200);
  assert.equal(listB.body.data.length, 0);

  // Business B attempts to delete Business A's customer -> 404 Not Found
  const deleteAttemptB = await requestJson(
    "DELETE",
    `/api/customers/${alphaCustomerId}`,
    null,
    "sess_b"
  );
  assert.equal(deleteAttemptB.status, 404);

  // Business B attempts to hijack Business A's businessId via PUT /api/auth/me -> ignored
  const updateB = await requestJson(
    "PUT",
    "/api/auth/me",
    {
      fullName: "Beta Owner Updated",
      businessName: "Business Beta Prime",
      businessId: syncA.body.user.businessId,
      role: "admin",
    },
    "sess_b"
  );
  assert.equal(updateB.status, 200);
  assert.equal(updateB.body.user.name, "Beta Owner Updated");
  assert.equal(updateB.body.user.businessName, "Business Beta Prime");
  assert.notEqual(
    String(updateB.body.user.businessId),
    String(syncA.body.user.businessId)
  );
  assert.equal(updateB.body.user.role, "owner");

  // Sign-out endpoint responds cleanly
  const logoutRes = await requestJson("POST", "/api/auth/logout");
  assert.equal(logoutRes.status, 200);
});
