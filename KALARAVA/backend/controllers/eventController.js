import { query, queryOne } from "../config/db.js";
import { emitNotificationToUsers } from "../socket/socket.js";
import { EVENT_CATEGORIES, EVENT_PARTICIPATION_TYPES, EVENT_STATUSES, mapCollege, mapEvent } from "../utils/mappers.js";
import { ApiError } from "../utils/validators.js";

const parseBoolFlag = (val, fallback) => {
  if (val === undefined || val === null || val === "") return fallback;
  if (typeof val === "boolean") return val;
  return String(val).toLowerCase() === "true" || String(val) === "1";
};

const resolveEventParticipationConfig = (body = {}, existing = null) => {
  const hasFlagInputs = body.soloAllowed !== undefined || body.teamAllowed !== undefined;
  let soloAllowed = existing ? Boolean(existing.solo_allowed ?? (existing.participation_type !== "Team")) : true;
  let teamAllowed = existing ? Boolean(existing.team_allowed ?? (existing.participation_type !== "Solo")) : true;
  let participationType = existing?.participation_type || "Both";

  if (hasFlagInputs) {
    soloAllowed = parseBoolFlag(body.soloAllowed, soloAllowed);
    teamAllowed = parseBoolFlag(body.teamAllowed, teamAllowed);
    if (!soloAllowed && !teamAllowed) {
      throw new ApiError(400, "At least Solo Participation or Team Participation must be allowed.");
    }
    participationType = soloAllowed && teamAllowed ? "Both" : soloAllowed ? "Solo" : "Team";
  } else if (body.participationType !== undefined) {
    participationType = String(body.participationType).trim();
    if (!EVENT_PARTICIPATION_TYPES.includes(participationType)) {
      throw new ApiError(400, "Invalid participation type.");
    }
    soloAllowed = participationType !== "Team";
    teamAllowed = participationType !== "Solo";
  }

  const rawMin = body.minTeamMembers !== undefined ? Number(body.minTeamMembers) : Number(existing?.min_team_members || 2);
  const rawMax = body.maxTeamMembers !== undefined ? Number(body.maxTeamMembers) : Number(existing?.max_team_members || 5);
  const minTeamMembers = Number.isFinite(rawMin) ? Math.max(2, Math.trunc(rawMin)) : 2;
  const maxTeamMembers = Number.isFinite(rawMax) ? Math.max(minTeamMembers, Math.trunc(rawMax)) : Math.max(minTeamMembers, 5);
  const teamFeeMode =
    body.teamFeeMode !== undefined
      ? (body.teamFeeMode === "per_member" ? "per_member" : "per_team")
      : (existing?.team_fee_mode || "per_team");

  return { participationType, soloAllowed, teamAllowed, minTeamMembers, maxTeamMembers, teamFeeMode };
};

export const getEventMeta = async (_req, res, next) => {
  try {
    const [departments, categories, colleges] = await Promise.all([
      query("SELECT * FROM departments ORDER BY department_name ASC"),
      query("SELECT * FROM event_categories ORDER BY category_name ASC"),
      query("SELECT * FROM colleges WHERE is_active = 1 ORDER BY id ASC"),
    ]);

    res.json({
      departments: departments.map((d) => ({
        _id: d.id,
        departmentCode: d.department_code,
        departmentName: d.department_name,
        description: d.description,
      })),
      categories: categories.length
        ? categories.map((c) => c.category_name)
        : EVENT_CATEGORIES,
      statuses: EVENT_STATUSES,
      colleges: colleges.map(mapCollege),
    });
  } catch (err) {
    next(err);
  }
};

