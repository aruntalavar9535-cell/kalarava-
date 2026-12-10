import crypto from "crypto";
import QRCode from "qrcode";
import { query, queryOne, withTransaction } from "../config/db.js";
import { emitNotificationToUser } from "../socket/socket.js";
import { autoIssueCertificateForRegistration } from "./certificateController.js";
import { mapRegistration } from "../utils/mappers.js";
import { ApiError, assertTeamNotSolo, parseTeamMembers } from "../utils/validators.js";

const generateRegistrationCode = () =>
  `KLR-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;

const REG_SELECT = `
  SELECT r.*,
         u.full_name AS student_name, u.usn AS student_usn, u.email AS student_email,
         u.department AS student_department, u.semester AS student_semester, u.phone AS student_phone,
         u.team_name AS student_team_name, u.team_logo AS student_team_logo,
         e.event_name, e.category AS event_category, e.event_date, e.event_time,
         e.venue AS event_venue, e.registration_fee AS event_base_fee, e.status AS event_status,
         e.participation_type AS event_participation_type,
         e.solo_allowed AS event_solo_allowed, e.team_allowed AS event_team_allowed,
         e.min_team_members AS event_min_team_members, e.max_team_members AS event_max_team_members,
         e.team_fee_mode AS event_team_fee_mode,
         c.college_name
  FROM registrations r
  JOIN users u ON u.id = r.student_id
  JOIN events e ON e.id = r.event_id
  LEFT JOIN colleges c ON c.id = r.college_id
`;

const computeRegistrationFee = ({ event, participationMode, memberCount }) => {
  const base = Number(event?.registration_fee ?? event?.event_base_fee ?? 0);
  if (base <= 0) return 0;
  return participationMode === "Team" && event?.team_fee_mode === "per_member"
    ? base * (1 + memberCount)
    : base;
};

const enrichAndValidateMembersForEvent = async (conn, { eventId, excludeRegId = 0, members }) => {
  if (!members.length) return [];
  const usns = members.map((m) => m.usn.toUpperCase());
  const ph = usns.map(() => "?").join(",");

  const [conflictTeamRows] = await conn.execute(
    `SELECT UPPER(m.member_usn) AS usn
     FROM registration_team_members m
     JOIN registrations r ON r.id = m.registration_id
     WHERE m.event_id = ? AND r.registration_status != 'Cancelled' AND m.registration_id != ? AND UPPER(m.member_usn) IN (${ph})
     LIMIT 1`,
    [eventId, excludeRegId, ...usns]
  );
  if (conflictTeamRows.length) {
    throw new ApiError(
      409,
      `Student USN "${conflictTeamRows[0].usn}" is already registered in another team for this event.`
    );
  }

  const [conflictLeaderRows] = await conn.execute(
    `SELECT UPPER(u.usn) AS usn
     FROM registrations r
     JOIN users u ON u.id = r.student_id
     WHERE r.event_id = ? AND r.registration_status != 'Cancelled' AND r.id != ? AND UPPER(u.usn) IN (${ph})
     LIMIT 1`,
    [eventId, excludeRegId, ...usns]
  );
  if (conflictLeaderRows.length) {
    throw new ApiError(
      409,
      `Student USN "${conflictLeaderRows[0].usn}" has already registered for this event.`
    );
  }

  const [matchedUsers] = await conn.execute(
    `SELECT id, UPPER(usn) AS usn FROM users WHERE role = 'student' AND UPPER(usn) IN (${ph})`,
    usns
  );
  const byUsn = new Map(matchedUsers.map((row) => [row.usn, row.id]));
  return members.map((m) => ({
    ...m,
    studentId: byUsn.get(m.usn.toUpperCase()) || null,
  }));
};

const syncRegistrationTeamRows = async (conn, { registrationId, eventId, members }) => {
  await conn.execute("DELETE FROM registration_team_members WHERE registration_id = ?", [registrationId]);
  for (const m of members) {
    await conn.execute(
      `INSERT INTO registration_team_members
        (registration_id, event_id, member_student_id, member_name, member_usn, member_department)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [registrationId, eventId, m.studentId || null, m.name, m.usn.toUpperCase(), m.department || ""]
    );
  }
};

