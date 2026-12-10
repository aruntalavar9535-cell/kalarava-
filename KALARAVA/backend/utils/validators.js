export class ApiError extends Error {
  constructor(statusCode, message, extra = {}) {
    super(message);
    this.statusCode = statusCode;
    this.extra = extra;
  }
}

export const isValidEmail = (email) =>
  typeof email === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

export const isValidPhone = (phone) =>
  typeof phone === "string" && /^[0-9+\-\s()]{7,15}$/.test(phone.trim());

export const parseTeamMembers = (raw, leaderUsn = "") => {
  if (raw === undefined || raw === null || raw === "") return [];
  let arr = raw;
  if (typeof raw === "string") {
    try {
      arr = JSON.parse(raw);
    } catch {
      throw new ApiError(400, "Invalid team members format.");
    }
  }
  if (!Array.isArray(arr)) {
    throw new ApiError(400, "Team members must be a list.");
  }

  const normalizedLeaderUsn = String(leaderUsn || "").trim().toUpperCase();
  const seenUsns = new Set();
  const cleaned = [];

  for (const item of arr) {
    if (!item || typeof item !== "object") continue;
    const name = String(item.name || item.fullName || "").trim().slice(0, 120);
    const usn = String(item.usn || "").trim().toUpperCase().slice(0, 40);
    const department = String(item.department || "").trim().slice(0, 60);

    if (!name && !usn && !department) continue;
    if (name.length < 2) {
      throw new ApiError(400, "Each team member must have a full name (at least 2 characters).");
    }
    if (!usn || usn.length < 3) {
      throw new ApiError(400, `Enter a valid USN / Roll No for team member "${name}".`);
    }
    if (normalizedLeaderUsn && usn === normalizedLeaderUsn) {
      throw new ApiError(400, "Do not add yourself to the teammate list; add your teammates only.");
    }
    if (seenUsns.has(usn)) {
      throw new ApiError(400, `Duplicate USN "${usn}" in team member list.`);
    }
    seenUsns.add(usn);
    cleaned.push({ name, usn, department });
  }

  if (cleaned.length > 15) {
    throw new ApiError(400, "A team can have at most 15 additional members.");
  }
  return cleaned;
};

export const assertTeamNotSolo = ({
  members,
  requireTeam,
  minTeamMembers = 2,
  maxTeamMembers = 16,
}) => {
  if (!requireTeam) return;
  const list = Array.isArray(members) ? members : [];
  if (list.length < 1) {
    throw new ApiError(
      400,
      "Solo participation is not allowed for a team. Please add at least 1 additional team member (minimum 2 members total)."
    );
  }
  const totalSize = 1 + list.length;
  const effectiveMin = Math.max(2, Number(minTeamMembers || 2));
  const effectiveMax = Math.max(effectiveMin, Number(maxTeamMembers || 16));
  if (totalSize < effectiveMin) {
    throw new ApiError(
      400,
      `This event requires at least ${effectiveMin} total team members (Team Leader + ${effectiveMin - 1} teammates).`
    );
  }
  if (totalSize > effectiveMax) {
    throw new ApiError(
      400,
      `Team size (${totalSize}) exceeds the maximum allowed (${effectiveMax} members total, including Team Leader).`
    );
  }
};
