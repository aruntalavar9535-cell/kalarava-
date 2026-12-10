import express from "express";
import {
  getSportsScores,
  createSportsMatch,
  updateSportsScore,
  deleteSportsScore,
} from "../controllers/sportsScoreController.js";
import { protect } from "../middleware/authMiddleware.js";
import { authorizeRoles } from "../middleware/roleMiddleware.js";

const router = express.Router();

router.get("/", getSportsScores);
router.post("/", protect, authorizeRoles("admin"), createSportsMatch);
router.put("/:id", protect, authorizeRoles("admin"), updateSportsScore);
router.delete("/:id", protect, authorizeRoles("admin"), deleteSportsScore);

export default router;
