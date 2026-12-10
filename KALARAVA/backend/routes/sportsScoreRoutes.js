import express from "express";
import {
  getSportsScores,
  createSportsMatch,
  updateSportsScore,
  deleteSportsScore,
} from "../controllers/sportsScoreController.js";
import { protect, optionalAuth } from "../middleware/authMiddleware.js";
import { authorizeRoles } from "../middleware/roleMiddleware.js";

const router = express.Router();

router.get("/", optionalAuth, getSportsScores);
router.post("/", protect, authorizeRoles("admin", "super_admin"), createSportsMatch);
router.put("/:id", protect, authorizeRoles("admin", "super_admin"), updateSportsScore);
router.delete("/:id", protect, authorizeRoles("admin", "super_admin"), deleteSportsScore);

export default router;
