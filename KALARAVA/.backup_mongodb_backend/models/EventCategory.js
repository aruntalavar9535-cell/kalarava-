import mongoose from "mongoose";

const eventCategorySchema = new mongoose.Schema({
  categoryName: {
    type: String,
    required: true,
    unique: true,
    trim: true,
  },
  description: {
    type: String,
    default: "",
    trim: true,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

const EventCategory = mongoose.model("EventCategory", eventCategorySchema);
export default EventCategory;
