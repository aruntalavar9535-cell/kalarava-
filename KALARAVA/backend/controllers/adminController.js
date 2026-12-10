import { query, queryOne } from "../config/db.js";
import { mapEvent, mapPayment, mapRegistration, mapUser } from "../utils/mappers.js";
import { ApiError } from "../utils/validators.js";

const getScopeCollegeId = (req) => {
  if (req.user.role === "super_admin") {
    return req.query?.collegeId ? Number(req.query.collegeId) : null;
  }
  return req.user.collegeId || 1;
};

export const getAdminDashboard = async (req, res, next) => {
  try {
    const collegeId = getScopeCollegeId(req);
    const cFilter = collegeId ? "WHERE college_id = ?" : "";
    const cParams = collegeId ? [collegeId] : [];

    const [
      stuRow,
      evRow,
      regRow,
      attRow,
      payPaidRow,
      payPendingRow,
      upcomingRows,
      recentRegRows,
      recentPayRows,
      catRows,
    ] = await Promise.all([
      queryOne(
        `SELECT COUNT(*) AS cnt FROM users WHERE role = 'student' ${collegeId ? "AND college_id = ?" : ""}`,
        cParams
      ),
      queryOne(`SELECT COUNT(*) AS cnt FROM events ${cFilter}`, cParams),
      queryOne(
        `SELECT COUNT(*) AS cnt FROM registrations WHERE registration_status != 'Cancelled' ${collegeId ? "AND college_id = ?" : ""}`,
        cParams
      ),
      queryOne(
        `SELECT COUNT(*) AS cnt FROM attendance WHERE attendance_status = 'Present' ${collegeId ? "AND college_id = ?" : ""}`,
        cParams
      ),
      queryOne(
        `SELECT COUNT(*) AS cnt, COALESCE(SUM(amount), 0) AS revenue FROM payments WHERE payment_status = 'Paid' ${collegeId ? "AND college_id = ?" : ""}`,
        cParams
      ),
      queryOne(
        `SELECT COUNT(*) AS cnt, COALESCE(SUM(amount), 0) AS amount FROM payments WHERE payment_status = 'Pending' ${collegeId ? "AND college_id = ?" : ""}`,
        cParams
      ),
      query(
        `SELECT e.*, c.college_name, c.college_code
         FROM events e LEFT JOIN colleges c ON c.id = e.college_id
         WHERE e.event_date >= CURDATE() AND e.status != 'Cancelled' ${collegeId ? "AND e.college_id = ?" : ""}
         ORDER BY e.event_date ASC LIMIT 5`,
        cParams
      ),
      query(
        `SELECT r.*, u.full_name AS student_name, u.usn AS student_usn, u.department AS student_department,
                e.event_name, e.event_date
         FROM registrations r
         JOIN users u ON u.id = r.student_id
         JOIN events e ON e.id = r.event_id
         ${collegeId ? "WHERE r.college_id = ?" : ""}
         ORDER BY r.created_at DESC LIMIT 6`,
        cParams
      ),
      query(
        `SELECT p.*, u.full_name AS student_name, u.usn AS student_usn, e.event_name
         FROM payments p
         JOIN users u ON u.id = p.student_id
         JOIN events e ON e.id = p.event_id
         ${collegeId ? "WHERE p.college_id = ?" : ""}
         ORDER BY p.created_at DESC LIMIT 5`,
        cParams
      ),
      query(
        `SELECT category AS _id, COUNT(*) AS events, COALESCE(SUM(registered_count), 0) AS registrations
         FROM events ${cFilter}
         GROUP BY category ORDER BY registrations DESC`,
        cParams
      ),
    ]);

    res.json({
      stats: {
        totalStudents: stuRow?.cnt || 0,
        totalEvents: evRow?.cnt || 0,
        totalRegistrations: regRow?.cnt || 0,
        totalAttended: attRow?.cnt || 0,
        successfulPayments: payPaidRow?.cnt || 0,
        pendingPayments: payPendingRow?.cnt || 0,
        totalRevenue: Number(payPaidRow?.revenue || 0),
        upcomingEventsCount: upcomingRows.length,
      },
      upcomingEvents: upcomingRows.map(mapEvent),
      recentRegistrations: recentRegRows.map(mapRegistration),
      recentPayments: recentPayRows.map(mapPayment),
      categoryStats: catRows,
    });
  } catch (err) {
    next(err);
  }
};

