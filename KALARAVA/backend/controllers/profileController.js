import bcrypt from "bcryptjs";
import { query, queryOne } from "../config/db.js";
import { mapUser } from "../utils/mappers.js";
import { ApiError, assertTeamNotSolo, isValidPhone, parseTeamMembers } from "../utils/validators.js";

export const getProfile = async (req, res, next) => {
  try {
    const row = await queryOne(
      `SELECT u.*, c.college_name, c.college_code
       FROM users u LEFT JOIN colleges c ON c.id = u.college_id
       WHERE u.id = ? LIMIT 1`,
      [req.user.id]
    );
    if (!row) throw new ApiError(404, "Profile not found.");
    res.json(mapUser(row));
  } catch (err) {
    next(err);
  }
};

export const updateProfile = async (req, res, next) => {
  try {
    const user = await queryOne("SELECT * FROM users WHERE id = ? LIMIT 1", [req.user.id]);
    if (!user) throw new ApiError(404, "Profile not found.");

    let fullName = user.full_name;
    let usn = user.usn;
    let department = user.department;
    let semester = user.semester;
    let phone = user.phone;
    let profileImage = user.profile_image;
    let teamName = user.team_name || "";
    let teamLogo = user.team_logo || "";
    let teamMembers = (() => {
      try {
        const parsed = JSON.parse(user.team_members || "[]");
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        return [];
      }
    })();
    let passwordHash = user.password_hash;

    if (req.body?.fullName !== undefined) {
      fullName = String(req.body.fullName).trim();
      if (fullName.length < 2) {
        throw new ApiError(400, "Full name must be at least 2 characters.");
      }
    }

    if (req.body?.usn !== undefined && user.role === "student") {
      usn = String(req.body.usn).trim().toUpperCase();
      if (!usn || usn.length < 4) {
        throw new ApiError(400, "USN must be at least 4 characters.");
      }
      const dup = await queryOne("SELECT id FROM users WHERE usn = ? AND id != ? LIMIT 1", [
        usn,
        user.id,
      ]);
      if (dup) throw new ApiError(409, "Another account is already using this USN.");
    }

    if (req.body?.department !== undefined) {
      department = String(req.body.department).trim();
    }

    if (req.body?.semester !== undefined && req.body.semester !== "") {
      const sem = Number(req.body.semester);
      if (!Number.isInteger(sem) || sem < 1 || sem > 8) {
        throw new ApiError(400, "Semester must be between 1 and 8.");
      }
      semester = sem;
    }

    if (req.body?.phone !== undefined && String(req.body.phone).trim() !== "") {
      if (!isValidPhone(String(req.body.phone))) {
        throw new ApiError(400, "Please provide a valid phone number.");
      }
      phone = String(req.body.phone).trim();
    }

    if (req.body?.teamName !== undefined) {
      teamName = String(req.body.teamName).trim().slice(0, 120);
    }

    if (req.body?.teamMembers !== undefined) {
      teamMembers = parseTeamMembers(req.body.teamMembers, usn);
    }

    const uploadedProfileImg = req.files?.profileImage?.[0] || req.file;
    if (uploadedProfileImg) {
      profileImage = `/uploads/${uploadedProfileImg.filename}`;
    }

    const uploadedTeamLogo = req.files?.teamLogo?.[0];
    if (uploadedTeamLogo) {
      teamLogo = `/uploads/${uploadedTeamLogo.filename}`;
    } else if (String(req.body?.removeTeamLogo || "").toLowerCase() === "true") {
      teamLogo = "";
    }

    if (user.role === "student" && (teamName || teamLogo || teamMembers.length > 0)) {
      if (!teamName) {
        throw new ApiError(400, "Team name is required when saving team members or a team logo.");
      }
      assertTeamNotSolo({ members: teamMembers, requireTeam: true });
    }

    if (req.body?.newPassword) {
      const currentPassword = String(req.body?.currentPassword || "");
      const newPassword = String(req.body.newPassword);
      if (!currentPassword) {
        throw new ApiError(400, "Current password is required to set a new password.");
      }
      const valid = await bcrypt.compare(currentPassword, user.password_hash);
      if (!valid) throw new ApiError(400, "Current password is incorrect.");
      if (newPassword.length < 8) {
        throw new ApiError(400, "New password must be at least 8 characters.");
      }
      passwordHash = await bcrypt.hash(newPassword, 12);
    }

    await query(
      `UPDATE users
       SET name = ?, full_name = ?, usn = ?, department = ?, semester = ?, phone = ?, profile_image = ?, team_name = ?, team_logo = ?, team_members = ?, password_hash = ?
       WHERE id = ?`,
      [
        fullName,
        fullName,
        usn,
        department,
        semester,
        phone,
        profileImage,
        teamName,
        teamLogo,
        JSON.stringify(teamMembers),
        passwordHash,
        user.id,
      ]
    );

    const updated = await queryOne(
      `SELECT u.*, c.college_name, c.college_code
       FROM users u LEFT JOIN colleges c ON c.id = u.college_id
       WHERE u.id = ? LIMIT 1`,
      [user.id]
    );
    res.json({ message: "Profile updated successfully.", user: mapUser(updated) });
  } catch (err) {
    next(err);
  }
};
