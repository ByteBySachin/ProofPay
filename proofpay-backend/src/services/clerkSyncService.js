const { createClerkClient } = require("@clerk/express");
const User = require("../models/User");
const Business = require("../models/Business");

const PHONE_ONLY_EMAIL_REGEX = /^clerk_[^@]+@phone\.proofpay\.local$/i;

const isPlaceholderEmail = (email) =>
  PHONE_ONLY_EMAIL_REGEX.test(String(email || "").trim());

const toPlaceholderEmail = (clerkUserId) =>
  `clerk_${String(clerkUserId).trim().toLowerCase()}@phone.proofpay.local`;

let customClerkClient = null;

const setClerkClientForTesting = (client) => {
  customClerkClient = client;
};

const getClerkClient = () => {
  if (customClerkClient) return customClerkClient;
  const secretKey = (process.env.CLERK_SECRET_KEY || "").trim();
  if (!secretKey) {
    throw new Error("CLERK_SECRET_KEY is not configured");
  }
  const publishableKey = (
    process.env.CLERK_PUBLISHABLE_KEY ||
    process.env.VITE_CLERK_PUBLISHABLE_KEY ||
    ""
  ).trim();

  return createClerkClient({
    secretKey,
    ...(publishableKey ? { publishableKey } : {}),
  });
};

/**
 * Extract ONLY verified email and verified phone claims from an authoritative Clerk User record.
 * Never links or trusts unverified email addresses or phone numbers.
 */
const extractVerifiedClerkIdentity = (clerkUser) => {
  const emailList = Array.isArray(clerkUser?.emailAddresses)
    ? clerkUser.emailAddresses
    : [];
  const verifiedEmails = emailList.filter(
    (entry) =>
      entry?.emailAddress && entry?.verification?.status === "verified"
  );
  const primaryVerifiedEmail =
    verifiedEmails.find(
      (entry) => entry.id === clerkUser.primaryEmailAddressId
    ) || verifiedEmails[0];
  const verifiedEmail = primaryVerifiedEmail
    ? primaryVerifiedEmail.emailAddress.trim().toLowerCase()
    : "";

  const phoneList = Array.isArray(clerkUser?.phoneNumbers)
    ? clerkUser.phoneNumbers
    : [];
  const verifiedPhones = phoneList.filter(
    (entry) =>
      entry?.phoneNumber && entry?.verification?.status === "verified"
  );
  const primaryVerifiedPhone =
    verifiedPhones.find(
      (entry) => entry.id === clerkUser.primaryPhoneNumberId
    ) || verifiedPhones[0];
  const verifiedPhone = primaryVerifiedPhone
    ? primaryVerifiedPhone.phoneNumber.trim()
    : "";

  const combinedName = [clerkUser?.firstName, clerkUser?.lastName]
    .filter(Boolean)
    .join(" ")
    .trim();
  const metadataName = String(
    clerkUser?.unsafeMetadata?.fullName || clerkUser?.unsafeMetadata?.name || ""
  ).trim();
  const emailLocalName = verifiedEmail ? verifiedEmail.split("@")[0] : "";

  const derivedName =
    combinedName || metadataName || emailLocalName || "ProofPay User";

  const metadataBusinessName = String(
    clerkUser?.unsafeMetadata?.businessName || ""
  ).trim();

  const avatar = String(clerkUser?.imageUrl || "").trim();

  return {
    verifiedEmail,
    verifiedPhone,
    derivedName,
    metadataBusinessName,
    avatar,
  };
};

const formatUserProfile = (user, business = null) => {
  const displayEmail = isPlaceholderEmail(user?.email)
    ? ""
    : user?.email || "";
  const rawBusinessEmail = business?.email || "";
  const displayBusinessEmail = isPlaceholderEmail(rawBusinessEmail)
    ? displayEmail
    : rawBusinessEmail || displayEmail;

  return {
    id: user._id,
    clerkUserId: user.clerkUserId || null,
    name: user.name,
    email: displayEmail,
    phone: user.phone || "",
    avatar: user.avatar || "",
    isEmailVerified: Boolean(displayEmail) && user.isEmailVerified !== false,
    isPhoneVerified: Boolean(user.isPhoneVerified),
    businessId: user.businessId || null,
    businessName: business?.name || "",
    businessEmail: displayBusinessEmail,
    businessType: business?.businessType || "Wholesale / Distribution",
    businessAddress: business?.address || "",
    role: user.role || "owner",
    needsOnboarding: !user.businessId,
    createdAt: user.createdAt,
  };
};

/**
 * Safely attach or create a Business record for an authenticated user without creating duplicates.
 */
const ensureBusinessForUser = async (
  user,
  { businessName, businessType, businessAddress, verifiedEmail }
) => {
  const trimmedBusinessName = String(businessName || "").trim();
  if (user.businessId || !trimmedBusinessName) {
    return user;
  }

  const businessPayload = {
    name: trimmedBusinessName,
    ownerId: user._id,
  };
  const effectiveEmail =
    verifiedEmail || (!isPlaceholderEmail(user.email) ? user.email : "");
  if (effectiveEmail) {
    businessPayload.email = effectiveEmail;
  }
  if (businessType && String(businessType).trim()) {
    businessPayload.businessType = String(businessType).trim();
  }
  if (businessAddress && String(businessAddress).trim()) {
    businessPayload.address = String(businessAddress).trim();
  }

  const createdBusiness = await Business.create(businessPayload);

  // Atomic conditional assignment prevents duplicate Business associations under concurrent requests.
  const updatedUser = await User.findOneAndUpdate(
    { _id: user._id, businessId: null },
    { $set: { businessId: createdBusiness._id } },
    { returnDocument: "after" }
  );

  if (!updatedUser) {
    await Business.findByIdAndDelete(createdBusiness._id);
    return User.findById(user._id);
  }

  return updatedUser;
};

