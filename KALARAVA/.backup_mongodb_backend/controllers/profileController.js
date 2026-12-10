import bcrypt from "bcryptjs";
import User from "../models/User.js";
import { ApiError, isValidPhone } from "../utils/validators.js";

export const getProfile = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id).select("-password").lean();
    if (!user) {
      throw new ApiError(404, "Profile not found.");
    }
    res.json(user);
  } catch (err) {
    next(err);
  }
};

export const updateProfile = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id).select("+password");
    if (!user) {
      throw new ApiError(404, "Profile not found.");
    }

    if (req.body?.fullName !== undefined) {
      const fullName = String(req.body.fullName).trim();
      if (fullName.length < 2) {
        throw new ApiError(400, "Full name must be at least 2 characters.");
      }
      user.fullName = fullName;
    }

    if (req.body?.usn !== undefined && user.role === "student") {
      const usn = String(req.body.usn).trim().toUpperCase();
      if (!usn || usn.length < 4) {
        throw new ApiError(400, "USN must be at least 4 characters.");
      }
      const existingUsn = await User.findOne({ usn, _id: { $ne: user._id } }).lean();
      if (existingUsn) {
        throw new ApiError(409, "Another account is already using this USN.");
      }
      user.usn = usn;
    }

    if (req.body?.department !== undefined) {
      user.department = String(req.body.department).trim();
    }

    if (req.body?.semester !== undefined && req.body.semester !== "") {
      const sem = Number(req.body.semester);
      if (!Number.isInteger(sem) || sem < 1 || sem > 8) {
        throw new ApiError(400, "Semester must be between 1 and 8.");
      }
      user.semester = sem;
    }

    if (req.body?.phone !== undefined && String(req.body.phone).trim() !== "") {
      if (!isValidPhone(String(req.body.phone))) {
        throw new ApiError(400, "Please provide a valid phone number.");
      }
      user.phone = String(req.body.phone).trim();
    }

    if (req.file) {
      user.profileImage = `/uploads/${req.file.filename}`;
    }

    if (req.body?.newPassword) {
      const currentPassword = String(req.body?.currentPassword || "");
      const newPassword = String(req.body.newPassword);
      if (!currentPassword) {
        throw new ApiError(400, "Current password is required to set a new password.");
      }
      const valid = await bcrypt.compare(currentPassword, user.password);
      if (!valid) {
        throw new ApiError(400, "Current password is incorrect.");
      }
      if (newPassword.length < 8) {
        throw new ApiError(400, "New password must be at least 8 characters.");
      }
      user.password = await bcrypt.hash(newPassword, 12);
    }

    await user.save();
    const sanitized = await User.findById(user._id).select("-password").lean();
    res.json({ message: "Profile updated successfully.", user: sanitized });
  } catch (err) {
    next(err);
  }
};
