import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { query, queryOne } from "../config/db.js";
import { getJwtSecret } from "../middleware/authMiddleware.js";
import { mapUser } from "../utils/mappers.js";
import { ApiError, isValidEmail, isValidPhone } from "../utils/validators.js";

const signToken = (user) =>
  jwt.sign({ id: user.id, role: user.role, collegeId: user.college_id || 1 }, getJwtSecret(), {
    expiresIn: "7d",
  });

export const registerStudent = async (req, res, next) => {
  try {
    const fullName = String(req.body?.fullName || "").trim();
    const usn = String(req.body?.usn || "").trim().toUpperCase();
    const email = String(req.body?.email || "").trim().toLowerCase();
    const password = String(req.body?.password || "");
    const confirmPassword = String(req.body?.confirmPassword || "");
    const department = String(req.body?.department || "").trim();
    const semester = Number(req.body?.semester);
    const phone = String(req.body?.phone || "").trim();
    const collegeId = Number(req.body?.collegeId || 1);

    if (!fullName || fullName.length < 2) {
      throw new ApiError(400, "Full name is required (at least 2 characters).");
    }
    if (!usn || usn.length < 4) {
      throw new ApiError(400, "Valid USN is required.");
    }
    if (!isValidEmail(email)) {
      throw new ApiError(400, "Please provide a valid email address.");
    }
    if (password.length < 8) {
      throw new ApiError(400, "Password must be at least 8 characters long.");
    }
    if (confirmPassword && password !== confirmPassword) {
      throw new ApiError(400, "Passwords do not match.");
    }
    if (!department) {
      throw new ApiError(400, "Department is required.");
    }
    if (!Number.isInteger(semester) || semester < 1 || semester > 8) {
      throw new ApiError(400, "Semester must be between 1 and 8.");
    }
    if (!isValidPhone(phone)) {
      throw new ApiError(400, "Please provide a valid phone number.");
    }

    const college = await queryOne(
      "SELECT id FROM colleges WHERE id = ? AND is_active = 1 LIMIT 1",
      [collegeId]
    );
    if (!college) {
      throw new ApiError(400, "Selected college is not available.");
    }

    const existing = await queryOne(
      "SELECT id, email, usn FROM users WHERE email = ? OR usn = ? LIMIT 1",
      [email, usn]
    );
    if (existing) {
      if (existing.email === email) {
        throw new ApiError(409, "An account with this email already exists.");
      }
      throw new ApiError(409, "An account with this USN already exists.");
    }

    const feeSetting = await queryOne(
      "SELECT student_registration_fee FROM payment_settings WHERE college_id = ? LIMIT 1",
      [college.id]
    );
    const registrationFee = Number(feeSetting?.student_registration_fee || 0);
    const requiresPayment = registrationFee > 0;

    const passwordHash = await bcrypt.hash(password, 12);

    const result = await query(
      `INSERT INTO users (college_id, name, full_name, usn, email, password_hash, role, department, semester, phone, registration_status, payment_status, is_active)
       VALUES (?, ?, ?, ?, ?, ?, 'student', ?, ?, ?, ?, ?, 1)`,
      [
        college.id,
        fullName,
        fullName,
        usn,
        email,
        passwordHash,
        department,
        semester,
        phone,
        requiresPayment ? "Pending Payment" : "Active",
        requiresPayment ? "Pending" : "Not Required",
      ]
    );

    const userRow = await queryOne(
      `SELECT u.*, c.college_name, c.college_code
       FROM users u LEFT JOIN colleges c ON c.id = u.college_id
       WHERE u.id = ? LIMIT 1`,
      [result.insertId]
    );

    const token = signToken(userRow);
    res.status(201).json({
      message: requiresPayment
        ? `Account created! Complete the ₹${registrationFee} student registration fee to activate.`
        : "Student registration successful.",
      requiresPayment,
      registrationFee,
      token,
      user: mapUser(userRow),
    });
  } catch (err) {
    next(err);
  }
};

const loginWithRoles = (allowedRoles, errorMessage) => async (req, res, next) => {
  try {
    const email = String(req.body?.email || "").trim().toLowerCase();
    const password = String(req.body?.password || "");

    if (!email || !password) {
      throw new ApiError(400, "Email and password are required.");
    }

    const userRow = await queryOne(
      `SELECT u.*, c.college_name, c.college_code
       FROM users u LEFT JOIN colleges c ON c.id = u.college_id
       WHERE u.email = ? LIMIT 1`,
      [email]
    );

    if (!userRow || !userRow.is_active) {
      throw new ApiError(401, "Invalid email or password.");
    }

    if (!allowedRoles.includes(userRow.role)) {
      throw new ApiError(403, errorMessage);
    }

    const valid = userRow.password_hash
      ? await bcrypt.compare(password, userRow.password_hash)
      : false;
    if (!valid) {
      throw new ApiError(401, "Invalid email or password.");
    }

    const token = signToken(userRow);
    res.json({
      message: "Login successful.",
      token,
      user: mapUser(userRow),
    });
  } catch (err) {
    next(err);
  }
};

export const studentLogin = loginWithRoles(
  ["student"],
  "Please use the Admin Login portal for administrator accounts."
);

export const adminLogin = loginWithRoles(
  ["admin", "super_admin"],
  "This login portal is restricted to administrators."
);

export const getCurrentUser = async (req, res) => {
  res.json({ user: req.user });
};
