import crypto from "crypto";
import PDFDocument from "pdfkit";
import { query, queryOne } from "../config/db.js";
import { emitNotificationToUser } from "../socket/socket.js";
import { ApiError } from "../utils/validators.js";

const generateCertCode = () =>
  `CERT-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;

const issueSingleCertificate = async (row, issuedById) => {
  const code = generateCertCode();
  const ins = await query(
    `INSERT IGNORE INTO certificates (certificate_code, student_id, event_id, registration_id, college_id, issued_by)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [code, row.student_id, row.event_id, row.reg_id, row.college_id, issuedById]
  );

  if (ins.affectedRows === 0) return null;

  const eventLabel = row.event_name || "Event";
  const title = `Certificate Ready: ${eventLabel}`;
  const message = `Your official participation certificate (${code}) for ${eventLabel} is now available to download!`;
  const nr = await query(
    `INSERT INTO notifications (recipient_id, college_id, title, message, type, related_event_id)
     VALUES (?, ?, ?, ?, 'certificate', ?)`,
    [row.student_id, row.college_id, title, message, row.event_id]
  );
  emitNotificationToUser(row.student_id, {
    _id: nr.insertId,
    recipient: row.student_id,
    title,
    message,
    type: "certificate",
    isRead: false,
    createdAt: new Date().toISOString(),
  });
  return code;
};

export const autoIssueCertificateForRegistration = async (registrationId, issuedById) => {
  const row = await queryOne(
    `SELECT r.id AS reg_id, r.student_id, r.event_id, r.college_id,
            COALESCE(NULLIF(u.full_name, ''), u.name) AS full_name,
            COALESCE(NULLIF(e.event_name, ''), e.name) AS event_name
     FROM registrations r
     JOIN users u ON u.id = r.student_id
     JOIN events e ON e.id = r.event_id
     LEFT JOIN certificates c ON c.registration_id = r.id
     WHERE r.id = ? AND r.attendance_status = 'Present' AND c.id IS NULL
     LIMIT 1`,
    [registrationId]
  );
  if (!row) return null;
  return issueSingleCertificate(row, issuedById);
};

export const generateCertificates = async (req, res, next) => {
  try {
    const { eventId, registrationId } = req.body || {};
    const collegeId = req.user.role === "super_admin" ? null : req.user.collegeId || 1;

    if (!eventId && !registrationId) {
      throw new ApiError(400, "Provide eventId or registrationId to generate certificates.");
    }

    const clauses = ["r.attendance_status = 'Present'"];
    const params = [];

    if (collegeId) {
      clauses.push("r.college_id = ?");
      params.push(collegeId);
    }
    if (registrationId) {
      clauses.push("r.id = ?");
      params.push(Number(registrationId));
    } else if (eventId) {
      clauses.push("r.event_id = ?");
      params.push(Number(eventId));
    }

    const eligibleRows = await query(
      `SELECT r.id AS reg_id, r.student_id, r.event_id, r.college_id,
              COALESCE(NULLIF(u.full_name, ''), u.name) AS full_name,
              COALESCE(NULLIF(e.event_name, ''), e.name) AS event_name
       FROM registrations r
       JOIN users u ON u.id = r.student_id
       JOIN events e ON e.id = r.event_id
       LEFT JOIN certificates c ON c.registration_id = r.id
       WHERE ${clauses.join(" AND ")} AND c.id IS NULL`,
      params
    );

    if (!eligibleRows.length) {
      return res.json({
        message: "No new eligible participants (all attended students already have certificates, or none have marked Present attendance yet).",
        generatedCount: 0,
      });
    }

    let count = 0;
    for (const row of eligibleRows) {
      const code = await issueSingleCertificate(row, req.user.id);
      if (code) count++;
    }

    res.status(201).json({
      message: `Generated ${count} digital certificate(s).`,
      generatedCount: count,
    });
  } catch (err) {
    next(err);
  }
};

export const getMyCertificates = async (req, res, next) => {
  try {
    const rows = await query(
      `SELECT cert.id, cert.certificate_code AS certificateCode, cert.issued_at AS issuedAt,
              e.id AS eventId, COALESCE(NULLIF(e.event_name, ''), e.name) AS eventName, e.category, e.event_date AS eventDate, e.venue,
              c.college_name AS collegeName, COALESCE(NULLIF(u.full_name, ''), u.name) AS studentName, u.usn
       FROM certificates cert
       JOIN events e ON e.id = cert.event_id
       JOIN users u ON u.id = cert.student_id
       LEFT JOIN colleges c ON c.id = cert.college_id
       WHERE cert.student_id = ?
       ORDER BY cert.issued_at DESC`,
      [req.user.id]
    );
    res.json(rows);
  } catch (err) {
    next(err);
  }
};

