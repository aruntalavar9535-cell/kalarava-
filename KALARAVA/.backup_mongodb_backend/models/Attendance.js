import mongoose from "mongoose";

const attendanceSchema = new mongoose.Schema({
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
  registration: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Registration",
    required: true,
    unique: true,
  },
  attendanceStatus: {
    type: String,
    enum: ["Pending", "Present", "Absent"],
    default: "Pending",
  },
  markedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
  },
  attendanceDate: {
    type: Date,
    default: Date.now,
  },
});

attendanceSchema.index({ event: 1, student: 1 });

const Attendance = mongoose.model("Attendance", attendanceSchema);
export default Attendance;
