import { query, queryOne } from "../config/db.js";
import { ApiError } from "../utils/validators.js";

export const getEventFeedback = async (req, res, next) => {
  try {
    const eventId = Number(req.params.eventId);
    const reviews = await query(
      `SELECT f.id AS _id, f.rating, f.review_text AS comments, f.created_at AS createdAt,
              u.full_name AS studentName, u.department
       FROM feedback f
       JOIN users u ON u.id = f.student_id
       WHERE f.event_id = ? AND f.is_approved = 1
       ORDER BY f.created_at DESC`,
      [eventId]
    );

    const avgRow = await queryOne(
      "SELECT COALESCE(AVG(rating), 0) AS averageRating, COUNT(*) AS totalReviews FROM feedback WHERE event_id = ? AND is_approved = 1",
      [eventId]
    );

    res.json({
      averageRating: Number(Number(avgRow?.averageRating || 0).toFixed(1)),
      totalReviews: Number(avgRow?.totalReviews || 0),
      reviews: reviews.map((r) => ({
        ...r,
        student: { fullName: r.studentName, department: r.department },
      })),
    });
  } catch (err) {
    next(err);
  }
};

export const submitEventFeedback = async (req, res, next) => {
  try {
    const eventId = Number(req.params.eventId);
    const rating = Number(req.body?.rating);
    const reviewText = String(req.body?.comments || req.body?.reviewText || "").trim();

    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      throw new ApiError(400, "Rating must be between 1 and 5 stars.");
    }

    const reg = await queryOne(
      `SELECT id, college_id, attendance_status, registration_status
       FROM registrations
       WHERE student_id = ? AND event_id = ? AND registration_status != 'Cancelled'
       LIMIT 1`,
      [req.user.id, eventId]
    );

    if (!reg) {
      throw new ApiError(403, "Only registered students can submit feedback for this event.");
    }

    if (reg.attendance_status !== "Present") {
      throw new ApiError(403, "Feedback can only be submitted after attending the event.");
    }

    const existing = await queryOne(
      "SELECT id FROM feedback WHERE student_id = ? AND event_id = ? LIMIT 1",
      [req.user.id, eventId]
    );
    if (existing) {
      throw new ApiError(409, "You have already submitted feedback for this event.");
    }

    const ins = await query(
      `INSERT INTO feedback (student_id, event_id, college_id, rating, review_text, is_approved)
       VALUES (?, ?, ?, ?, ?, 1)`,
      [req.user.id, eventId, reg.college_id, rating, reviewText]
    );

    const created = await queryOne(
      `SELECT f.id AS _id, f.rating, f.review_text AS comments, f.created_at AS createdAt,
              u.full_name AS studentName, u.department
       FROM feedback f JOIN users u ON u.id = f.student_id WHERE f.id = ?`,
      [ins.insertId]
    );

    res.status(201).json({
      message: "Thank you for your feedback!",
      feedback: {
        ...created,
        student: { fullName: created.studentName, department: created.department },
      },
    });
  } catch (err) {
    next(err);
  }
};

export const getMyFeedback = async (req, res, next) => {
  try {
    const rows = await query(
      `SELECT f.id AS _id, f.rating, f.review_text AS comments, f.is_approved AS isApproved,
              f.created_at AS createdAt, e.id AS eventId, e.event_name AS eventName, e.event_date AS eventDate
       FROM feedback f
       JOIN events e ON e.id = f.event_id
       WHERE f.student_id = ?
       ORDER BY f.created_at DESC`,
      [req.user.id]
    );
    res.json(rows);
  } catch (err) {
    next(err);
  }
};

export const getAdminFeedback = async (req, res, next) => {
  try {
    const collegeId = req.user.role === "super_admin" ? null : req.user.collegeId || 1;
    const rows = await query(
      `SELECT f.id AS _id, f.rating, f.review_text AS comments, f.is_approved AS isApproved,
              f.created_at AS createdAt,
              u.full_name AS studentName, u.usn, e.event_name AS eventName
       FROM feedback f
       JOIN users u ON u.id = f.student_id
       JOIN events e ON e.id = f.event_id
       ${collegeId ? "WHERE f.college_id = ?" : ""}
       ORDER BY f.created_at DESC`,
      collegeId ? [collegeId] : []
    );
    res.json(rows);
  } catch (err) {
    next(err);
  }
};

export const moderateFeedback = async (req, res, next) => {
  try {
    const existing = await queryOne("SELECT * FROM feedback WHERE id = ? LIMIT 1", [req.params.id]);
    if (!existing) throw new ApiError(404, "Feedback not found.");

    if (
      req.user.role === "admin" &&
      Number(existing.college_id) !== Number(req.user.collegeId || 1)
    ) {
      throw new ApiError(403, "Cannot moderate feedback from another college.");
    }

    const isApproved = req.body?.isApproved ? 1 : 0;
    await query("UPDATE feedback SET is_approved = ?, moderated_by = ? WHERE id = ?", [
      isApproved,
      req.user.id,
      existing.id,
    ]);
    res.json({
      message: isApproved ? "Review approved and visible." : "Review hidden by moderator.",
    });
  } catch (err) {
    next(err);
  }
};

export const deleteFeedback = async (req, res, next) => {
  try {
    const existing = await queryOne("SELECT * FROM feedback WHERE id = ? LIMIT 1", [req.params.id]);
    if (!existing) throw new ApiError(404, "Feedback not found.");

    if (
      req.user.role === "admin" &&
      Number(existing.college_id) !== Number(req.user.collegeId || 1)
    ) {
      throw new ApiError(403, "Cannot delete feedback from another college.");
    }

    await query("DELETE FROM feedback WHERE id = ?", [existing.id]);
    res.json({ message: "Review deleted." });
  } catch (err) {
    next(err);
  }
};
