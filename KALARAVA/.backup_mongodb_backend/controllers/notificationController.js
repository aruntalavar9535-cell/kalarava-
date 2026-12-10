import Notification from "../models/Notification.js";
import Registration from "../models/Registration.js";
import User from "../models/User.js";
import { emitNotificationToUsers } from "../socket/socket.js";
import { ApiError } from "../utils/validators.js";

export const getMyNotifications = async (req, res, next) => {
  try {
    const notifications = await Notification.find({ recipient: req.user._id })
      .populate("relatedEvent", "eventName eventDate venue")
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    res.json(notifications);
  } catch (err) {
    next(err);
  }
};

export const markNotificationAsRead = async (req, res, next) => {
  try {
    const notification = await Notification.findOneAndUpdate(
      { _id: req.params.id, recipient: req.user._id },
      { isRead: true },
      { new: true }
    ).lean();

    if (!notification) {
      throw new ApiError(404, "Notification not found.");
    }

    res.json({ notification });
  } catch (err) {
    next(err);
  }
};

export const markAllNotificationsRead = async (req, res, next) => {
  try {
    await Notification.updateMany(
      { recipient: req.user._id, isRead: false },
      { isRead: true }
    );
    res.json({ message: "All notifications marked as read." });
  } catch (err) {
    next(err);
  }
};

export const sendNotification = async (req, res, next) => {
  try {
    const title = String(req.body?.title || "").trim();
    const message = String(req.body?.message || "").trim();
    const type = String(req.body?.type || "announcement").trim();
    const targetType = String(req.body?.targetType || "all").trim(); // all | selected | event
    const eventId = req.body?.eventId || null;
    const studentIds = Array.isArray(req.body?.studentIds) ? req.body.studentIds : [];

    if (!title || !message) {
      throw new ApiError(400, "Notification title and message are required.");
    }

    let recipientIds = [];

    if (targetType === "all") {
      const students = await User.find({ role: "student", isActive: true }).select("_id").lean();
      recipientIds = students.map((s) => s._id);
    } else if (targetType === "selected") {
      if (!studentIds.length) {
        throw new ApiError(400, "Select at least one student recipient.");
      }
      const students = await User.find({
        _id: { $in: studentIds },
        role: "student",
        isActive: true,
      })
        .select("_id")
        .lean();
      recipientIds = students.map((s) => s._id);
    } else if (targetType === "event") {
      if (!eventId) {
        throw new ApiError(400, "Select an event for event-targeted notifications.");
      }
      const regs = await Registration.find({
        event: eventId,
        registrationStatus: { $ne: "Cancelled" },
      })
        .select("student")
        .lean();
      recipientIds = regs.map((r) => r.student);
    } else {
      throw new ApiError(400, "Invalid notification target type.");
    }

    if (!recipientIds.length) {
      throw new ApiError(404, "No matching recipients found for this notification.");
    }

    const docs = recipientIds.map((rid) => ({
      recipient: rid,
      title,
      message,
      type,
      relatedEvent: eventId || null,
    }));

    const created = await Notification.insertMany(docs);
    emitNotificationToUsers(created);

    res.status(201).json({
      message: `Notification sent to ${created.length} student(s).`,
      sentCount: created.length,
    });
  } catch (err) {
    next(err);
  }
};