export const getEvents = async (req, res, next) => {
  try {
    const { search = "", category = "", status = "", collegeId = "" } = req.query;
    const clauses = [];
    const params = [];

    // Multi-college isolation: logged-in students/admins only see their own college unless super_admin
    if (req.user?.role === "student" || req.user?.role === "admin") {
      clauses.push("e.college_id = ?");
      params.push(req.user.collegeId || 1);
    } else if (collegeId) {
      clauses.push("e.college_id = ?");
      params.push(Number(collegeId));
    } else {
      clauses.push("e.is_public = 1");
    }

    if (category && category !== "All") {
      clauses.push("e.category = ?");
      params.push(category);
    }
    if (status && status !== "All") {
      clauses.push("e.status = ?");
      params.push(status);
    }
    if (search.trim()) {
      const like = `%${search.trim()}%`;
      clauses.push("(e.event_name LIKE ? OR e.venue LIKE ? OR e.description LIKE ?)");
      params.push(like, like, like);
    }

    const whereSql = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";

    const rows = await query(
      `SELECT e.*, c.college_name, c.college_code, u.full_name AS creator_name, u.email AS creator_email,
              COALESCE(fb.avg_rating, 0) AS avg_rating, COALESCE(fb.review_count, 0) AS review_count
       FROM events e
       LEFT JOIN colleges c ON c.id = e.college_id
       LEFT JOIN users u ON u.id = e.created_by
       LEFT JOIN (
         SELECT event_id, AVG(rating) AS avg_rating, COUNT(*) AS review_count
         FROM feedback WHERE is_approved = 1 GROUP BY event_id
       ) fb ON fb.event_id = e.id
       ${whereSql}
       ORDER BY e.event_date ASC, e.created_at DESC`,
      params
    );

    res.json(rows.map(mapEvent));
  } catch (err) {
    next(err);
  }
};

export const getEventById = async (req, res, next) => {
  try {
    const row = await queryOne(
      `SELECT e.*, c.college_name, c.college_code, u.full_name AS creator_name, u.email AS creator_email,
              COALESCE(fb.avg_rating, 0) AS avg_rating, COALESCE(fb.review_count, 0) AS review_count
       FROM events e
       LEFT JOIN colleges c ON c.id = e.college_id
       LEFT JOIN users u ON u.id = e.created_by
       LEFT JOIN (
         SELECT event_id, AVG(rating) AS avg_rating, COUNT(*) AS review_count
         FROM feedback WHERE is_approved = 1 GROUP BY event_id
       ) fb ON fb.event_id = e.id
       WHERE e.id = ? LIMIT 1`,
      [req.params.id]
    );

    if (!row) throw new ApiError(404, "Event not found.");

    if (
      (req.user?.role === "student" || req.user?.role === "admin") &&
      Number(row.college_id) !== Number(req.user.collegeId || 1)
    ) {
      throw new ApiError(403, "Access denied: this event belongs to a different college.");
    }

    res.json(mapEvent(row));
  } catch (err) {
    next(err);
  }
};

