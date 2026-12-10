import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import { getJwtSecret } from "../middleware/authMiddleware.js";
import { ApiError, isValidEmail, isValidPhone } from "../utils/validators.js";

const signToken = (user) =>
  jwt.sign({ id: String(user._id), role: user.role }, getJwtSecret(), {
    expiresIn: "7d",
  });

const sanitizeUser = (u) => ({
  _id: u._id,
  fullName: u.fullName,
  usn: u.usn || "",
  email: u.email,
  role: u.role,
  department: u.department || "",
  semester: u.semester || null,
  phone: u.phone || "",
  profileImage: u.profileImage || "",
  isActive: u.isActive,
  createdAt: u.createdAt,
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

    const existing = await User.findOne({ $or: [{ email }, { usn }] }).lean();
    if (existing) {
      if (existing.email === email) {
        throw new ApiError(409, "An account with this email already exists.");
      }
      throw new ApiError(409, "An account with this USN already exists.");
    }

    const passwordHash = await bcrypt.hash(password, 12);

    // Public registration strictly creates student accounts only
    const student = await User.create({
      fullName,
      usn,
      email,
      password: passwordHash,
      role: "student",
      department,
      semester,
      phone,
      isActive: true,
    });

    const token = signToken(student);
    res.status(201).json({
      message: "Student registration successful.",
      token,
      user: sanitizeUser(student),
    });
  } catch (err) {
    next(err);
  }
};

const loginWithExpectedRole = (expectedRole) => async (req, res, next) => {
  try {
    const email = String(req.body?.email || "").trim().toLowerCase();
    const password = String(req.body?.password || "");

    if (!email || !password) {
      throw new ApiError(400, "Email and password are required.");
    }

    const user = await User.findOne({ email }).select("+password");
    if (!user || !user.isActive) {
      throw new ApiError(401, "Invalid email or password.");
    }

    if (user.role !== expectedRole) {
      throw new ApiError(
        403,
        expectedRole === "admin"
          ? "This login portal is restricted to administrators."
          : "Please use the Admin Login portal for administrator accounts."
      );
    }

    const valid = user.password ? await bcrypt.compare(password, user.password) : false;
    if (!valid) {
      throw new ApiError(401, "Invalid email or password.");
    }

    const token = signToken(user);
    res.json({
      message: "Login successful.",
      token,
      user: sanitizeUser(user),
    });
  } catch (err) {
    next(err);
  }
};

export const studentLogin = loginWithExpectedRole("student");
export const adminLogin = loginWithExpectedRole("admin");

export const getCurrentUser = async (req, res) => {
  res.json({ user: sanitizeUser(req.user) });
};
