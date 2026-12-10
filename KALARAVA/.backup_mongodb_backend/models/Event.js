import mongoose from "mongoose";

export const EVENT_CATEGORIES = [
  "Technical Events",
  "Cultural Events",
  "Sports Events",
  "Workshops",
  "Seminars",
  "Other Events",
];

export const EVENT_STATUSES = [
  "Upcoming",
  "Registration Open",
  "Registration Closed",
  "Completed",
  "Cancelled",
];

const eventSchema = new mongoose.Schema(
  {
    eventName: {
      type: String,
      required: [true, "Event name is required"],
      trim: true,
      maxlength: 150,
    },
    description: {
      type: String,
      required: [true, "Event description is required"],
      trim: true,
    },
    image: {
      type: String,
      default: "",
    },
    category: {
      type: String,
      enum: EVENT_CATEGORIES,
      required: [true, "Event category is required"],
      index: true,
    },
    eventDate: {
      type: Date,
      required: [true, "Event date is required"],
      index: true,
    },
    eventTime: {
      type: String,
      required: [true, "Event time is required"],
      trim: true,
    },
    venue: {
      type: String,
      required: [true, "Venue is required"],
      trim: true,
    },
    registrationFee: {
      type: Number,
      default: 0,
      min: 0,
    },
    maxParticipants: {
      type: Number,
      required: [true, "Maximum participants is required"],
      min: 1,
    },
    registeredCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    registrationDeadline: {
      type: Date,
      required: [true, "Registration deadline is required"],
    },
    status: {
      type: String,
      enum: EVENT_STATUSES,
      default: "Registration Open",
      index: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
  },
  { timestamps: true }
);

eventSchema.index({ eventDate: 1, status: 1 });
eventSchema.index({ category: 1, eventDate: 1 });

const Event = mongoose.model("Event", eventSchema);
export default Event;