export const getAllStudents = async (req, res, next) => {
  try {
    const collegeId = getScopeCollegeId(req);
    const search = String(req.query?.search || "").trim();
    const clauses = ["u.role = 'student'"];
    const params = [];

    if (collegeId) {
      clauses.push("u.college_id = ?");
      params.push(collegeId);
    }
    if (search) {
      const like = `%${search}%`;
      clauses.push("(u.full_name LIKE ? OR u.usn LIKE ? OR u.email LIKE ? OR u.department LIKE ?)");
      params.push(like, like, like, like);
    }

    const rows = await query(
      `SELECT u.*, c.college_name, c.college_code
       FROM users u LEFT JOIN colleges c ON c.id = u.college_id
       WHERE ${clauses.join(" AND ")}
       ORDER BY u.created_at DESC`,
      params
    );
    res.json(rows.map(mapUser));
  } catch (err) {
    next(err);
  }
};

export const toggleStudentStatus = async (req, res, next) => {
  try {
    const student = await queryOne(
      "SELECT * FROM users WHERE id = ? AND role = 'student' LIMIT 1",
      [req.params.id]
    );
    if (!student) throw new ApiError(404, "Student not found.");

    if (
      req.user.role === "admin" &&
      Number(student.college_id) !== Number(req.user.collegeId || 1)
    ) {
      throw new ApiError(403, "Cannot modify students from another college.");
    }

    const nextActive = student.is_active ? 0 : 1;
    await query("UPDATE users SET is_active = ? WHERE id = ?", [nextActive, student.id]);
    const updated = await queryOne(
      `SELECT u.*, c.college_name, c.college_code
       FROM users u LEFT JOIN colleges c ON c.id = u.college_id WHERE u.id = ?`,
      [student.id]
    );
    res.json({
      message: `Student account ${nextActive ? "activated" : "deactivated"}.`,
      student: mapUser(updated),
    });
  } catch (err) {
    next(err);
  }
};

export const updateStudentUsn = async (req, res, next) => {
  try {
    const usn = String(req.body?.usn || "").trim().toUpperCase();
    if (!usn || usn.length < 4) {
      throw new ApiError(400, "USN must be at least 4 characters.");
    }

    const student = await queryOne(
      "SELECT * FROM users WHERE id = ? AND role = 'student' LIMIT 1",
      [req.params.id]
    );
    if (!student) throw new ApiError(404, "Student not found.");

    if (
      req.user.role === "admin" &&
      Number(student.college_id) !== Number(req.user.collegeId || 1)
    ) {
      throw new ApiError(403, "Cannot modify students from another college.");
    }

    const dup = await queryOne("SELECT id FROM users WHERE usn = ? AND id != ? LIMIT 1", [
      usn,
      student.id,
    ]);
    if (dup) throw new ApiError(409, "Another account is already using this USN.");

    await query("UPDATE users SET usn = ? WHERE id = ?", [usn, student.id]);
    const updated = await queryOne(
      `SELECT u.*, c.college_name, c.college_code
       FROM users u LEFT JOIN colleges c ON c.id = u.college_id WHERE u.id = ?`,
      [student.id]
    );
    res.json({ message: `USN updated to ${usn}.`, student: mapUser(updated) });
  } catch (err) {
    next(err);
  }
};

export const getAdminPayments = async (req, res, next) => {
  try {
    const collegeId = getScopeCollegeId(req);
    const rows = await query(
      `SELECT p.*,
              u.full_name AS student_name, u.usn AS student_usn, u.email AS student_email, u.department AS student_department,
              e.event_name, e.category AS event_category, e.event_date,
              r.registration_code, r.registration_status
       FROM payments p
       JOIN users u ON u.id = p.student_id
       JOIN events e ON e.id = p.event_id
       JOIN registrations r ON r.id = p.registration_id
       ${collegeId ? "WHERE p.college_id = ?" : ""}
       ORDER BY p.created_at DESC`,
      collegeId ? [collegeId] : []
    );
    res.json(rows.map(mapPayment));
  } catch (err) {
    next(err);
  }
};

