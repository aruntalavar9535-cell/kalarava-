import jwt from "jsonwebtoken";
import { queryOne } from "../config/db.js";
import { mapUser } from "../utils/mappers.js";

export const getJwtSecret = () => {
  const secret = process.env.JWT_SECRET?.trim();
  if (secret && secret !== "replace_with_a_long_random_secret") {
    return secret;
  }
  if (process.env.NODE_ENV !== "production") {
    return "kalarava_dev_secret_change_in_production";
  }
  throw new Error("JWT_SECRET must be set in production.");
};

export const protect = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization || "";
    const token = authHeader.startsWith("Bearer ")
      ? authHeader.slice(7).trim()
      : "";

    if (!token) {
      return res.status(401).json({ message: "Authentication required. Please log in." });
    }

    const decoded = jwt.verify(token, getJwtSecret());
    const row = await queryOne(
      `SELECT u.*, c.college_name, c.college_code
       FROM users u
       LEFT JOIN colleges c ON c.id = u.college_id
       WHERE u.id = ? LIMIT 1`,
      [decoded.id]
    );

    if (!row || !row.is_active) {
      return res.status(401).json({ message: "Account not found or inactive." });
    }

    req.user = mapUser(row);
    next();
  } catch (_error) {
    return res.status(401).json({ message: "Session expired or invalid. Please log in again." });
  }
};

export const optionalAuth = async (req, _res, next) => {
  try {
    const authHeader = req.headers.authorization || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    if (!token) return next();

    const decoded = jwt.verify(token, getJwtSecret());
    const row = await queryOne(
      `SELECT u.*, c.college_name, c.college_code
       FROM users u
       LEFT JOIN colleges c ON c.id = u.college_id
       WHERE u.id = ? LIMIT 1`,
      [decoded.id]
    );
    if (row && row.is_active) {
      req.user = mapUser(row);
    }
  } catch {
    // ignore invalid optional token
  }
  next();
};