export const joinEvent = async (req, res, next) => {
  try {
    const event = await queryOne("SELECT * FROM events WHERE id = ? LIMIT 1", [req.params.eventId]);
    if (!event) throw new ApiError(404, "Event not found.");

    if (Number(event.college_id) !== Number(req.user.collegeId || 1)) {
      throw new ApiError(403, "You can only register for events hosted by your college.");
    }

    if (event.status !== "Registration Open") {
      throw new ApiError(400, `Registration is not open (current status: ${event.status}).`);
    }

    const deadlineEnd = new Date(`${String(event.registration_deadline).slice(0, 10)}T23:59:59Z`);
    if (new Date() > deadlineEnd) {
      throw new ApiError(400, "The registration deadline for this event has passed.");
    }

    const existing = await queryOne(
      `${REG_SELECT} WHERE r.student_id = ? AND r.event_id = ? LIMIT 1`,
      [req.user.id, event.id]
    );

    if (existing && existing.registration_status !== "Cancelled") {
      if (existing.registration_status === "Pending Payment" && Number(existing.registration_fee || event.registration_fee) > 0) {
        return res.status(200).json({
          message: "Complete payment to confirm your registration.",
          requiresPayment: true,
          registration: mapRegistration(existing),
        });
      }
      throw new ApiError(409, "You are already registered for this event.");
    }

    const leaderUsnUpper = String(req.user.usn || "").trim().toUpperCase();
    const existingAsMember = leaderUsnUpper
      ? await queryOne(
          `SELECT r.id
           FROM registration_team_members m
           JOIN registrations r ON r.id = m.registration_id
           WHERE m.event_id = ? AND r.registration_status != 'Cancelled'
             AND (m.member_student_id = ? OR UPPER(m.member_usn) = ?)
           LIMIT 1`,
          [event.id, req.user.id, leaderUsnUpper]
        )
      : null;
    if (existingAsMember) {
      throw new ApiError(409, "You are already listed in a team for this event.");
    }

    const soloAllowed =
      event.solo_allowed !== undefined ? Boolean(event.solo_allowed) : (event.participation_type || "Both") !== "Team";
    const teamAllowed =
      event.team_allowed !== undefined ? Boolean(event.team_allowed) : (event.participation_type || "Both") !== "Solo";

    const rawRequestedMode = String(req.body?.participationMode || "").trim();
    const rawMembersProvided = req.body?.teamMembers !== undefined;
    const parsedRequestMembers = rawMembersProvided
      ? parseTeamMembers(req.body.teamMembers, req.user.usn)
      : [];
    const requestedTeamSignals = Boolean(
      rawRequestedMode === "Team" ||
        String(req.body?.teamName || "").trim() ||
        req.file ||
        parsedRequestMembers.length > 0
    );

    if (!teamAllowed && requestedTeamSignals) {
      throw new ApiError(
        400,
        "This is a solo event. Team member lists and team registration are not allowed for solo events."
      );
    }
    if (!soloAllowed && rawRequestedMode === "Solo") {
      throw new ApiError(400, "Solo participation is not allowed for this team event.");
    }

    const participationMode = !teamAllowed
      ? "Solo"
      : !soloAllowed || requestedTeamSignals
        ? "Team"
        : "Solo";

    let teamName = "";
    let teamLogo = "";
    let teamMembers = [];

    if (participationMode === "Team") {
      teamName = String(req.body?.teamName ?? req.user.teamName ?? "").trim().slice(0, 120);
      teamLogo = req.file ? `/uploads/${req.file.filename}` : String(req.user.teamLogo || "");
      teamMembers = rawMembersProvided
        ? parsedRequestMembers
        : Array.isArray(req.user.teamMembers)
          ? req.user.teamMembers
          : [];
      if (!teamName) {
        throw new ApiError(400, "Team name is required for team registration.");
      }
      assertTeamNotSolo({
        members: teamMembers,
        requireTeam: true,
        minTeamMembers: event.min_team_members || 2,
        maxTeamMembers: event.max_team_members || 5,
      });
    }

    const computedFee = computeRegistrationFee({
      event,
      participationMode,
      memberCount: teamMembers.length,
    });
    const isPaidEvent = computedFee > 0;
    const registrationCode = existing?.registration_code || generateRegistrationCode();
    const qrToken = existing?.qr_token || crypto.randomBytes(16).toString("hex");
    const qrPayload = JSON.stringify({
      type: "KALARAVA_PASS",
      registrationCode,
      qrToken,
      eventId: event.id,
      studentId: req.user.id,
    });
    const qrCodeDataUrl = await QRCode.toDataURL(qrPayload, { width: 260, margin: 2 });

    const regId = await withTransaction(async (conn) => {
      const enrichedMembers =
        participationMode === "Team"
          ? await enrichAndValidateMembersForEvent(conn, {
              eventId: event.id,
              excludeRegId: existing?.id || 0,
              members: teamMembers,
            })
          : [];
      const teamMembersJson = JSON.stringify(enrichedMembers);

      const [updRes] = await conn.execute(
        `UPDATE events
         SET registered_count = registered_count + 1
         WHERE id = ? AND status = 'Registration Open' AND registered_count < max_participants`,
        [event.id]
      );

      if (updRes.affectedRows === 0) {
        throw new ApiError(400, "No seats available or registration closed for this event.");
      }

      let activeRegId;
      if (existing && existing.registration_status === "Cancelled") {
        await conn.execute(
          `UPDATE registrations
           SET registration_status = ?, payment_status = ?, registration_fee = ?, participation_mode = ?, team_leader_id = ?, team_name = ?, team_logo = ?, team_members = ?, qr_token = ?, qr_code_data_url = ?, registration_date = NOW()
           WHERE id = ?`,
          [
            isPaidEvent ? "Pending Payment" : "Confirmed",
            isPaidEvent ? "Pending" : "Not Required",
            computedFee,
            participationMode,
            req.user.id,
            teamName,
            teamLogo,
            teamMembersJson,
            qrToken,
            qrCodeDataUrl,
            existing.id,
          ]
        );
        activeRegId = existing.id;
      } else {
        const [insRes] = await conn.execute(
          `INSERT INTO registrations
            (registration_code, user_id, student_id, team_leader_id, event_id, college_id, registration_fee, participation_mode, team_name, team_logo, team_members, qr_token, qr_code_data_url, status, payment_status, registration_status, attendance_status)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'registered', ?, ?, 'Pending')`,
          [
            registrationCode,
            req.user.id,
            req.user.id,
            req.user.id,
            event.id,
            event.college_id,
            computedFee,
            participationMode,
            teamName,
            teamLogo,
            teamMembersJson,
            qrToken,
            qrCodeDataUrl,
            isPaidEvent ? "Pending" : "Not Required",
            isPaidEvent ? "Pending Payment" : "Confirmed",
          ]
        );
        activeRegId = insRes.insertId;
      }

      await syncRegistrationTeamRows(conn, {
        registrationId: activeRegId,
        eventId: event.id,
        members: enrichedMembers,
      });

      return activeRegId;
    });

    const populated = await queryOne(`${REG_SELECT} WHERE r.id = ? LIMIT 1`, [regId]);

    if (!isPaidEvent) {
      const title = `Registration Confirmed: ${event.event_name}`;
      const message = `You are registered for ${event.event_name} (Pass ID: ${registrationCode}). Your QR code is ready in My Events.`;
      const nr = await query(
        `INSERT INTO notifications (recipient_id, college_id, title, message, type, related_event_id)
         VALUES (?, ?, ?, ?, 'registration', ?)`,
        [req.user.id, event.college_id, title, message, event.id]
      );
      emitNotificationToUser(req.user.id, {
        _id: nr.insertId,
        recipient: req.user.id,
        title,
        message,
        type: "registration",
        relatedEvent: { _id: event.id, eventName: event.event_name },
        isRead: false,
        createdAt: new Date().toISOString(),
      });
    }

    res.status(201).json({
      message: isPaidEvent
        ? "Seat reserved. Please complete payment to confirm your registration."
        : "Successfully registered! Your QR attendance pass is ready.",
      requiresPayment: isPaidEvent,
      registration: mapRegistration(populated),
    });
  } catch (err) {
    next(err);
  }
};

