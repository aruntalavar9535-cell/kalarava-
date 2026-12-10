import { query, queryOne } from "../config/db.js";
import { emitNotificationToUsers } from "../socket/socket.js";
import { mapNotification } from "../utils/mappers.js";
import { ApiError } from "../utils/validators.js";

export const getMyNotifications = async (req, res, next) => {
  try {
    const rows = await query(
      `SELECT n.*, e.event_name, e.event_date, e.venue
       FROM notifications n
       LEFT JOIN events e ON e.id = n.related_event_id
       WHERE n.recipient_id = ?
       ORDER BY n.created_at DESC
       LIMIT 60`,
      [req.user.id]
    );
    res.json(rows.map(mapNotification));
  } catch (err) {
    next(err);
  }
};

export const markNotificationAsRead = async (req, res, next) => {
  try {
    const existing = await queryOne(
      "SELECT id FROM notifications WHERE id = ? AND recipient_id = ? LIMIT 1",
      [req.params.id, req.user.id]
    );
    if (!existing) throw new ApiError(404, "Notification not found.");

    await query("UPDATE notifications SET is_read = 1 WHERE id = ?", [existing.id]);
    const row = await queryOne("SELECT * FROM notifications WHERE id = ?", [existing.id]);
    res.json({ notification: mapNotification(row) });
  } catch (err) {
    next(err);
  }
};

export const markAllNotificationsRead = async (req, res, next) => {
  try {
    await query("UPDATE notifications SET is_read = 1 WHERE recipient_id = ? AND is_read = 0", [
      req.user.id,
    ]);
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
    const targetType = String(req.body?.targetType || "all").trim();
    const eventId = req.body?.eventId ? Number(req.body.eventId) : null;
    const studentIds = Array.isArray(req.body?.studentIds) ? req.body.studentIds.map(Number) : [];
    const collegeId = req.user.collegeId || 1;

    if (!title || !message) {
      throw new ApiError(400, "Notification title and message are required.");
    }

    let recipients = [];

    if (targetType === "all") {
      if (req.user.role === "super_admin") {
        recipients = await query("SELECT id, college_id FROM users WHERE role = 'student' AND is_active = 1");
      } else {
        recipients = await query(
          "SELECT id, college_id FROM users WHERE role = 'student' AND is_active = 1 AND college_id = ?",
          [collegeId]
        );
      }
    } else if (targetType === "selected") {
      if (!studentIds.length) throw new ApiError(400, "Select at least one student.");
      const placeholders = studentIds.map(() => "?").join(",");
      if (req.user.role === "super_admin") {
        recipients = await query(
          `SELECT id, college_id FROM users WHERE role = 'student' AND is_active = 1 AND id IN (${placeholders})`,
          studentIds
        );
      } else {
        recipients = await query(
          `SELECT id, college_id FROM users WHERE role = 'student' AND is_active = 1 AND college_id = ? AND id IN (${placeholders})`,
          [collegeId, ...studentIds]
        );
      }
    } else if (targetType === "event") {
      if (!eventId) throw new ApiError(400, "Select an event.");
      recipients = await query(
        `SELECT r.student_id AS id, r.college_id
         FROM registrations r
         WHERE r.event_id = ? AND r.registration_status != 'Cancelled'
           ${req.user.role === "admin" ? "AND r.college_id = ?" : ""}`,
        req.user.role === "admin" ? [eventId, collegeId] : [eventId]
      );
    } else {
      throw new ApiError(400, "Invalid target type.");
    }

    if (!recipients.length) {
      throw new ApiError(404, "No matching recipients found.");
    }

    const emitted = [];
    for (const r of recipients) {
      const ins = await query(
        `INSERT INTO notifications (recipient_id, college_id, title, message, type, related_event_id)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [r.id, r.college_id || collegeId, title, message, type, eventId]
      );
      emitted.push({
        _id: ins.insertId,
        recipient: r.id,
        title,
        message,
        type,
        relatedEvent: eventId ? { _id: eventId } : null,
        isRead: false,
        createdAt: new Date().toISOString(),
      });
    }

    emitNotificationToUsers(emitted);

    res.status(201).json({
      message: `Notification sent to ${emitted.length} student(s).`,
      sentCount: emitted.length,
    });
  } catch (err) {
    next(err);
  }
};
