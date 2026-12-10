import Event, { EVENT_CATEGORIES, EVENT_STATUSES } from "../models/Event.js";
import Department from "../models/Department.js";
import EventCategory from "../models/EventCategory.js";
import Feedback from "../models/Feedback.js";
import Registration from "../models/Registration.js";
import Notification from "../models/Notification.js";
import User from "../models/User.js";
import { emitNotificationToUsers } from "../socket/socket.js";
import { ApiError } from "../utils/validators.js";

export const getEventMeta = async (_req, res, next) => {
  try {
    const [departments, categories] = await Promise.all([
      Department.find().sort({ departmentName: 1 }).lean(),
      EventCategory.find().sort({ categoryName: 1 }).lean(),
    ]);
    res.json({
      departments,
      categories: categories.length
        ? categories.map((c) => c.categoryName)
        : EVENT_CATEGORIES,
      statuses: EVENT_STATUSES,
    });
  } catch (err) {
    next(err);
  }
};

export const submitEventFeedback = async (req, res, next) => {
  try {
    const rating = Number(req.body?.rating);
    const comments = String(req.body?.comments || "").trim();

    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      throw new ApiError(400, "Rating must be between 1 and 5.");
    }

    const reg = await Registration.findOne({
      student: req.user._id,
      event: req.params.id,
      registrationStatus: { $in: ["Confirmed", "Completed"] },
    }).lean();

    if (!reg) {
      throw new ApiError(403, "Only registered students can submit feedback for this event.");
    }

    const feedback = await Feedback.findOneAndUpdate(
      { student: req.user._id, event: req.params.id },
      { rating, comments },
      { upsert: true, new: true, runValidators: true }
    ).populate("student", "fullName department");

    res.status(201).json({ message: "Thank you for your feedback!", feedback });
  } catch (err) {
    next(err);
  }
};

export const getEventFeedback = async (req, res, next) => {
  try {
    const items = await Feedback.find({ event: req.params.id })
      .populate("student", "fullName department")
      .sort({ createdAt: -1 })
      .lean();
    res.json(items);
  } catch (err) {
    next(err);
  }
};

export const getEvents = async (req, res, next) => {
  try {
    const { search = "", category = "", status = "" } = req.query;
    const filter = {};

    if (category && category !== "All") {
      filter.category = category;
    }
    if (status && status !== "All") {
      filter.status = status;
    }
    if (search.trim()) {
      const regex = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      filter.$or = [{ eventName: regex }, { venue: regex }, { description: regex }];
    }

    const events = await Event.find(filter)
      .populate("createdBy", "fullName email")
      .sort({ eventDate: 1, createdAt: -1 })
      .lean();

    res.json(events);
  } catch (err) {
    next(err);
  }
};

export const getEventById = async (req, res, next) => {
  try {
    const event = await Event.findById(req.params.id)
      .populate("createdBy", "fullName email")
      .lean();

    if (!event) {
      throw new ApiError(404, "Event not found.");
    }

    res.json(event);
  } catch (err) {
    next(err);
  }
};

export const createEvent = async (req, res, next) => {
  try {
    const eventName = String(req.body?.eventName || "").trim();
    const description = String(req.body?.description || "").trim();
    const category = String(req.body?.category || "").trim();
    const eventDate = req.body?.eventDate ? new Date(req.body.eventDate) : null;
    const eventTime = String(req.body?.eventTime || "").trim();
    const venue = String(req.body?.venue || "").trim();
    const registrationFee = Number(req.body?.registrationFee || 0);
    const maxParticipants = Number(req.body?.maxParticipants || 0);
    const registrationDeadline = req.body?.registrationDeadline
      ? new Date(req.body.registrationDeadline)
      : null;
    const status = String(req.body?.status || "Registration Open").trim();

    if (!eventName || !description || !venue || !eventTime) {
      throw new ApiError(400, "Event name, description, time, and venue are required.");
    }
    if (!EVENT_CATEGORIES.includes(category)) {
      throw new ApiError(400, "Invalid event category.");
    }
    if (!EVENT_STATUSES.includes(status)) {
      throw new ApiError(400, "Invalid event status.");
    }
    if (!eventDate || Number.isNaN(eventDate.getTime())) {
      throw new ApiError(400, "Valid event date is required.");
    }
    if (!registrationDeadline || Number.isNaN(registrationDeadline.getTime())) {
      throw new ApiError(400, "Valid registration deadline is required.");
    }
    if (Number.isNaN(registrationFee) || registrationFee < 0) {
      throw new ApiError(400, "Registration fee must be 0 or greater.");
    }
    if (!Number.isInteger(maxParticipants) || maxParticipants < 1) {
      throw new ApiError(400, "Maximum participants must be at least 1.");
    }

    const image = req.file
      ? `/uploads/${req.file.filename}`
      : String(req.body?.imageUrl || req.body?.image || "").trim();

    const event = await Event.create({
      eventName,
      description,
      image,
      category,
      eventDate,
      eventTime,
      venue,
      registrationFee,
      maxParticipants,
      registeredCount: 0,
      registrationDeadline,
      status,
      createdBy: req.user._id,
    });

    // Notify all active students of new event announcement
    const students = await User.find({ role: "student", isActive: true }).select("_id").lean();
    if (students.length) {
      const docs = students.map((s) => ({
        recipient: s._id,
        title: `New Event: ${event.eventName}`,
        message: `${event.eventName} (${event.category}) is scheduled at ${event.venue}.`,
        type: "event",
        relatedEvent: event._id,
      }));
      const created = await Notification.insertMany(docs);
      emitNotificationToUsers(created);
    }

    res.status(201).json({ message: "Event created successfully.", event });
  } catch (err) {
    next(err);
  }
};

