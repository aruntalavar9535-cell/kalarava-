import { query, queryOne, withTransaction } from "../config/db.js";
import { emitNotificationToUser } from "../socket/socket.js";
import { autoIssueCertificateForRegistration } from "./certificateController.js";
import { ApiError } from "../utils/validators.js";

export const scanQrAttendance = async (req, res, next) => {
  try {
    const raw = String(req.body?.qrData || "").trim();
    if (!raw) throw new ApiError(400, "QR data or registration code is required.");

    let registrationCode = raw;
    let qrToken = null;
    try {
      const parsed = JSON.parse(raw);
      if (parsed.registrationCode) registrationCode = String(parsed.registrationCode).trim();
      if (parsed.qrToken) qrToken = String(parsed.qrToken).trim();
    } catch {
      // treat raw as registrationCode or qrToken
    }

    const reg = await queryOne(
      `SELECT r.*, u.full_name, u.usn, u.email, u.department,
              e.event_name, e.event_date, e.venue
       FROM registrations r
       JOIN users u ON u.id = r.student_id
       JOIN events e ON e.id = r.event_id
       WHERE r.registration_code = ? OR r.qr_token = ?
       LIMIT 1`,
      [registrationCode, qrToken || raw]
    );

    if (!reg) {
      throw new ApiError(404, "Invalid QR code: matching registration not found.");
    }

    if (
      req.user.role === "admin" &&
      Number(reg.college_id) !== Number(req.user.collegeId || 1)
    ) {
      throw new ApiError(403, "This QR pass belongs to a different college.");
    }

    if (qrToken && reg.qr_token && qrToken !== reg.qr_token) {
      throw new ApiError(400, "QR security token mismatch.");
    }

    if (reg.registration_status === "Cancelled") {
      throw new ApiError(400, "This registration has been cancelled.");
    }

    if (reg.registration_status === "Pending Payment") {
      throw new ApiError(400, "Payment is pending for this registration. Verify payment first.");
    }

    const existingAtt = await queryOne(
      "SELECT id, attended_at FROM attendance WHERE registration_id = ? AND attendance_status = 'Present' LIMIT 1",
      [reg.id]
    );

    if (existingAtt || reg.attendance_status === "Present") {
      throw new ApiError(
        409,
        `Duplicate attendance blocked: ${reg.full_name} (${reg.usn}) was already marked Present.`
      );
    }

    await withTransaction(async (conn) => {
      await conn.execute(
        `INSERT INTO attendance (registration_id, student_id, event_id, college_id, attendance_status, scan_method, marked_by)
         VALUES (?, ?, ?, ?, 'Present', 'QR', ?)
         ON DUPLICATE KEY UPDATE attendance_status = 'Present', scan_method = 'QR', marked_by = VALUES(marked_by), attended_at = NOW()`,
        [reg.id, reg.student_id, reg.event_id, reg.college_id, req.user.id]
      );
      await conn.execute(
        "UPDATE registrations SET attendance_status = 'Present', registration_status = 'Completed' WHERE id = ?",
        [reg.id]
      );
    });

    const title = `Attendance Marked: ${reg.event_name}`;
    const message = `Your QR pass (${reg.registration_code}) was verified at ${reg.event_name}. You are now eligible for your certificate and feedback!`;
    const nr = await query(
      `INSERT INTO notifications (recipient_id, college_id, title, message, type, related_event_id)
       VALUES (?, ?, ?, ?, 'registration', ?)`,
      [reg.student_id, reg.college_id, title, message, reg.event_id]
    );
    emitNotificationToUser(reg.student_id, {
      _id: nr.insertId,
      recipient: reg.student_id,
      title,
      message,
      type: "registration",
      isRead: false,
      createdAt: new Date().toISOString(),
    });

    await autoIssueCertificateForRegistration(reg.id, req.user.id);

    res.json({
      message: `Attendance marked Present for ${reg.full_name} (${reg.usn})!`,
      record: {
        registrationCode: reg.registration_code,
        studentName: reg.full_name,
        usn: reg.usn,
        department: reg.department,
        eventName: reg.event_name,
        attendedAt: new Date().toISOString(),
      },
    });
  } catch (err) {
    next(err);
  }
};

export const getEventAttendanceReport = async (req, res, next) => {
  try {
    const eventId = req.params.eventId;
    const collegeId = req.user.role === "super_admin" ? null : req.user.collegeId || 1;

    const clauses = [];
    const params = [];
    if (collegeId) {
      clauses.push("r.college_id = ?");
      params.push(collegeId);
    }
    if (eventId !== "all") {
      clauses.push("r.event_id = ?");
      params.push(Number(eventId));
    }
    clauses.push("r.registration_status != 'Cancelled'");

    const whereSql = `WHERE ${clauses.join(" AND ")}`;

    const rows = await query(
      `SELECT r.id AS registrationRowId, r.registration_code AS registrationCode,
              r.registration_status AS registrationStatus, r.attendance_status AS attendanceStatus,
              u.full_name AS studentName, u.usn, u.email, u.department,
              e.id AS eventId, e.event_name AS eventName, e.event_date AS eventDate,
              a.scan_method AS scanMethod, a.attended_at AS attendedAt
       FROM registrations r
       JOIN users u ON u.id = r.student_id
       JOIN events e ON e.id = r.event_id
       LEFT JOIN attendance a ON a.registration_id = r.id
       ${whereSql}
       ORDER BY COALESCE(a.attended_at, r.created_at) DESC`,
      params
    );

    const totalRegistered = rows.length;
    const totalAttended = rows.filter((r) => r.attendanceStatus === "Present").length;

    res.json({
      totalRegistered,
      totalAttended,
      attendanceRate: totalRegistered ? Math.round((totalAttended / totalRegistered) * 100) : 0,
      records: rows,
    });
  } catch (err) {
    next(err);
  }
};
