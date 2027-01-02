const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
  {
    clerkUserId: {
      type: String,
      trim: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      unique: true,
    },
    password: {
      type: String,
      required: function () {
        return !this.clerkUserId;
      },
      select: false,
    },
    // Missing values on legacy users default to true for backward compatibility.
    isEmailVerified: {
      type: Boolean,
      default: true,
    },
    isPhoneVerified: {
      type: Boolean,
      default: false,
    },
    businessId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Business",
      default: null,
    },
    role: {
      type: String,
      enum: ["owner", "admin", "member"],
      default: "owner",
    },
    phone: {
      type: String,
      default: "",
      trim: true,
    },
    avatar: {
      type: String,
      default: "",
    },
  },
  { timestamps: true }
);

// Uniquely index clerkUserId only when present as a string so existing legacy users without clerkUserId are unaffected.
userSchema.index(
  { clerkUserId: 1 },
  {
    unique: true,
    partialFilterExpression: { clerkUserId: { $type: "string" } },
  }
);

module.exports = mongoose.model("User", userSchema);