export const getMyRegistrations = async (req, res, next) => {
  try {
    const myUsn = String(req.user.usn || "").trim().toUpperCase();
    const rows = await query(
      `${REG_SELECT}
       WHERE r.student_id = ?
          OR r.team_leader_id = ?
          OR EXISTS (
            SELECT 1 FROM registration_team_members m
            WHERE m.registration_id = r.id
              AND (m.member_student_id = ? OR (? != '' AND UPPER(m.member_usn) = ?))
          )
       ORDER BY r.created_at DESC`,
      [req.user.id, req.user.id, req.user.id, myUsn, myUsn]
    );
    res.json(rows.map(mapRegistration));
  } catch (err) {
    next(err);
  }
};

export const getRegistrationsByEvent = async (req, res, next) => {
  try {
    const clauses = [];
    const params = [];

    if (req.user.role === "admin") {
      clauses.push("r.college_id = ?");
      params.push(req.user.collegeId || 1);
    }
    if (req.params.eventId !== "all") {
      clauses.push("r.event_id = ?");
      params.push(Number(req.params.eventId));
    }

    const whereSql = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
    const rows = await query(`${REG_SELECT} ${whereSql} ORDER BY r.created_at DESC`, params);
    res.json(rows.map(mapRegistration));
  } catch (err) {
    next(err);
  }
};