/**
 * Synchronize a verified Clerk user session with MongoDB User & Business records.
 * - Links existing accounts ONLY when verified email ownership is proven in Clerk.
 * - Never creates duplicate users or duplicate businesses.
 * - Preserves existing Business relationships and roles.
 */
const syncClerkUserWithDatabase = async ({
  clerkUserId,
  requestedName,
  requestedBusinessName,
  requestedBusinessType,
  requestedBusinessAddress,
}) => {
  if (!clerkUserId || typeof clerkUserId !== "string") {
    const err = new Error("Authenticated Clerk user ID is required");
    err.statusCode = 401;
    throw err;
  }

  const clerkClient = getClerkClient();
  const clerkUser = await clerkClient.users.getUser(clerkUserId);

  if (!clerkUser || clerkUser.id !== clerkUserId) {
    const err = new Error("Unable to verify Clerk user identity");
    err.statusCode = 401;
    throw err;
  }

  const {
    verifiedEmail,
    verifiedPhone,
    derivedName,
    metadataBusinessName,
    avatar,
  } = extractVerifiedClerkIdentity(clerkUser);

  if (!verifiedEmail && !verifiedPhone) {
    const err = new Error(
      "A verified email address or verified phone number is required"
    );
    err.statusCode = 403;
    throw err;
  }

  // 1. Check for an already-linked Clerk user first
  let user = await User.findOne({ clerkUserId });

  // 2. If not linked yet, safely link an existing MongoDB user ONLY via verified email
  if (!user && verifiedEmail) {
    const existingByEmail = await User.findOne({ email: verifiedEmail });
    if (existingByEmail) {
      if (
        existingByEmail.clerkUserId &&
        existingByEmail.clerkUserId !== clerkUserId
      ) {
        const err = new Error(
          "An account with this email is already linked to another identity"
        );
        err.statusCode = 409;
        throw err;
      }

      existingByEmail.clerkUserId = clerkUserId;
      existingByEmail.isEmailVerified = true;
      if (verifiedPhone && !existingByEmail.phone) {
        existingByEmail.phone = verifiedPhone;
        existingByEmail.isPhoneVerified = true;
      }
      if (avatar && !existingByEmail.avatar) {
        existingByEmail.avatar = avatar;
      }
      await existingByEmail.save();
      user = existingByEmail;
    }
  }

  // 3. Create a new MongoDB User if no matching verified account exists
  const cleanRequestedName = String(requestedName || "").trim();
  if (!user) {
    const initialName = cleanRequestedName || derivedName || "ProofPay User";
    const dbEmail = verifiedEmail || toPlaceholderEmail(clerkUserId);

    try {
      user = await User.create({
        clerkUserId,
        name: initialName,
        email: dbEmail,
        isEmailVerified: Boolean(verifiedEmail),
        isPhoneVerified: Boolean(verifiedPhone),
        phone: verifiedPhone || "",
        avatar: avatar || "",
        role: "owner",
        businessId: null,
      });
    } catch (createErr) {
      if (createErr.code === 11000) {
        user =
          (await User.findOne({ clerkUserId })) ||
          (verifiedEmail ? await User.findOne({ email: verifiedEmail }) : null);
        if (user && user.clerkUserId && user.clerkUserId !== clerkUserId) {
          const conflictErr = new Error(
            "An account with this email is already linked to another identity"
          );
          conflictErr.statusCode = 409;
          throw conflictErr;
        }
        if (user && !user.clerkUserId) {
          user.clerkUserId = clerkUserId;
          await user.save();
        }
      } else {
        throw createErr;
      }
    }
  } else {
    // Keep verified claims fresh on existing linked user without overwriting custom profile edits
    let dirty = false;
    if (
      verifiedEmail &&
      isPlaceholderEmail(user.email) &&
      !(await User.exists({ _id: { $ne: user._id }, email: verifiedEmail }))
    ) {
      user.email = verifiedEmail;
      user.isEmailVerified = true;
      dirty = true;
    }
    if (verifiedPhone && !user.phone) {
      user.phone = verifiedPhone;
      user.isPhoneVerified = true;
      dirty = true;
    } else if (verifiedPhone && user.phone === verifiedPhone && !user.isPhoneVerified) {
      user.isPhoneVerified = true;
      dirty = true;
    }
    if (avatar && !user.avatar) {
      user.avatar = avatar;
      dirty = true;
    }
    if (
      cleanRequestedName &&
      (!user.name || user.name === "ProofPay User")
    ) {
      user.name = cleanRequestedName;
      dirty = true;
    }
    if (dirty) {
      await user.save();
    }
  }

  // 4. Create & link Business if user has no Business yet and a business name was provided
  const effectiveBusinessName =
    String(requestedBusinessName || "").trim() || metadataBusinessName;
  if (!user.businessId && effectiveBusinessName) {
    user = await ensureBusinessForUser(user, {
      businessName: effectiveBusinessName,
      businessType: requestedBusinessType,
      businessAddress: requestedBusinessAddress,
      verifiedEmail,
    });
  }

  const business = user.businessId
    ? await Business.findById(user.businessId)
        .select("name email businessType address razorpayAccountStatus")
        .lean()
    : null;

  return {
    user,
    business,
    profile: formatUserProfile(user, business),
  };
};

module.exports = {
  isPlaceholderEmail,
  toPlaceholderEmail,
  getClerkClient,
  setClerkClientForTesting,
  extractVerifiedClerkIdentity,
  formatUserProfile,
  ensureBusinessForUser,
  syncClerkUserWithDatabase,
};
