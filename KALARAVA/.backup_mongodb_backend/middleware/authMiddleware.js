import jwt from "jsonwebtoken";
import User from "../models/User.js";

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
    const user = await User.findById(decoded.id).select("-password").lean();

    if (!user || !user.isActive) {
      return res.status(401).json({ message: "Account not found or inactive." });
    }

    req.user = user;
    next();
  } catch (error) {
    return res.status(401).json({ message: "Session expired or invalid. Please log in again." });
  }
};