export const updateRegistrationStatus = async (req, res, next) => {
  try {
    const existing = await queryOne(
      `${REG_SELECT} WHERE r.id = ? LIMIT 1`,
      [req.params.id]
    );
    if (!existing) throw new ApiError(404, "Registration not found.");

    if (
      req.user.role === "admin" &&
      Number(existing.college_id) !== Number(req.user.collegeId || 1)
    ) {
      throw new ApiError(403, "Cannot modify registrations from another college.");
    }

    const { registrationStatus, attendanceStatus } = req.body || {};
    let nextRegStatus = existing.registration_status;
    let nextAttStatus = existing.attendance_status;

    if (registrationStatus) {
      if (!["Pending Payment", "Confirmed", "Cancelled", "Completed"].includes(registrationStatus)) {
        throw new ApiError(400, "Invalid registration status.");
      }
      nextRegStatus = registrationStatus;
      if (existing.registration_status !== "Cancelled" && registrationStatus === "Cancelled") {
        await query(
          "UPDATE events SET registered_count = GREATEST(0, registered_count - 1) WHERE id = ?",
          [existing.event_id]
        );
        await query("DELETE FROM registration_team_members WHERE registration_id = ?", [existing.id]);
      } else if (existing.registration_status === "Cancelled" && registrationStatus !== "Cancelled") {
        await query("UPDATE events SET registered_count = registered_count + 1 WHERE id = ?", [
          existing.event_id,
        ]);
      }
    }

    if (attendanceStatus) {
      if (!["Pending", "Present", "Absent"].includes(attendanceStatus)) {
        throw new ApiError(400, "Invalid attendance status.");
      }
      nextAttStatus = attendanceStatus;
      if (attendanceStatus === "Present") {
        nextRegStatus = "Completed";
        await query(
          `INSERT INTO attendance (registration_id, student_id, event_id, college_id, attendance_status, scan_method, marked_by)
           VALUES (?, ?, ?, ?, 'Present', 'Manual', ?)
           ON DUPLICATE KEY UPDATE attendance_status = 'Present', marked_by = VALUES(marked_by), attended_at = NOW()`,
          [existing.id, existing.student_id, existing.event_id, existing.college_id, req.user.id]
        );
      } else {
        await query(
          `INSERT INTO attendance (registration_id, student_id, event_id, college_id, attendance_status, scan_method, marked_by)
           VALUES (?, ?, ?, ?, ?, 'Manual', ?)
           ON DUPLICATE KEY UPDATE attendance_status = VALUES(attendance_status), marked_by = VALUES(marked_by)`,
          [existing.id, existing.student_id, existing.event_id, existing.college_id, attendanceStatus, req.user.id]
        );
      }
    }

    await query(
      "UPDATE registrations SET registration_status = ?, attendance_status = ? WHERE id = ?",
      [nextRegStatus, nextAttStatus, existing.id]
    );

    if (nextAttStatus === "Present") {
      await autoIssueCertificateForRegistration(existing.id, req.user.id);
    }

    const updated = await queryOne(`${REG_SELECT} WHERE r.id = ? LIMIT 1`, [existing.id]);
    res.json({ message: "Registration updated.", registration: mapRegistration(updated) });
  } catch (err) {
    next(err);
  }
};

