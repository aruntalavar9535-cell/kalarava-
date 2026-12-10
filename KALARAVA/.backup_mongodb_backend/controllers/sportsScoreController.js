import SportsScore, { MATCH_STATUSES, SPORT_TYPES } from "../models/SportsScore.js";
import Event from "../models/Event.js";
import { emitSportsScoreUpdate } from "../socket/socket.js";
import { ApiError } from "../utils/validators.js";

export const getSportsScores = async (req, res, next) => {
  try {
    const { status = "", eventId = "" } = req.query;
    const filter = {};
    if (status && status !== "All") {
      filter.matchStatus = status;
    }
    if (eventId) {
      filter.event = eventId;
    }

    const scores = await SportsScore.find(filter)
      .populate("event", "eventName venue eventDate category")
      .sort({ updatedAt: -1 })
      .lean();

    // Prioritize Live / Half Time matches at the top
    const priority = { Live: 0, "Half Time": 1, Paused: 2, Upcoming: 3, Completed: 4 };
    scores.sort((a, b) => (priority[a.matchStatus] ?? 5) - (priority[b.matchStatus] ?? 5));

    res.json(scores);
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
    const eventId = req.body?.eventId || null;

    if (!matchTitle || !teamA || !teamB) {
      throw new ApiError(400, "Match title, Team A, and Team B are required.");
    }
    if (!SPORT_TYPES.includes(sportType)) {
      throw new ApiError(400, "Invalid sport type.");
    }
    if (!MATCH_STATUSES.includes(matchStatus)) {
      throw new ApiError(400, "Invalid match status.");
    }

    if (eventId) {
      const ev = await Event.findById(eventId).lean();
      if (!ev) throw new ApiError(404, "Linked event not found.");
    }

    const created = await SportsScore.create({
      event: eventId || null,
      sportType,
      matchTitle,
      teamA,
      teamB,
      scoreA,
      scoreB,
      periodLabel,
      matchStatus,
      summary,
      updatedBy: req.user._id,
    });

    const populated = await SportsScore.findById(created._id)
      .populate("event", "eventName venue eventDate category")
      .lean();

    emitSportsScoreUpdate("created", populated);

    res.status(201).json({ message: "Sports match created.", score: populated });
  } catch (err) {
    next(err);
  }
};

export const updateSportsScore = async (req, res, next) => {
  try {
    const score = await SportsScore.findById(req.params.id);
    if (!score) {
      throw new ApiError(404, "Sports match not found.");
    }

    const fields = ["matchTitle", "teamA", "teamB", "scoreA", "scoreB", "periodLabel", "summary", "winner"];
    for (const f of fields) {
      if (req.body?.[f] !== undefined) {
        score[f] = String(req.body[f]).trim();
      }
    }

    if (req.body?.sportType !== undefined) {
      if (!SPORT_TYPES.includes(req.body.sportType)) {
        throw new ApiError(400, "Invalid sport type.");
      }
      score.sportType = req.body.sportType;
    }

    if (req.body?.matchStatus !== undefined) {
      if (!MATCH_STATUSES.includes(req.body.matchStatus)) {
        throw new ApiError(400, "Invalid match status.");
      }
      score.matchStatus = req.body.matchStatus;
    }

    score.updatedBy = req.user._id;
    await score.save();

    const populated = await SportsScore.findById(score._id)
      .populate("event", "eventName venue eventDate category")
      .lean();

    emitSportsScoreUpdate("updated", populated);

    res.json({ message: "Live score updated!", score: populated });
  } catch (err) {
    next(err);
  }
};

export const deleteSportsScore = async (req, res, next) => {
  try {
    const score = await SportsScore.findById(req.params.id);
    if (!score) {
      throw new ApiError(404, "Sports match not found.");
    }

    const id = String(score._id);
    await score.deleteOne();
    emitSportsScoreUpdate("deleted", { _id: id });

    res.json({ message: "Sports match removed." });
  } catch (err) {
    next(err);
  }
};
