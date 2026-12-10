import bcrypt from "bcryptjs";
import { query, queryOne } from "../config/db.js";
import { mapCollege, mapUser } from "../utils/mappers.js";
import { ApiError, isValidEmail } from "../utils/validators.js";

export const getPublicColleges = async (_req, res, next) => {
  try {
    const rows = await query("SELECT * FROM colleges WHERE is_active = 1 ORDER BY id ASC");
    res.json(rows.map(mapCollege));
  } catch (err) {
    next(err);
  }
};

export const listAllColleges = async (_req, res, next) => {
  try {
    const rows = await query(
      `SELECT c.*,
              (SELECT COUNT(*) FROM users u WHERE u.college_id = c.id AND u.role = 'student') AS students_count,
              (SELECT COUNT(*) FROM users u WHERE u.college_id = c.id AND u.role = 'admin') AS admins_count,
              (SELECT COUNT(*) FROM events e WHERE e.college_id = c.id) AS events_count,
              (SELECT COALESCE(SUM(p.amount), 0) FROM payments p WHERE p.college_id = c.id AND p.payment_status = 'Paid') AS total_revenue
       FROM colleges c
       ORDER BY c.id ASC`
    );

    res.json(
      rows.map((c) => ({
        ...mapCollege(c),
        studentsCount: Number(c.students_count || 0),
        adminsCount: Number(c.admins_count || 0),
        eventsCount: Number(c.events_count || 0),
        totalRevenue: Number(c.total_revenue || 0),
      }))
    );
  } catch (err) {
    next(err);
  }
};

export const createCollege = async (req, res, next) => {
  try {
    const collegeCode = String(req.body?.collegeCode || "").trim().toUpperCase();
    const collegeName = String(req.body?.collegeName || "").trim();
    const city = String(req.body?.city || "").trim();
    const address = String(req.body?.address || "").trim();
    const contactEmail = String(req.body?.contactEmail || "").trim().toLowerCase();
    const contactPhone = String(req.body?.contactPhone || "").trim();
    const logoUrl = req.file
      ? `/uploads/${req.file.filename}`
      : String(req.body?.logoUrl || "").trim();

    if (!collegeCode || !collegeName) {
      throw new ApiError(400, "College code and college name are required.");
    }

    const existing = await queryOne("SELECT id FROM colleges WHERE college_code = ? LIMIT 1", [
      collegeCode,
    ]);
    if (existing) throw new ApiError(409, "A college with this code already exists.");

    const ins = await query(
      `INSERT INTO colleges (college_code, college_name, logo_url, city, address, contact_email, contact_phone, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
      [collegeCode, collegeName, logoUrl, city, address, contactEmail, contactPhone]
    );

    const row = await queryOne("SELECT * FROM colleges WHERE id = ?", [ins.insertId]);
    res.status(201).json({ message: "College registered successfully.", college: mapCollege(row) });
  } catch (err) {
    next(err);
  }
};

export const updateCollege = async (req, res, next) => {
  try {
    const existing = await queryOne("SELECT * FROM colleges WHERE id = ? LIMIT 1", [req.params.id]);
    if (!existing) throw new ApiError(404, "College not found.");

    const collegeName = req.body?.collegeName !== undefined ? String(req.body.collegeName).trim() : existing.college_name;
    const city = req.body?.city !== undefined ? String(req.body.city).trim() : existing.city;
    const address = req.body?.address !== undefined ? String(req.body.address).trim() : existing.address;
    const contactEmail = req.body?.contactEmail !== undefined ? String(req.body.contactEmail).trim() : existing.contact_email;
    const contactPhone = req.body?.contactPhone !== undefined ? String(req.body.contactPhone).trim() : existing.contact_phone;
    const isActive =
      req.body?.isActive !== undefined ? (req.body.isActive === true || req.body.isActive === "true" || req.body.isActive === 1 ? 1 : 0) : existing.is_active;
    const logoUrl = req.file
      ? `/uploads/${req.file.filename}`
      : req.body?.logoUrl !== undefined
        ? String(req.body.logoUrl).trim()
        : existing.logo_url;

    await query(
      `UPDATE colleges
       SET college_name = ?, logo_url = ?, city = ?, address = ?, contact_email = ?, contact_phone = ?, is_active = ?
       WHERE id = ?`,
      [collegeName, logoUrl, city, address, contactEmail, contactPhone, isActive, existing.id]
    );

    const updated = await queryOne("SELECT * FROM colleges WHERE id = ?", [existing.id]);
    res.json({ message: "College updated.", college: mapCollege(updated) });
  } catch (err) {
    next(err);
  }
};

export const createCollegeAdmin = async (req, res, next) => {
  try {
    const collegeId = Number(req.params.id);
    const fullName = String(req.body?.fullName || "").trim();
    const email = String(req.body?.email || "").trim().toLowerCase();
    const password = String(req.body?.password || process.env.ADMIN_PASSWORD || "gecr").trim();
    const phone = String(req.body?.phone || "").trim();

    if (!fullName || !isValidEmail(email)) {
      throw new ApiError(400, "Admin full name and valid email are required.");
    }
    if (password.length < 4) {
      throw new ApiError(400, "Password must be at least 4 characters.");
    }

    const college = await queryOne("SELECT id, college_name FROM colleges WHERE id = ? LIMIT 1", [
      collegeId,
    ]);
    if (!college) throw new ApiError(404, "College not found.");

    const existing = await queryOne("SELECT id FROM users WHERE email = ? LIMIT 1", [email]);
    if (existing) throw new ApiError(409, "An account with this email already exists.");

    const hash = await bcrypt.hash(password, 12);
    const ins = await query(
      `INSERT INTO users (college_id, name, full_name, email, password_hash, role, department, phone, is_active)
       VALUES (?, ?, ?, ?, ?, 'admin', 'Administration', ?, 1)`,
      [college.id, fullName, fullName, email, hash, phone]
    );

    const row = await queryOne(
      `SELECT u.*, c.college_name, c.college_code
       FROM users u LEFT JOIN colleges c ON c.id = u.college_id WHERE u.id = ?`,
      [ins.insertId]
    );
    res.status(201).json({
      message: `College admin created for ${college.college_name}.`,
      admin: mapUser(row),
    });
  } catch (err) {
    next(err);
  }
};

export const listCollegeAdmins = async (_req, res, next) => {
  try {
    const rows = await query(
      `SELECT u.*, c.college_name, c.college_code
       FROM users u LEFT JOIN colleges c ON c.id = u.college_id
       WHERE u.role IN ('admin', 'super_admin')
       ORDER BY u.created_at DESC`
    );
    res.json(rows.map(mapUser));
  } catch (err) {
    next(err);
  }
};