export const updateRegistrationTeam = async (req, res, next) => {
  try {
    const reg = await queryOne(
      `SELECT r.*, e.participation_type, e.solo_allowed, e.team_allowed,
              e.min_team_members, e.max_team_members, e.registration_fee AS event_base_fee, e.team_fee_mode
       FROM registrations r
       JOIN events e ON e.id = r.event_id
       WHERE r.id = ? LIMIT 1`,
      [req.params.id]
    );
    if (!reg) throw new ApiError(404, "Registration not found.");
    if (Number(reg.team_leader_id || reg.student_id) !== Number(req.user.id)) {
      throw new ApiError(
        403,
        "Only the Team Leader can edit team name, team logo, or team member list."
      );
    }

    const soloAllowed =
      reg.solo_allowed !== undefined ? Boolean(reg.solo_allowed) : (reg.participation_type || "Both") !== "Team";
    const teamAllowed =
      reg.team_allowed !== undefined ? Boolean(reg.team_allowed) : (reg.participation_type || "Both") !== "Solo";

    if (!teamAllowed) {
      throw new ApiError(
        400,
        "This is a solo event. Team member lists and team logos are not allowed for solo events."
      );
    }

    const requestedMode =
      req.body?.participationMode === "Solo" && soloAllowed ? "Solo" : "Team";

    if (requestedMode === "Solo") {
      if (reg.payment_status === "Paid" && reg.team_fee_mode === "per_member") {
        throw new ApiError(400, "Cannot change participation mode after per-member payment is verified.");
      }
      const soloFee = Number(reg.event_base_fee || 0);
      await withTransaction(async (conn) => {
        await conn.execute(
          "UPDATE registrations SET participation_mode = 'Solo', team_name = '', team_logo = '', team_members = '[]', registration_fee = ? WHERE id = ?",
          [soloFee, reg.id]
        );
        await conn.execute("DELETE FROM registration_team_members WHERE registration_id = ?", [reg.id]);
      });
    } else {
      const teamName =
        req.body?.teamName !== undefined
          ? String(req.body.teamName).trim().slice(0, 120)
          : reg.team_name || "";

      let teamLogo = reg.team_logo || "";
      if (req.file) {
        teamLogo = `/uploads/${req.file.filename}`;
      } else if (String(req.body?.removeTeamLogo || "").toLowerCase() === "true") {
        teamLogo = "";
      }

      let teamMembers = [];
      if (req.body?.teamMembers !== undefined) {
        teamMembers = parseTeamMembers(req.body.teamMembers, req.user.usn);
      } else {
        try {
          const prev = JSON.parse(reg.team_members || "[]");
          teamMembers = Array.isArray(prev) ? prev : [];
        } catch {
          teamMembers = [];
        }
      }

      if (!teamName) {
        throw new ApiError(400, "Team name is required for team participation.");
      }
      assertTeamNotSolo({
        members: teamMembers,
        requireTeam: true,
        minTeamMembers: reg.min_team_members || 2,
        maxTeamMembers: reg.max_team_members || 5,
      });

      const nextFee = computeRegistrationFee({
        event: { registration_fee: reg.event_base_fee, team_fee_mode: reg.team_fee_mode },
        participationMode: "Team",
        memberCount: teamMembers.length,
      });

      if (reg.payment_status === "Paid" && reg.team_fee_mode === "per_member" && nextFee !== Number(reg.registration_fee)) {
        throw new ApiError(400, "Cannot change team size after per-member payment has been verified.");
      }

      await withTransaction(async (conn) => {
        const enrichedMembers = await enrichAndValidateMembersForEvent(conn, {
          eventId: reg.event_id,
          excludeRegId: reg.id,
          members: teamMembers,
        });
        await conn.execute(
          "UPDATE registrations SET participation_mode = 'Team', team_name = ?, team_logo = ?, team_members = ?, registration_fee = ? WHERE id = ?",
          [teamName, teamLogo, JSON.stringify(enrichedMembers), nextFee, reg.id]
        );
        await syncRegistrationTeamRows(conn, {
          registrationId: reg.id,
          eventId: reg.event_id,
          members: enrichedMembers,
        });
      });
    }

    const updated = await queryOne(`${REG_SELECT} WHERE r.id = ? LIMIT 1`, [reg.id]);
    res.json({
      message:
        requestedMode === "Solo"
          ? "Switched registration to Solo participation."
          : "Team details, logo, and member list updated.",
      registration: mapRegistration(updated),
    });
  } catch (err) {
    next(err);
  }
};
