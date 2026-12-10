import { query, queryOne } from "../config/db.js";
import { emitSportsScoreUpdate } from "../socket/socket.js";
import { MATCH_STATUSES, SPORT_TYPES, mapSportsScore } from "../utils/mappers.js";
import { ApiError } from "../utils/validators.js";

const SCORE_SELECT = `
  SELECT s.*, e.event_name, e.venue AS event_venue, e.event_date
  FROM sports_scores s
  LEFT JOIN events e ON e.id = s.event_id
`;

export const getSportsScores = async (req, res, next) => {
  try {
    const { status = "", eventId = "" } = req.query;
    const clauses = [];
    const params = [];

    if (req.user?.role === "student" || req.user?.role === "admin") {
      clauses.push("s.college_id = ?");
      params.push(req.user.collegeId || 1);
    }
    if (status && status !== "All") {
      clauses.push("s.match_status = ?");
      params.push(status);
    }
    if (eventId) {
      clauses.push("s.event_id = ?");
      params.push(Number(eventId));
    }

    const whereSql = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
    const rows = await query(
      `${SCORE_SELECT} ${whereSql} ORDER BY FIELD(s.match_status,'Live','Half Time','Paused','Upcoming','Completed'), s.updated_at DESC`,
      params
    );

    res.json(rows.map(mapSportsScore));
  } catch (err) {
    next(err);
  }
};

export const createSportsMatch = async (req, res, next) => {
  try {
    const matchTitle = String(req.body?.matchTitle || "").trim();
    const sportType = String(req.body?.sportType || "Cricket").trim();
    const teamA = String(req.body?.teamA || "").trim();
    const teamB = String(req.body?.teamB || "").trim();
    const scoreA = String(req.body?.scoreA ?? "0").trim();
    const scoreB = String(req.body?.scoreB ?? "0").trim();
    const periodLabel = String(req.body?.periodLabel || "1st Innings").trim();
    const matchStatus = String(req.body?.matchStatus || "Live").trim();
    const summary = String(req.body?.summary || "").trim();
    const eventId = req.body?.eventId ? Number(req.body.eventId) : null;
    const collegeId = req.user.collegeId || 1;

    if (!matchTitle || !teamA || !teamB) {
      throw new ApiError(400, "Match title, Team A, and Team B are required.");
    }
    if (!SPORT_TYPES.includes(sportType)) throw new ApiError(400, "Invalid sport type.");
    if (!MATCH_STATUSES.includes(matchStatus)) throw new ApiError(400, "Invalid match status.");

    if (eventId) {
      const ev = await queryOne("SELECT id FROM events WHERE id = ? LIMIT 1", [eventId]);
      if (!ev) throw new ApiError(404, "Linked event not found.");
    }

    const ins = await query(
      `INSERT INTO sports_scores (college_id, event_id, sport_type, match_title, team_a, team_b, score_a, score_b, period_label, match_status, summary, updated_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [collegeId, eventId, sportType, matchTitle, teamA, teamB, scoreA, scoreB, periodLabel, matchStatus, summary, req.user.id]
    );

    const row = await queryOne(`${SCORE_SELECT} WHERE s.id = ?`, [ins.insertId]);
    const mapped = mapSportsScore(row);
    emitSportsScoreUpdate("created", mapped);

    res.status(201).json({ message: "Sports match created.", score: mapped });
  } catch (err) {
    next(err);
  }
};

export const updateSportsScore = async (req, res, next) => {
  try {
    const existing = await queryOne("SELECT * FROM sports_scores WHERE id = ? LIMIT 1", [
      req.params.id,
    ]);
    if (!existing) throw new ApiError(404, "Sports match not found.");

    if (
      req.user.role === "admin" &&
      Number(existing.college_id) !== Number(req.user.collegeId || 1)
    ) {
      throw new ApiError(403, "Cannot update matches from another college.");
    }

    const matchTitle = req.body?.matchTitle !== undefined ? String(req.body.matchTitle).trim() : existing.match_title;
    const teamA = req.body?.teamA !== undefined ? String(req.body.teamA).trim() : existing.team_a;
    const teamB = req.body?.teamB !== undefined ? String(req.body.teamB).trim() : existing.team_b;
    const scoreA = req.body?.scoreA !== undefined ? String(req.body.scoreA).trim() : existing.score_a;
    const scoreB = req.body?.scoreB !== undefined ? String(req.body.scoreB).trim() : existing.score_b;
    const periodLabel = req.body?.periodLabel !== undefined ? String(req.body.periodLabel).trim() : existing.period_label;
    const summary = req.body?.summary !== undefined ? String(req.body.summary).trim() : existing.summary;
    const winner = req.body?.winner !== undefined ? String(req.body.winner).trim() : existing.winner;
    const sportType = req.body?.sportType ?? existing.sport_type;
    const matchStatus = req.body?.matchStatus ?? existing.match_status;

    if (!SPORT_TYPES.includes(sportType)) throw new ApiError(400, "Invalid sport type.");
    if (!MATCH_STATUSES.includes(matchStatus)) throw new ApiError(400, "Invalid match status.");

    await query(
      `UPDATE sports_scores
       SET sport_type = ?, match_title = ?, team_a = ?, team_b = ?, score_a = ?, score_b = ?,
           period_label = ?, match_status = ?, summary = ?, winner = ?, updated_by = ?
       WHERE id = ?`,
      [sportType, matchTitle, teamA, teamB, scoreA, scoreB, periodLabel, matchStatus, summary, winner, req.user.id, existing.id]
    );

    const row = await queryOne(`${SCORE_SELECT} WHERE s.id = ?`, [existing.id]);
    const mapped = mapSportsScore(row);
    emitSportsScoreUpdate("updated", mapped);

    res.json({ message: "Live score updated!", score: mapped });
  } catch (err) {
    next(err);
  }
};

export const deleteSportsScore = async (req, res, next) => {
  try {
    const existing = await queryOne("SELECT * FROM sports_scores WHERE id = ? LIMIT 1", [
      req.params.id,
    ]);
    if (!existing) throw new ApiError(404, "Sports match not found.");

    if (
      req.user.role === "admin" &&
      Number(existing.college_id) !== Number(req.user.collegeId || 1)
    ) {
      throw new ApiError(403, "Cannot delete matches from another college.");
    }

    await query("DELETE FROM sports_scores WHERE id = ?", [existing.id]);
    emitSportsScoreUpdate("deleted", { _id: existing.id });
    res.json({ message: "Sports match removed." });
  } catch (err) {
    next(err);
  }
};
