import mongoose from "mongoose";

const paymentSettingsSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      default: "default",
      unique: true,
    },
    adminPhone: {
      type: String,
      trim: true,
      default: "",
    },
    upiId: {
      type: String,
      trim: true,
      default: "",
    },
    accountName: {
      type: String,
      trim: true,
      default: "KALARAVA Admin",
    },
    instructions: {
      type: String,
      trim: true,
      default: "Send the event fee via UPI/PhonePe/GPay to the admin number and enter your UTR / Transaction ID for verification.",
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
  },
  { timestamps: true }
);

const PaymentSettings = mongoose.model("PaymentSettings", paymentSettingsSchema);
export default PaymentSettings;