export const createEvent = async (req, res, next) => {
  try {
    const eventName = String(req.body?.eventName || "").trim();
    const description = String(req.body?.description || "").trim();
    const category = String(req.body?.category || "").trim();
    const eventDate = String(req.body?.eventDate || "").slice(0, 10);
    const eventTime = String(req.body?.eventTime || "").trim();
    const venue = String(req.body?.venue || "").trim();
    const registrationFee = Number(req.body?.registrationFee || 0);
    const maxParticipants = Number(req.body?.maxParticipants || 0);
    const registrationDeadline = String(req.body?.registrationDeadline || "").slice(0, 10);
    const status = String(req.body?.status || "Registration Open").trim();
    const {
      participationType,
      soloAllowed,
      teamAllowed,
      minTeamMembers,
      maxTeamMembers,
      teamFeeMode,
    } = resolveEventParticipationConfig(req.body);
    const targetCollegeId =
      req.user.role === "super_admin" && req.body?.collegeId
        ? Number(req.body.collegeId)
        : req.user.collegeId || 1;

    if (!eventName || !description || !venue || !eventTime || !eventDate || !registrationDeadline) {
      throw new ApiError(400, "All required event fields must be provided.");
    }
    if (!EVENT_CATEGORIES.includes(category)) {
      throw new ApiError(400, "Invalid event category.");
    }
    if (!EVENT_STATUSES.includes(status)) {
      throw new ApiError(400, "Invalid event status.");
    }
    if (!EVENT_PARTICIPATION_TYPES.includes(participationType)) {
      throw new ApiError(400, "Invalid participation type.");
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

    const insertRes = await query(
      `INSERT INTO events
        (college_id, name, event_name, description, image, category, event_date, time_label, event_time, venue, registration_fee, capacity, max_participants, registration_deadline, status, participation_type, solo_allowed, team_allowed, min_team_members, max_team_members, team_fee_mode, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        targetCollegeId,
        eventName,
        eventName,
        description,
        image,
        category,
        eventDate,
        eventTime,
        eventTime,
        venue,
        registrationFee,
        maxParticipants,
        maxParticipants,
        registrationDeadline,
        status,
        participationType,
        soloAllowed ? 1 : 0,
        teamAllowed ? 1 : 0,
        minTeamMembers,
        maxTeamMembers,
        teamFeeMode,
        req.user.id,
      ]
    );

    const createdRow = await queryOne(
      `SELECT e.*, c.college_name, c.college_code
       FROM events e LEFT JOIN colleges c ON c.id = e.college_id
       WHERE e.id = ? LIMIT 1`,
      [insertRes.insertId]
    );

    // Notify students in the same college
    const students = await query(
      "SELECT id FROM users WHERE role = 'student' AND is_active = 1 AND college_id = ?",
      [targetCollegeId]
    );

    if (students.length) {
      const title = `New Event: ${eventName}`;
      const msg = `${eventName} (${category}) on ${eventDate} at ${venue}.`;
      const emitted = [];
      for (const s of students) {
        const nr = await query(
          `INSERT INTO notifications (recipient_id, college_id, title, message, type, related_event_id)
           VALUES (?, ?, ?, ?, 'event', ?)`,
          [s.id, targetCollegeId, title, msg, insertRes.insertId]
        );
        emitted.push({
          _id: nr.insertId,
          recipient: s.id,
          title,
          message: msg,
          type: "event",
          relatedEvent: { _id: insertRes.insertId, eventName },
          isRead: false,
          createdAt: new Date().toISOString(),
        });
      }
      emitNotificationToUsers(emitted);
    }

    res.status(201).json({ message: "Event created successfully.", event: mapEvent(createdRow) });
  } catch (err) {
    next(err);
  }
};

const toSqlDate = (val) => {
  if (!val) return null;
  if (val instanceof Date) {
    return Number.isNaN(val.getTime()) ? null : val.toISOString().slice(0, 10);
  }
  const s = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const parsed = new Date(s);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString().slice(0, 10);
};

export const updateEvent = async (req, res, next) => {
  try {
    const existing = await queryOne("SELECT * FROM events WHERE id = ? LIMIT 1", [req.params.id]);
    if (!existing) throw new ApiError(404, "Event not found.");

    if (
      req.user.role === "admin" &&
      Number(existing.college_id) !== Number(req.user.collegeId || 1)
    ) {
      throw new ApiError(403, "You can only manage events for your own college.");
    }

    const eventName = req.body?.eventName !== undefined ? String(req.body.eventName).trim() : (existing.event_name || existing.name);
    const description = req.body?.description !== undefined ? String(req.body.description).trim() : existing.description;
    const category = req.body?.category !== undefined ? String(req.body.category).trim() : existing.category;
    const eventTime = req.body?.eventTime !== undefined ? String(req.body.eventTime).trim() : (existing.event_time || existing.time_label);
    const venue = req.body?.venue !== undefined ? String(req.body.venue).trim() : existing.venue;
    const status = req.body?.status !== undefined ? String(req.body.status).trim() : existing.status;
    const {
      participationType,
      soloAllowed,
      teamAllowed,
      minTeamMembers,
      maxTeamMembers,
      teamFeeMode,
    } = resolveEventParticipationConfig(req.body, existing);
    const eventDate =
      (req.body?.eventDate !== undefined ? toSqlDate(req.body.eventDate) : toSqlDate(existing.event_date)) ||
      "2027-01-01";
    const registrationDeadline =
      (req.body?.registrationDeadline !== undefined
        ? toSqlDate(req.body.registrationDeadline)
        : toSqlDate(existing.registration_deadline)) ||
      eventDate;
    const registrationFee =
      req.body?.registrationFee !== undefined
        ? Math.max(0, Number(req.body.registrationFee) || 0)
        : Number(existing.registration_fee);
    const maxParticipants =
      req.body?.maxParticipants !== undefined
        ? Number(req.body.maxParticipants)
        : Number(existing.max_participants);

    if (maxParticipants < Number(existing.registered_count)) {
      throw new ApiError(
        400,
        `Maximum participants cannot be less than registered count (${existing.registered_count}).`
      );
    }

    const image = req.file
      ? `/uploads/${req.file.filename}`
      : req.body?.imageUrl !== undefined || req.body?.image !== undefined
        ? String(req.body.imageUrl ?? req.body.image).trim()
        : existing.image;

    await query(
      `UPDATE events
       SET name = ?, event_name = ?, description = ?, image = ?, category = ?, event_date = ?, time_label = ?, event_time = ?,
           venue = ?, registration_fee = ?, capacity = ?, max_participants = ?, registration_deadline = ?, status = ?,
           participation_type = ?, solo_allowed = ?, team_allowed = ?, min_team_members = ?, max_team_members = ?, team_fee_mode = ?
       WHERE id = ?`,
      [
        eventName,
        eventName,
        description,
        image,
        category,
        eventDate,
        eventTime,
        eventTime,
        venue,
        registrationFee,
        maxParticipants,
        maxParticipants,
        registrationDeadline,
        status,
        participationType,
        soloAllowed ? 1 : 0,
        teamAllowed ? 1 : 0,
        minTeamMembers,
        maxTeamMembers,
        teamFeeMode,
        existing.id,
      ]
    );

    const updated = await queryOne(
      `SELECT e.*, c.college_name, c.college_code
       FROM events e LEFT JOIN colleges c ON c.id = e.college_id
       WHERE e.id = ? LIMIT 1`,
      [existing.id]
    );

    const regs = await query(
      "SELECT student_id FROM registrations WHERE event_id = ? AND registration_status != 'Cancelled'",
      [existing.id]
    );

    if (regs.length) {
      const isCancelled = existing.status !== "Cancelled" && status === "Cancelled";
      const title = isCancelled ? `Event Cancelled: ${eventName}` : `Event Updated: ${eventName}`;
      const msg = isCancelled
        ? `${eventName} has been cancelled.`
        : `Details or status for ${eventName} were updated (Status: ${status}).`;
      const type = isCancelled ? "cancellation" : "event";

      const emitted = [];
      for (const r of regs) {
        const nr = await query(
          `INSERT INTO notifications (recipient_id, college_id, title, message, type, related_event_id)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [r.student_id, existing.college_id, title, msg, type, existing.id]
        );
        emitted.push({
          _id: nr.insertId,
          recipient: r.student_id,
          title,
          message: msg,
          type,
          relatedEvent: { _id: existing.id, eventName },
          isRead: false,
          createdAt: new Date().toISOString(),
        });
      }
      emitNotificationToUsers(emitted);
    }

    res.json({ message: "Event updated successfully.", event: mapEvent(updated) });
  } catch (err) {
    next(err);
  }
};

