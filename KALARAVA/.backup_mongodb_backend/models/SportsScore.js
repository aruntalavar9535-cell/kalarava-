import mongoose from "mongoose";

export const SPORT_TYPES = [
  "Cricket",
  "Football",
  "Basketball",
  "Volleyball",
  "Badminton",
  "Table Tennis",
  "Athletics",
  "Other",
];

export const MATCH_STATUSES = ["Upcoming", "Live", "Half Time", "Paused", "Completed"];

const sportsScoreSchema = new mongoose.Schema(
  {
    event: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Event",
      default: null,
      index: true,
    },
    sportType: {
      type: String,
      enum: SPORT_TYPES,
      default: "Cricket",
    },
    matchTitle: {
      type: String,
      required: [true, "Match title is required"],
      trim: true,
      maxlength: 140,
    },
    teamA: {
      type: String,
      required: [true, "Team A name is required"],
      trim: true,
      maxlength: 80,
    },
    teamB: {
      type: String,
      required: [true, "Team B name is required"],
      trim: true,
      maxlength: 80,
    },
    scoreA: {
      type: String,
      default: "0",
      trim: true,
      maxlength: 40,
    },
    scoreB: {
      type: String,
      default: "0",
      trim: true,
      maxlength: 40,
    },
    periodLabel: {
      type: String,
      default: "1st Innings",
      trim: true,
      maxlength: 60,
    },
    matchStatus: {
      type: String,
      enum: MATCH_STATUSES,
      default: "Live",
      index: true,
    },
    summary: {
      type: String,
      default: "",
      trim: true,
      maxlength: 250,
    },
    winner: {
      type: String,
      default: "",
      trim: true,
      maxlength: 80,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
  },
  { timestamps: true }
);

sportsScoreSchema.index({ matchStatus: 1, updatedAt: -1 });

const SportsScore = mongoose.model("SportsScore", sportsScoreSchema);
export default SportsScore;