export const getAdminReports = async (req, res, next) => {
  try {
    const collegeId = getScopeCollegeId(req);
    const from = req.query?.from ? String(req.query.from).slice(0, 10) : null;
    const to = req.query?.to ? String(req.query.to).slice(0, 10) : null;

    const evClauses = [];
    const evParams = [];
    if (collegeId) {
      evClauses.push("e.college_id = ?");
      evParams.push(collegeId);
    }
    if (from) {
      evClauses.push("e.event_date >= ?");
      evParams.push(from);
    }
    if (to) {
      evClauses.push("e.event_date <= ?");
      evParams.push(to);
    }
    const evWhere = evClauses.length ? `WHERE ${evClauses.join(" AND ")}` : "";
    const cWhere = collegeId ? "WHERE college_id = ?" : "";
    const cParams = collegeId ? [collegeId] : [];

    const [
      eventsReport,
      departmentStats,
      paymentStatusBreakdown,
      registrationStatusBreakdown,
      monthlyStats,
      studentParticipation,
      summaryTotals,
    ] = await Promise.all([
      query(
        `SELECT e.id AS _id, e.event_name AS eventName, e.category, e.event_date AS eventDate,
                e.venue, e.registration_fee AS registrationFee, e.max_participants AS maxParticipants,
                e.registered_count AS registeredCount, e.status,
                COUNT(DISTINCT CASE WHEN r.attendance_status = 'Present' THEN r.id END) AS attendedCount,
                COALESCE(SUM(CASE WHEN p.payment_status = 'Paid' THEN p.amount ELSE 0 END), 0) AS revenue
         FROM events e
         LEFT JOIN registrations r ON r.event_id = e.id AND r.registration_status != 'Cancelled'
         LEFT JOIN payments p ON p.event_id = e.id AND p.payment_status = 'Paid'
         ${evWhere}
         GROUP BY e.id
         ORDER BY e.registered_count DESC, e.event_date ASC`,
        evParams
      ),
      query(
        `SELECT department AS _id, COUNT(*) AS students
         FROM users WHERE role = 'student' ${collegeId ? "AND college_id = ?" : ""}
         GROUP BY department ORDER BY students DESC`,
        cParams
      ),
      query(
        `SELECT payment_status AS _id, COUNT(*) AS count, COALESCE(SUM(amount), 0) AS amount
         FROM payments ${cWhere} GROUP BY payment_status`,
        cParams
      ),
      query(
        `SELECT registration_status AS _id, COUNT(*) AS count
         FROM registrations ${cWhere} GROUP BY registration_status`,
        cParams
      ),
      query(
        `SELECT DATE_FORMAT(e.event_date, '%Y-%m') AS month,
                COUNT(DISTINCT e.id) AS eventsCount,
                COALESCE(SUM(e.registered_count), 0) AS registrationsCount
         FROM events e ${evWhere}
         GROUP BY DATE_FORMAT(e.event_date, '%Y-%m')
         ORDER BY month ASC`,
        evParams
      ),
      query(
        `SELECT u.id, u.full_name AS fullName, u.usn, u.department,
                COUNT(r.id) AS totalRegistrations,
                SUM(CASE WHEN r.attendance_status = 'Present' THEN 1 ELSE 0 END) AS totalAttended
         FROM users u
         LEFT JOIN registrations r ON r.student_id = u.id AND r.registration_status != 'Cancelled'
         WHERE u.role = 'student' ${collegeId ? "AND u.college_id = ?" : ""}
         GROUP BY u.id
         ORDER BY totalAttended DESC, totalRegistrations DESC
         LIMIT 20`,
        cParams
      ),
      queryOne(
        `SELECT
           (SELECT COUNT(*) FROM events e ${evWhere}) AS totalEvents,
           (SELECT COUNT(*) FROM registrations ${cWhere}) AS totalRegistrations,
           (SELECT COUNT(*) FROM attendance WHERE attendance_status = 'Present' ${collegeId ? "AND college_id = ?" : ""}) AS totalAttended,
           (SELECT COALESCE(SUM(amount), 0) FROM payments WHERE payment_status = 'Paid' ${collegeId ? "AND college_id = ?" : ""}) AS totalRevenue,
           (SELECT COUNT(*) FROM payments WHERE payment_status = 'Paid' ${collegeId ? "AND college_id = ?" : ""}) AS successfulPayments,
           (SELECT COUNT(*) FROM payments WHERE payment_status = 'Pending' ${collegeId ? "AND college_id = ?" : ""}) AS pendingPayments`,
        [...evParams, ...cParams, ...cParams, ...cParams, ...cParams, ...cParams]
      ),
    ]);

    res.json({
      summary: summaryTotals || {},
      eventsReport,
      popularEvents: eventsReport.slice(0, 5),
      departmentStats,
      paymentStatusBreakdown,
      registrationStatusBreakdown,
      monthlyStats,
      studentParticipation,
    });
  } catch (err) {
    next(err);
  }
};