export const getAdminCertificates = async (req, res, next) => {
  try {
    const collegeId = req.user.role === "super_admin" ? null : req.user.collegeId || 1;
    const cFilter = collegeId ? "WHERE cert.college_id = ?" : "";
    const params = collegeId ? [collegeId] : [];

    const issued = await query(
      `SELECT cert.id, cert.certificate_code AS certificateCode, cert.issued_at AS issuedAt,
              COALESCE(NULLIF(u.full_name, ''), u.name) AS studentName, u.usn,
              COALESCE(NULLIF(e.event_name, ''), e.name) AS eventName, e.event_date AS eventDate,
              c.college_name AS collegeName
       FROM certificates cert
       JOIN users u ON u.id = cert.student_id
       JOIN events e ON e.id = cert.event_id
       LEFT JOIN colleges c ON c.id = cert.college_id
       ${cFilter}
       ORDER BY cert.issued_at DESC`,
      params
    );

    const eligiblePending = await query(
      `SELECT r.id AS registrationId, r.registration_code AS registrationCode,
              COALESCE(NULLIF(u.full_name, ''), u.name) AS studentName, u.usn, e.id AS eventId,
              COALESCE(NULLIF(e.event_name, ''), e.name) AS eventName, e.event_date AS eventDate
       FROM registrations r
       JOIN users u ON u.id = r.student_id
       JOIN events e ON e.id = r.event_id
       LEFT JOIN certificates cert ON cert.registration_id = r.id
       WHERE r.attendance_status = 'Present' AND cert.id IS NULL
         ${collegeId ? "AND r.college_id = ?" : ""}
       ORDER BY e.event_date DESC`,
      params
    );

    res.json({ issued, eligiblePending });
  } catch (err) {
    next(err);
  }
};

export const downloadCertificatePdf = async (req, res, next) => {
  try {
    const cert = await queryOne(
      `SELECT cert.*, COALESCE(NULLIF(u.full_name, ''), u.name) AS full_name, u.usn, u.department,
              COALESCE(NULLIF(e.event_name, ''), e.name) AS event_name, e.event_date, e.venue, e.category,
              c.college_name
       FROM certificates cert
       JOIN users u ON u.id = cert.student_id
       JOIN events e ON e.id = cert.event_id
       LEFT JOIN colleges c ON c.id = cert.college_id
       WHERE cert.id = ? LIMIT 1`,
      [req.params.id]
    );

    if (!cert) throw new ApiError(404, "Certificate not found.");

    if (req.user.role === "student" && Number(cert.student_id) !== Number(req.user.id)) {
      throw new ApiError(403, "You can only download your own certificates.");
    }
    if (
      req.user.role === "admin" &&
      Number(cert.college_id) !== Number(req.user.collegeId || 1)
    ) {
      throw new ApiError(403, "Access denied for another college's certificate.");
    }

    const doc = new PDFDocument({ layout: "landscape", size: "A4", margin: 40 });
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="KALARAVA-${cert.certificate_code}.pdf"`
    );
    doc.pipe(res);

    const W = doc.page.width;
    const H = doc.page.height;

    // Decorative outer & inner border
    doc.rect(20, 20, W - 40, H - 40).lineWidth(4).stroke("#2f239f");
    doc.rect(30, 30, W - 60, H - 60).lineWidth(1.5).stroke("#d4a22e");

    // Header
    doc.fillColor("#d4a22e").fontSize(13).font("Helvetica-Bold")
      .text("KALARAVA · COLLEGE EVENT MANAGEMENT SYSTEM", 0, 62, { align: "center" });

    doc.fillColor("#171544").fontSize(16).font("Helvetica-Bold")
      .text(cert.college_name || "Government Engineering College, Ramanagara", 0, 86, { align: "center" });

    doc.moveDown(0.8);
    doc.fillColor("#2f239f").fontSize(34).font("Helvetica-Bold")
      .text("CERTIFICATE OF PARTICIPATION", 0, 130, { align: "center" });

    doc.fillColor("#555a70").fontSize(14).font("Helvetica")
      .text("This certificate is proudly presented to", 0, 192, { align: "center" });

    doc.fillColor("#171544").fontSize(30).font("Helvetica-Bold")
      .text(cert.full_name, 0, 224, { align: "center" });

    doc.fillColor("#4f5468").fontSize(13).font("Helvetica")
      .text(`USN: ${cert.usn || "N/A"}  ·  Department: ${cert.department || "Engineering"}`, 0, 266, { align: "center" });

    doc.fillColor("#44485c").fontSize(14).font("Helvetica")
      .text("for actively participating in", 0, 304, { align: "center" });

    doc.fillColor("#3c2bb9").fontSize(22).font("Helvetica-Bold")
      .text(cert.event_name, 0, 334, { align: "center" });

    const rawEvDate = cert.event_date ? new Date(cert.event_date) : null;
    const eventDateStr =
      rawEvDate && !Number.isNaN(rawEvDate.getTime())
        ? rawEvDate.toLocaleDateString("en-IN", { day: "2-digit", month: "long", year: "numeric" })
        : new Date(cert.issued_at).toLocaleDateString("en-IN", { day: "2-digit", month: "long", year: "numeric" });

    doc.fillColor("#555a70").fontSize(13).font("Helvetica")
      .text(`Category: ${cert.category}   |   Venue: ${cert.venue}   |   Date: ${eventDateStr}`, 0, 372, { align: "center" });

    // Footer Signatures
    doc.moveTo(90, 470).lineTo(270, 470).lineWidth(1).stroke("#8c90a4");
    doc.fillColor("#171544").fontSize(11).font("Helvetica-Bold")
      .text("Event Coordinator", 90, 478, { width: 180, align: "center" });

    doc.moveTo(W - 270, 470).lineTo(W - 90, 470).lineWidth(1).stroke("#8c90a4");
    doc.fillColor("#171544").fontSize(11).font("Helvetica-Bold")
      .text("Principal / Admin", W - 270, 478, { width: 180, align: "center" });

    doc.fillColor("#7c8092").fontSize(10).font("Helvetica")
      .text(`Certificate ID: ${cert.certificate_code}   ·   Issued on ${new Date(cert.issued_at).toLocaleDateString("en-IN")}`, 0, 520, { align: "center" });

    doc.end();
  } catch (err) {
    next(err);
  }
};
