import mongoose from "mongoose";

const registrationSchema = new mongoose.Schema({
  registrationId: {
    type: String,
    required: true,
    unique: true,
    trim: true,
  },
  student: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
  },
  event: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Event",
    required: true,
  },
  registrationDate: {
    type: Date,
    default: Date.now,
  },
  paymentStatus: {
    type: String,
    enum: ["Not Required", "Pending", "Paid", "Failed", "Refunded"],
    default: "Not Required",
    index: true,
  },
  registrationStatus: {
    type: String,
    enum: ["Pending Payment", "Confirmed", "Cancelled", "Completed"],
    default: "Confirmed",
    index: true,
  },
  attendanceStatus: {
    type: String,
    enum: ["Pending", "Present", "Absent"],
    default: "Pending",
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

registrationSchema.index({ student: 1, event: 1 }, { unique: true });

const Registration = mongoose.model("Registration", registrationSchema);
export default Registration;