export const updateEvent = async (req, res, next) => {
  try {
    const event = await Event.findById(req.params.id);
    if (!event) {
      throw new ApiError(404, "Event not found.");
    }

    const prevStatus = event.status;
    const fields = [
      "eventName",
      "description",
      "category",
      "eventTime",
      "venue",
      "status",
    ];
    for (const f of fields) {
      if (req.body?.[f] !== undefined) {
        event[f] = String(req.body[f]).trim();
      }
    }

    if (req.body?.eventDate !== undefined) {
      event.eventDate = new Date(req.body.eventDate);
    }
    if (req.body?.registrationDeadline !== undefined) {
      event.registrationDeadline = new Date(req.body.registrationDeadline);
    }
    if (req.body?.registrationFee !== undefined) {
      event.registrationFee = Math.max(0, Number(req.body.registrationFee) || 0);
    }
    if (req.body?.maxParticipants !== undefined) {
      const maxP = Number(req.body.maxParticipants);
      if (maxP < event.registeredCount) {
        throw new ApiError(
          400,
          `Maximum participants cannot be less than already registered count (${event.registeredCount}).`
        );
      }
      event.maxParticipants = maxP;
    }

    if (req.file) {
      event.image = `/uploads/${req.file.filename}`;
    } else if (req.body?.imageUrl !== undefined || req.body?.image !== undefined) {
      event.image = String(req.body.imageUrl ?? req.body.image).trim();
    }

    await event.save();

    // Notify registered students of event update or cancellation
    const regs = await Registration.find({
      event: event._id,
      registrationStatus: { $ne: "Cancelled" },
    })
      .select("student")
      .lean();

    if (regs.length) {
      const isCancelled = prevStatus !== "Cancelled" && event.status === "Cancelled";
      const docs = regs.map((r) => ({
        recipient: r.student,
        title: isCancelled ? `Event Cancelled: ${event.eventName}` : `Event Updated: ${event.eventName}`,
        message: isCancelled
          ? `${event.eventName} has been cancelled by the administration.`
          : `Details or status for ${event.eventName} were updated (Status: ${event.status}).`,
        type: isCancelled ? "cancellation" : "event",
        relatedEvent: event._id,
      }));
      const created = await Notification.insertMany(docs);
      emitNotificationToUsers(created);
    }

    res.json({ message: "Event updated successfully.", event });
  } catch (err) {
    next(err);
  }
};

export const deleteEvent = async (req, res, next) => {
  try {
    const event = await Event.findById(req.params.id);
    if (!event) {
      throw new ApiError(404, "Event not found.");
    }

    const regs = await Registration.find({
      event: event._id,
      registrationStatus: { $ne: "Cancelled" },
    })
      .select("student")
      .lean();

    if (regs.length) {
      const docs = regs.map((r) => ({
        recipient: r.student,
        title: `Event Removed: ${event.eventName}`,
        message: `${event.eventName} has been removed from the schedule.`,
        type: "cancellation",
      }));
      const created = await Notification.insertMany(docs);
      emitNotificationToUsers(created);
    }

    await Registration.deleteMany({ event: event._id });
    await event.deleteOne();

    res.json({ message: "Event deleted successfully." });
  } catch (err) {
    next(err);
  }
};