export const deleteEvent = async (req, res, next) => {
  try {
    const existing = await queryOne("SELECT * FROM events WHERE id = ? LIMIT 1", [req.params.id]);
    if (!existing) throw new ApiError(404, "Event not found.");

    if (
      req.user.role === "admin" &&
      Number(existing.college_id) !== Number(req.user.collegeId || 1)
    ) {
      throw new ApiError(403, "You can only delete events for your own college.");
    }

    const regs = await query(
      "SELECT student_id FROM registrations WHERE event_id = ? AND registration_status != 'Cancelled'",
      [existing.id]
    );

    if (regs.length) {
      const title = `Event Removed: ${existing.event_name}`;
      const msg = `${existing.event_name} has been removed from the schedule.`;
      const emitted = [];
      for (const r of regs) {
        const nr = await query(
          `INSERT INTO notifications (recipient_id, college_id, title, message, type)
           VALUES (?, ?, ?, ?, 'cancellation')`,
          [r.student_id, existing.college_id, title, msg]
        );
        emitted.push({
          _id: nr.insertId,
          recipient: r.student_id,
          title,
          message: msg,
          type: "cancellation",
          isRead: false,
          createdAt: new Date().toISOString(),
        });
      }
      emitNotificationToUsers(emitted);
    }

    await query("DELETE FROM events WHERE id = ?", [existing.id]);
    res.json({ message: "Event deleted successfully." });
  } catch (err) {
    next(err);
  }
};
